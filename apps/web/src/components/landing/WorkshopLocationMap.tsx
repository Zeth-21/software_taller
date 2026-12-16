import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Clock, ExternalLink, MapPin, Navigation, Phone } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';

// Ubicación referencial: Av. Mariscal Cáceres / zona de talleres y auxilio mecánico, Huamanga, Ayacucho, Perú
const WORKSHOP_LAT = -13.1605;
const WORKSHOP_LNG = -74.2258;
const GOOGLE_MAPS_URL = `https://www.google.com/maps/search/?api=1&query=${WORKSHOP_LAT},${WORKSHOP_LNG}`;

interface WorkshopLocationMapProps {
  whatsappUrl: string;
}

export function WorkshopLocationMap({ whatsappUrl }: WorkshopLocationMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      scrollWheelZoom: false,
    }).setView([WORKSHOP_LAT, WORKSHOP_LNG], 15);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      className: 'dark-map-tiles',
    }).addTo(map);

    // Zona de cobertura inmediata de auxilio mecánico
    L.circle([WORKSHOP_LAT, WORKSHOP_LNG], {
      radius: 450,
      color: '#F5B400',
      weight: 1,
      fillColor: '#F5B400',
      fillOpacity: 0.08,
    }).addTo(map);

    // Marcador principal del taller (mismo estilo que Auxilio 24/7)
    L.circleMarker([WORKSHOP_LAT, WORKSHOP_LNG], {
      radius: 10,
      color: '#F5B400',
      fillColor: '#F5B400',
      fillOpacity: 0.9,
      weight: 2,
    })
      .bindPopup(
        '<strong>CARFIX PRO — Taller &amp; Auxilio Mecánico 24/7</strong><br/>Av. Mariscal Cáceres, Huamanga, Ayacucho',
      )
      .addTo(map)
      .openPopup();

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  return (
    <section id="ubicacion" className="scroll-mt-20 border-b border-[#24272F] bg-[#0F1013] py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-zinc-300">
              <span className="h-0.5 w-5 bg-[#F5B400]" />
              UBICACIÓN DEL TALLER &amp; BASE DE AUXILIO MECÁNICO
            </p>
            <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white">
              ENCUÉNTRANOS EN <span className="text-[#F5B400]">HUAMANGA, AYACUCHO</span>
            </h2>
          </div>
          <a href={GOOGLE_MAPS_URL} target="_blank" rel="noreferrer">
            <Button variant="outline" size="sm">
              <Navigation className="h-3.5 w-3.5" /> Cómo llegar en Google Maps
              <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </a>
        </div>

        <div className="grid gap-6 lg:grid-cols-12">
          {/* Mapa Leaflet oscuro (idéntico al módulo de Auxilio Mecánico) */}
          <div className="overflow-hidden rounded-md border border-[#24272F] bg-[#14161B] p-2 lg:col-span-8">
            <div
              ref={mapContainerRef}
              aria-label="Mapa de ubicación de CarFix Pro en Huamanga, Ayacucho"
              className="h-[360px] w-full rounded-sm border border-[#24272F]"
            />
          </div>

          {/* Tarjeta de dirección, horarios y contacto */}
          <div className="flex flex-col justify-between space-y-5 rounded-md border border-[#24272F] bg-[#14161B] p-6 lg:col-span-4">
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#F5B400]/15 text-[#F5B400]">
                  <MapPin className="h-4 w-4" />
                </div>
                <div>
                  <p className="font-display text-sm font-bold uppercase tracking-wider text-white">
                    Dirección del Taller
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-300">
                    Av. Mariscal Cáceres (Zona de Auxilio Mecánico), Huamanga, Ayacucho, Perú
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500">
                    GPS: {WORKSHOP_LAT.toFixed(4)}, {WORKSHOP_LNG.toFixed(4)}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 border-t border-[#24272F] pt-4">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#F5B400]/15 text-[#F5B400]">
                  <Clock className="h-4 w-4" />
                </div>
                <div className="space-y-1 text-xs">
                  <p className="font-display text-sm font-bold uppercase tracking-wider text-white">
                    Horarios de Atención
                  </p>
                  <p className="text-zinc-300">
                    <strong className="text-white">Taller:</strong> Lun – Sáb · 8:00 a.m. – 7:00 p.m.
                  </p>
                  <p className="font-semibold text-[#F5B400]">
                    Auxilio Mecánico Vial: 24 horas / 7 días
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 border-t border-[#24272F] pt-4">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-sm bg-[#25D366]/15 text-[#25D366]">
                  <Phone className="h-4 w-4" />
                </div>
                <div className="text-xs">
                  <p className="font-display text-sm font-bold uppercase tracking-wider text-white">
                    Central de Emergencias
                  </p>
                  <p className="mt-0.5 text-zinc-300">+51 916 863 361 (WhatsApp &amp; Llamadas)</p>
                  <p className="text-zinc-500">Cobertura en Huamanga y alrededores</p>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <a href={GOOGLE_MAPS_URL} target="_blank" rel="noreferrer" className="w-full">
                <Button size="lg" className="w-full">
                  <Navigation className="h-4 w-4" /> Abrir Ruta en Google Maps
                </Button>
              </a>
              <a href={whatsappUrl} target="_blank" rel="noreferrer" className="w-full">
                <Button size="sm" variant="outline" className="w-full">
                  Pedir Auxilio por WhatsApp
                </Button>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
