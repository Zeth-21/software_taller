import type { ChatMessage } from '@sgit/contracts';
import { useQueryClient } from '@tanstack/react-query';
import { Mic, MicOff, Send, Volume2, VolumeX, X } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import {
  getSparkEStatusLabel,
  SparkEAvatar,
  type SparkEState,
} from '@/components/chat/SparkEAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { apiClient, ApiProblemError } from '@/lib/api-client';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

interface WindowWithSpeech extends Window {
  SpeechRecognition?: SpeechRecognitionCtor;
  webkitSpeechRecognition?: SpeechRecognitionCtor;
}

const VOICE_EXAMPLES = [
  'Muéstrame los repuestos con stock mínimo',
  'Dame los KPIs y el resumen de hoy',
  'Asigna técnico al auxilio vial',
  'Llévame a inventario',
];

export function AdminVoiceCopilot({
  onNavigate,
}: {
  onNavigate: (tab: 'orders' | 'inventory' | 'roadside' | 'dashboard') => void;
}) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakReplies, setSpeakReplies] = useState(true);
  const [botState, setBotState] = useState<SparkEState>('greeting');
  const [messages, setMessages] = useState<
    Array<ChatMessage & { actionExecuted?: string | null }>
  >([
    {
      role: 'assistant',
      content:
        '¡Hola! Soy Chispa Spark-E (Copiloto Operativo). Pulsa el micrófono para dictar comandos o escribe: "stock mínimo", "KPIs de hoy", "asigna técnico al auxilio" o "ingresa 5 unidades a FLT-ACE-001".',
    },
  ]);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const speechCtor =
    typeof window !== 'undefined'
      ? ((window as WindowWithSpeech).SpeechRecognition ??
        (window as WindowWithSpeech).webkitSpeechRecognition)
      : undefined;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const speakText = (text: string) => {
    if (!speakReplies || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'es-PE';
    utter.rate = 1.05;
    window.speechSynthesis.speak(utter);
  };

  const sendCommand = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const history: ChatMessage[] = messages.slice(-4).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, { role: 'user', content: trimmed }]);
    setInput('');
    setSending(true);
    setBotState(/(kpi|stock|inventario|orden)/i.test(trimmed) ? 'diagnosing' : 'thinking');

    try {
      const res = await apiClient.adminCopilot({ message: trimmed, history });
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', content: res.reply, actionExecuted: res.actionExecuted },
      ]);
      speakText(res.reply);

      if (res.actionExecuted) {
        setBotState('success');
      } else if (res.navigateTo === 'roadside') {
        setBotState('roadside');
      } else {
        setBotState('helping');
      }

      if (res.navigateTo) {
        onNavigate(res.navigateTo);
      }
      for (const qk of res.refreshQueries) {
        void queryClient.invalidateQueries({ queryKey: [qk] });
      }
    } catch (err) {
      setBotState('thinking');
      const msg =
        err instanceof ApiProblemError ? err.message : 'No se pudo procesar el comando';
      setMessages((prev) => [...prev, { role: 'assistant', content: msg }]);
    } finally {
      setSending(false);
    }
  };

  const toggleVoice = () => {
    if (!speechCtor) {
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content:
            'Tu navegador no soporta reconocimiento de voz (usa Google Chrome o Microsoft Edge). Puedes escribir tus comandos normalmente.',
        },
      ]);
      return;
    }

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const rec = new speechCtor();
    rec.lang = 'es-PE';
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? '';
      setListening(false);
      if (transcript) {
        void sendCommand(transcript);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    setBotState('thinking');
    rec.start();
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendCommand(input);
  };

  return (
    <>
      {/* Botón circular flotante de Chispa Spark-E + badge de micrófono */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Abrir Copiloto de Voz Chispa Spark-E"
        className="fixed bottom-20 right-4 z-40 rounded-full transition-transform duration-200 hover:scale-110 focus:outline-none focus:ring-2 focus:ring-[#F5B400] md:bottom-5 md:right-5"
      >
        <div className="relative">
          <SparkEAvatar state={listening ? 'thinking' : botState} size="lg" closeup={false} />
          <span
            className={`absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-full border-2 border-[#0B0B0D] ${
              listening ? 'bg-red-500 text-white animate-pulse' : 'bg-[#F5B400] text-black'
            }`}
          >
            <Mic className="h-3.5 w-3.5" />
          </span>
        </div>
      </button>

      {open && (
        <div className="fixed bottom-40 right-4 z-50 flex h-[480px] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-md border border-[#F5B400]/50 bg-[#111318] shadow-2xl shadow-black md:bottom-24 md:right-5">
          {/* Header con pose dinámica */}
          <div className="flex items-center justify-between border-b border-[#24272F] bg-gradient-to-r from-[#171A22] to-[#121419] px-4 py-3">
            <div className="flex items-center gap-3">
              <SparkEAvatar state={listening ? 'thinking' : botState} size="md" closeup={false} showOnlineDot />
              <div>
                <p className="font-display text-lg font-extrabold uppercase leading-none tracking-wider text-white">
                  SPARK-E <span className="text-[#F5B400]">COPILOTO</span>
                </p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  {listening ? 'Escuchando tu voz...' : getSparkEStatusLabel(botState)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSpeakReplies((v) => !v)}
                className="rounded-sm p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-[#F5B400]"
                title={speakReplies ? 'Silenciar voz' : 'Activar respuesta por voz'}
              >
                {speakReplies ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-sm p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-sm px-3 py-2 text-xs leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[#F5B400] font-medium text-black'
                      : 'border border-[#24272F] bg-[#181B22] text-zinc-200'
                  }`}
                >
                  {m.content}
                </div>
                {m.actionExecuted && (
                  <Badge variant="success" className="mt-1">
                    Acción ejecutada: {m.actionExecuted}
                  </Badge>
                )}
              </div>
            ))}
            {listening && (
              <div className="flex items-center gap-2 rounded-sm border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs font-bold text-red-400">
                <span className="h-2 w-2 animate-ping rounded-full bg-red-500" />
                Escuchando comando de voz... habla ahora
              </div>
            )}
            {sending && (
              <div className="flex items-center gap-2 px-1 text-[11px] italic text-[#F5B400]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#F5B400]" />
                <span>Ejecutando comando...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Quick chips */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-[#24272F] bg-[#0D0F14] px-3 py-2">
            {VOICE_EXAMPLES.map((cmd) => (
              <button
                key={cmd}
                type="button"
                onClick={() => void sendCommand(cmd)}
                className="shrink-0 rounded-full border border-[#2D313B] bg-[#161920] px-2.5 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-[#F5B400] hover:text-[#F5B400]"
              >
                {cmd}
              </button>
            ))}
          </div>

          {/* Input + Mic */}
          <form onSubmit={handleSubmit} className="flex gap-2 border-t border-[#24272F] bg-[#14161B] p-2.5">
            <Button
              type="button"
              size="sm"
              variant={listening ? 'destructive' : 'secondary'}
              onClick={toggleVoice}
              aria-label="Dictar por voz"
              title="Hablar comando por micrófono"
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4 text-[#F5B400]" />}
            </Button>
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Habla o escribe un comando..."
              disabled={sending}
            />
            <Button type="submit" size="sm" disabled={sending || !input.trim()} aria-label="Enviar">
              <Send className="h-4 w-4" />
            </Button>
          </form>
        </div>
      )}
    </>
  );
}
