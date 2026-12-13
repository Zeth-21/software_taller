import { ChevronLeft, ChevronRight, Crosshair, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

export interface PartHotspot {
  id: string;
  x: number; // percentage 0..100
  y: number; // percentage 0..100
  partName: string;
  category: string;
  detail: string;
}

export interface ShowcaseItem {
  image: string;
  title: string;
  specs: string;
  tag: string;
  description: string;
  hotspots: readonly PartHotspot[];
}

export function InteractivePartsLightbox({
  items,
  activeIndex,
  initialHotspotId,
  onClose,
  onChangeIndex,
  onRequestService,
}: {
  items: readonly ShowcaseItem[];
  activeIndex: number | null;
  initialHotspotId?: string | null;
  onClose: () => void;
  onChangeIndex: (index: number) => void;
  onRequestService: () => void;
}) {
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);

  const current = activeIndex !== null ? items[activeIndex] ?? null : null;

  useEffect(() => {
    if (!current) return;
    setZoom(1);
    setSelectedHotspotId(initialHotspotId ?? current.hotspots[0]?.id ?? null);
  }, [activeIndex, initialHotspotId, current]);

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

  if (activeIndex === null || !current) return null;

  const activeHotspot =
    current.hotspots.find((h) => h.id === selectedHotspotId) ?? current.hotspots[0] ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-3 backdrop-blur-md sm:p-6"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-md border border-[#F5B400]/45 bg-[#0E1015] shadow-2xl shadow-black"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#24272F] bg-[#121419] px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Badge>{current.tag}</Badge>
            <h3 className="font-display text-lg font-extrabold uppercase tracking-wider text-white sm:text-xl">
              {current.title}
            </h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-sm border border-[#F5B400]/40 bg-[#F5B400]/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#F5B400] sm:inline-flex">
              <Crosshair className="h-3.5 w-3.5" /> Pasa el mouse por cada pieza ({current.hotspots.length})
            </span>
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
              onClick={() => setZoom((z) => Math.min(1.75, Number((z + 0.25).toFixed(2))))}
              disabled={zoom >= 1.75}
              aria-label="Acercar"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </Button>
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

        {/* Contenido principal: Imagen Interactiva + Panel de Piezas */}
        <div className="grid flex-1 overflow-y-auto lg:grid-cols-12">
          {/* Imagen con hotspots interactivos */}
          <div className="relative flex items-center justify-center overflow-hidden bg-black lg:col-span-8">
            <div
              className="relative aspect-video w-full transition-transform duration-300"
              style={{ transform: `scale(${zoom})` }}
            >
              <img
                src={current.image}
                alt={current.title}
                className="h-full w-full object-cover"
              />
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/20" />

              {/* Puntos interactivos sobre cada pieza */}
              {current.hotspots.map((spot, idx) => {
                const isActive = activeHotspot?.id === spot.id;
                const tooltipLeft = spot.x > 65 ? '-translate-x-[85%]' : '-translate-x-1/2';
                const tooltipVertical = spot.y < 30 ? 'top-full mt-2.5' : 'bottom-full mb-2.5';

                return (
                  <div
                    key={spot.id}
                    style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                    className="absolute z-20 -translate-x-1/2 -translate-y-1/2"
                  >
                    <button
                      type="button"
                      onMouseEnter={() => setSelectedHotspotId(spot.id)}
                      onFocus={() => setSelectedHotspotId(spot.id)}
                      onClick={() => setSelectedHotspotId(spot.id)}
                      aria-label={spot.partName}
                      className={`relative flex h-8 w-8 items-center justify-center rounded-full border-2 font-mono text-xs font-extrabold transition-all duration-200 ${
                        isActive
                          ? 'scale-125 border-white bg-[#F5B400] text-black shadow-[0_0_24px_rgba(245,180,0,0.95)]'
                          : 'border-[#F5B400] bg-black/80 text-[#F5B400] hover:scale-110 hover:bg-[#F5B400] hover:text-black'
                      }`}
                    >
                      {!isActive && (
                        <span className="pointer-events-none absolute inset-0 animate-ping rounded-full bg-[#F5B400]/40" />
                      )}
                      <span className="relative">{idx + 1}</span>
                    </button>

                    {/* Tooltip flotante sobre la pieza activa */}
                    {isActive && (
                      <div
                        className={`pointer-events-none absolute left-1/2 z-30 w-56 rounded-sm border border-[#F5B400]/70 bg-[#0E1015]/95 p-2.5 shadow-xl shadow-black/90 backdrop-blur ${tooltipLeft} ${tooltipVertical}`}
                      >
                        <p className="text-[10px] font-bold uppercase tracking-widest text-[#F5B400]">
                          {spot.category}
                        </p>
                        <p className="font-display text-sm font-bold uppercase tracking-wide text-white">
                          {spot.partName}
                        </p>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Flechas anterior / siguiente */}
            <button
              type="button"
              onClick={() => onChangeIndex((activeIndex - 1 + items.length) % items.length)}
              className="absolute left-3 top-1/2 z-30 -translate-y-1/2 rounded-full border border-[#2D313B] bg-black/75 p-2 text-white transition hover:border-[#F5B400] hover:text-[#F5B400]"
              aria-label="Imagen anterior"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => onChangeIndex((activeIndex + 1) % items.length)}
              className="absolute right-3 top-1/2 z-30 -translate-y-1/2 rounded-full border border-[#2D313B] bg-black/75 p-2 text-white transition hover:border-[#F5B400] hover:text-[#F5B400]"
              aria-label="Imagen siguiente"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          {/* Panel lateral de inspección de piezas */}
          <div className="flex flex-col justify-between border-t border-[#24272F] bg-[#121419] p-4 lg:col-span-4 lg:border-l lg:border-t-0">
            <div className="space-y-4">
              {activeHotspot && (
                <div className="rounded-sm border border-[#F5B400]/40 bg-[#0B0D11] p-3.5">
                  <p className="text-[10px] font-bold uppercase tracking-widest text-[#F5B400]">
                    PIEZA SELECCIONADA · {activeHotspot.category}
                  </p>
                  <h4 className="mt-1 font-display text-xl font-extrabold uppercase tracking-wide text-white">
                    {activeHotspot.partName}
                  </h4>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                    {activeHotspot.detail}
                  </p>
                </div>
              )}

              <div>
                <p className="mb-2 text-[11px] font-bold uppercase tracking-widest text-zinc-400">
                  Piezas Interactivas en esta Imagen
                </p>
                <div className="space-y-1.5">
                  {current.hotspots.map((spot, idx) => {
                    const isActive = activeHotspot?.id === spot.id;
                    return (
                      <button
                        key={spot.id}
                        type="button"
                        onMouseEnter={() => setSelectedHotspotId(spot.id)}
                        onClick={() => setSelectedHotspotId(spot.id)}
                        className={`flex w-full items-center gap-2.5 rounded-sm border px-3 py-2 text-left text-xs transition ${
                          isActive
                            ? 'border-[#F5B400] bg-[#F5B400]/15 text-white'
                            : 'border-[#24272F] bg-[#0B0D11] text-zinc-300 hover:border-[#3A3F4B]'
                        }`}
                      >
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-extrabold ${
                            isActive ? 'bg-[#F5B400] text-black' : 'bg-zinc-800 text-[#F5B400]'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="font-semibold">{spot.partName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-[#24272F] pt-3">
              <p className="mb-2 text-[11px] text-zinc-400">{current.description}</p>
              <Button
                className="w-full"
                onClick={() => {
                  onClose();
                  onRequestService();
                }}
              >
                Solicitar este Servicio
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
