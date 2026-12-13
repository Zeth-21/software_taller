import type { ChatMessage, WorkOrderTracking } from '@sgit/contracts';
import { Send, X } from 'lucide-react';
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

interface UiMessage extends ChatMessage {
  trackedOrder?: WorkOrderTracking | null;
  suggestedAction?: 'WHATSAPP' | 'REGISTER' | null;
}

const QUICK_PROMPTS = [
  '¿Qué servicios ofrecen?',
  '¿Cómo va mi placa ABC-123?',
  'Mi auto vibra al frenar, ¿qué puede ser?',
  'Necesito auxilio vial 24/7',
];

export function PublicChatWidget({
  whatsappUrl,
  onOpenRegister,
}: {
  whatsappUrl: string;
  onOpenRegister: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [showGreetingBubble, setShowGreetingBubble] = useState(true);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [botState, setBotState] = useState<SparkEState>('greeting');
  const [messages, setMessages] = useState<UiMessage[]>([
    {
      role: 'assistant',
      content:
        '¡Hola! Soy Chispa Spark-E, tu asistente mecánico virtual de CarFix Pro. Pregúntame por fallas, servicios o envíame tu placa (ej. ABC-123) o código corto (ej. CF-4821).',
    },
  ]);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const history: ChatMessage[] = messages.slice(-6).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    setMessages((prev) => [...prev, { role: 'user', content: trimmed }]);
    setInput('');
    setSending(true);
    setBotState(/(falla|vibra|ruido|freno|motor|diagn|abc|cf-|ot-)/i.test(trimmed) ? 'diagnosing' : 'thinking');

    try {
      const res = await apiClient.publicChat({ message: trimmed, history });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: res.reply,
          trackedOrder: res.trackedOrder,
          suggestedAction: res.suggestedAction,
        },
      ]);

      if (res.suggestedAction === 'WHATSAPP') {
        setBotState('roadside');
      } else if (res.trackedOrder) {
        setBotState('success');
      } else {
        setBotState('helping');
      }
    } catch (err) {
      setBotState('roadside');
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          content:
            err instanceof ApiProblemError
              ? err.message
              : 'No pude responder en este momento. Puedes escribirnos directo por WhatsApp al +51 916 863 361.',
          suggestedAction: 'WHATSAPP',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  return (
    <>
      {/* Botón circular flotante de Chispa Spark-E encima de WhatsApp */}
      <div className="fixed bottom-20 right-5 z-40 flex items-center gap-2.5">
        {!open && showGreetingBubble && (
          <div className="hidden items-center gap-2 rounded-md border border-[#F5B400]/50 bg-[#14161B]/95 px-3 py-2 text-xs text-zinc-200 shadow-xl shadow-black/70 backdrop-blur sm:flex">
            <span>
              <strong className="text-[#F5B400]">Chispa Spark-E:</strong> ¿En qué te ayudo hoy?
            </span>
            <button
              type="button"
              onClick={() => setShowGreetingBubble(false)}
              className="text-zinc-500 hover:text-white"
              aria-label="Ocultar saludo"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            setOpen((v) => !v);
            setShowGreetingBubble(false);
          }}
          aria-label="Abrir chat con Chispa Spark-E"
          className="group relative rounded-full transition-transform duration-200 hover:scale-110 focus:outline-none focus:ring-2 focus:ring-[#F5B400]"
        >
          <SparkEAvatar state={open ? botState : 'greeting'} size="lg" closeup={false} showOnlineDot />
        </button>
      </div>

      {open && (
        <div className="fixed bottom-40 right-4 z-50 flex h-[500px] w-[calc(100vw-2rem)] max-w-sm flex-col overflow-hidden rounded-md border border-[#F5B400]/50 bg-[#111318] shadow-2xl shadow-black sm:right-5">
          {/* Header con pose completa dinámica de Chispa Spark-E */}
          <div className="flex items-center justify-between border-b border-[#24272F] bg-gradient-to-r from-[#171A22] to-[#121419] px-4 py-3">
            <div className="flex items-center gap-3">
              <SparkEAvatar state={botState} size="md" closeup={false} showOnlineDot />
              <div>
                <p className="font-display text-lg font-extrabold uppercase leading-none tracking-wider text-white">
                  CHISPA <span className="text-[#F5B400]">SPARK-E</span>
                </p>
                <p className="mt-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                  {getSparkEStatusLabel(botState)}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-sm p-1 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
              aria-label="Cerrar chat"
            >
              <X className="h-4 w-4" />
            </button>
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

                {m.trackedOrder && (
                  <div className="mt-1.5 w-[88%] rounded-sm border border-[#F5B400]/40 bg-[#0B0D11] p-2.5 text-[11px] text-zinc-300">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-[#F5B400]">
                        {m.trackedOrder.code}
                      </span>
                      <Badge>{m.trackedOrder.status}</Badge>
                    </div>
                    <p className="mt-1">
                      Placa: <strong className="text-white">{m.trackedOrder.plate}</strong> · S/{' '}
                      {m.trackedOrder.quoteTotal.toFixed(2)}
                    </p>
                  </div>
                )}

                {m.suggestedAction === 'WHATSAPP' && (
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex items-center rounded-sm bg-[#25D366] px-2.5 py-1 text-[11px] font-bold text-black hover:bg-[#22c55e]"
                  >
                    Abrir WhatsApp (+51 916 863 361)
                  </a>
                )}

                {m.suggestedAction === 'REGISTER' && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenRegister();
                    }}
                    className="mt-1.5 inline-flex items-center rounded-sm border border-[#F5B400] px-2.5 py-1 text-[11px] font-bold text-[#F5B400] hover:bg-[#F5B400]/10"
                  >
                    Crear Cuenta Cliente
                  </button>
                )}
              </div>
            ))}
            {sending && (
              <div className="flex items-center gap-2 px-1 text-[11px] italic text-[#F5B400]">
                <span className="h-2 w-2 animate-pulse rounded-full bg-[#F5B400]" />
                <span>Chispa Spark-E está analizando...</span>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Quick Prompts */}
          <div className="flex gap-1.5 overflow-x-auto border-t border-[#24272F] bg-[#0D0F14] px-3 py-2">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void sendMessage(q)}
                className="shrink-0 rounded-full border border-[#2D313B] bg-[#161920] px-2.5 py-1 text-[10px] font-semibold text-zinc-300 transition hover:border-[#F5B400] hover:text-[#F5B400]"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input */}
          <form onSubmit={handleSubmit} className="flex gap-2 border-t border-[#24272F] bg-[#14161B] p-2.5">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Escribe tu duda, placa (ABC-123) o código..."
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
