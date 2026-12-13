import {
  ChevronLeft,
  ChevronRight,
  MoveHorizontal,
  Pause,
  Play,
  Rotate3d,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { type PointerEvent, useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export interface ShowcaseItem {
  image: string;
  title: string;
  specs: string;
  tag: string;
  description: string;
}

export function ImageLightbox360({
  items,
  activeIndex,
  onClose,
  onChangeIndex,
  onRequestService,
}: {
  items: readonly ShowcaseItem[];
  activeIndex: number | null;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
  onRequestService: () => void;
}) {
  const [angle, setAngle] = useState(0); // 0..360 virtual orbit angle
  const [tiltX, setTiltX] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [autoSpin, setAutoSpin] = useState(true);
  const draggingRef = useRef(false);
  const lastXRef = useRef(0);
  const lastYRef = useRef(0);

  useEffect(() => {
    if (activeIndex === null) return;
    setAngle(0);
    setTiltX(0);
    setZoom(1);
  }, [activeIndex]);

  useEffect(() => {
    if (activeIndex === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') onChangeIndex((activeIndex + 1) % items.length);
      if (e.key === 'ArrowLeft') onChangeIndex((activeIndex - 1 + items.length) % items.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIndex, items.length, onClose, onChangeIndex]);

  useEffect(() => {
    if (activeIndex === null || !autoSpin) return;
    const timer = window.setInterval(() => {
      if (!draggingRef.current) {
        setAngle((prev) => (prev + 1.5) % 360);
      }
    }, 45);
    return () => window.clearInterval(timer);
  }, [activeIndex, autoSpin]);

  if (activeIndex === null) return null;
  const current = items[activeIndex];
  if (!current) return null;

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    draggingRef.current = true;
    setAutoSpin(false);
    lastXRef.current = e.clientX;
    lastYRef.current = e.clientY;
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    const dx = e.clientX - lastXRef.current;
    const dy = e.clientY - lastYRef.current;
    lastXRef.current = e.clientX;
    lastYRef.current = e.clientY;
    setAngle((prev) => (prev + dx * 0.8 + 360) % 360);
    setTiltX((prev) => Math.max(-10, Math.min(10, prev - dy * 0.15)));
  };

  const handlePointerUp = () => {
    draggingRef.current = false;
  };

  // Smooth 3D showroom yaw/pan driven by the 0..360 orbit angle
  const rad = (angle * Math.PI) / 180;
  const rotateY = Math.sin(rad) * 18;
  const panX = Math.sin(rad) * -26;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/92 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-5xl flex-col overflow-hidden rounded-md border border-[#F5B400]/45 bg-[#0E1015] shadow-2xl shadow-black"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24272F] bg-[#121419] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Badge>{current.tag}</Badge>
            <h3 className="font-display text-lg font-extrabold uppercase tracking-wider text-white sm:text-xl">
              {current.title}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-sm border border-[#F5B400]/40 bg-[#F5B400]/10 px-2.5 py-1 font-mono text-xs font-bold text-[#F5B400]">
              <Rotate3d className="h-3.5 w-3.5" /> {Math.round(angle)}° / 360°
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar visor"
              className="rounded-sm p-1.5 text-zinc-400 transition hover:bg-zinc-800 hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Interactive 360° / 3D Viewport */}
        <div
          className="relative flex aspect-video max-h-[62vh] w-full cursor-grab select-none items-center justify-center overflow-hidden bg-gradient-to-b from-[#090A0D] via-[#12141A] to-[#090A0D] active:cursor-grabbing"
          style={{ perspective: '1200px' }}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          <img
            src={current.image}
            alt={current.title}
            draggable={false}
            className="h-full w-full object-cover transition-transform duration-75 will-change-transform"
            style={{
              transform: `scale(${1.08 * zoom}) translateX(${panX}px) rotateY(${rotateY}deg) rotateX(${tiltX}deg)`,
            }}
          />

          {/* Subtle showroom vignette & drag instruction */}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/25" />
          <div className="pointer-events-none absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-full border border-[#F5B400]/40 bg-black/75 px-3.5 py-1 text-[11px] font-bold uppercase tracking-wider text-zinc-200 backdrop-blur">
            <MoveHorizontal className="h-3.5 w-3.5 text-[#F5B400]" /> Arrastra para rotar 360°
          </div>

          {/* Prev / Next arrows */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChangeIndex((activeIndex - 1 + items.length) % items.length);
            }}
            className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-[#2D313B] bg-black/70 p-2 text-white transition hover:border-[#F5B400] hover:text-[#F5B400]"
            aria-label="Anterior"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onChangeIndex((activeIndex + 1) % items.length);
            }}
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-[#2D313B] bg-black/70 p-2 text-white transition hover:border-[#F5B400] hover:text-[#F5B400]"
            aria-label="Siguiente"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>

        {/* Bottom Controls + Specs */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#24272F] bg-[#121419] px-4 py-3.5">
          <div className="max-w-xl">
            <p className="text-[11px] font-bold uppercase tracking-widest text-[#F5B400]">
              {current.specs}
            </p>
            <p className="mt-0.5 text-xs text-zinc-300">{current.description}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setAutoSpin((s) => !s)}
              title="Alternar rotación 360°"
            >
              {autoSpin ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
              {autoSpin ? 'Pausar 360°' : 'Auto 360°'}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
              disabled={zoom <= 1}
              aria-label="Alejar"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setZoom((z) => Math.min(2, Number((z + 0.25).toFixed(2))))}
              disabled={zoom >= 2}
              aria-label="Acercar"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
            <Button
              size="sm"
              onClick={() => {
                onClose();
                onRequestService();
              }}
            >
              Solicitar Servicio
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
