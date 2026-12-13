import type { WorkOrderTracking } from '@sgit/contracts';
import {
  Activity,
  ChevronRight,
  Cpu,
  Disc3,
  Flag,
  Gauge,
  PackageCheck,
  Search,
  ShieldCheck,
  Truck,
  Wrench,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/auth-context';
import { apiClient, ApiProblemError } from '@/lib/api-client';

const SERVICES = [
  { icon: Cpu, title: 'DIAGNÓSTICO ECU', desc: 'Escaneo computarizado y cotización digital transparente.' },
  { icon: Gauge, title: 'MOTOR & POTENCIA', desc: 'Reparación mayor, afinamiento y control por técnico.' },
  { icon: Disc3, title: 'FRENOS & SEGURIDAD', desc: 'Cambio de pastillas, discos y sistemas ABS certificados.' },
  { icon: PackageCheck, title: 'REPUESTOS ATÓMICOS', desc: 'Stock en tiempo real con alertas automáticas de reposición.' },
  { icon: Truck, title: 'AUXILIO VIAL 24/7', desc: 'Geolocalización GPS y traslado directo a recepción.' },
  { icon: Activity, title: 'TELEMETRÍA KPI', desc: 'Tiempos de reparación, ingresos y productividad en vivo.' },
];

const PROCESS_STEPS = [
  { num: '1', title: 'RECEPCIÓN', desc: 'Registro de vehículo, placa y evidencia fotográfica.' },
  { num: '2', title: 'DIAGNÓSTICO', desc: 'Inspección técnica y presupuesto detallado.' },
  { num: '3', title: 'APROBACIÓN', desc: 'Autorización del cliente con aviso automático.' },
  { num: '4', title: 'REPARACIÓN', desc: 'Descuento atómico de repuestos y trabajo técnico.' },
  { num: '5', title: 'ENTREGA', desc: 'Control de calidad, notificación y cierre auditable.' },
];

export function LoginPage() {
  const { login } = useAuth();
  const [email, setEmail] = useState('admin@autoservicio.pe');
  const [password, setPassword] = useState('Taller2026!');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [trackCode, setTrackCode] = useState('');
  const [tracking, setTracking] = useState<WorkOrderTracking | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
    } catch (err) {
      setError(err instanceof ApiProblemError ? err.message : 'Error al iniciar sesión');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTrack = async (e: FormEvent) => {
    e.preventDefault();
    if (!trackCode.trim()) return;
    setTrackError(null);
    setTracking(null);
    try {
      const result = await apiClient.trackOrder(trackCode.trim());
      setTracking(result);
    } catch (err) {
      setTrackError(err instanceof ApiProblemError ? err.message : 'Orden no encontrada');
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0B0D] text-zinc-100">
      {/* Top Navbar — estilo Motorsport */}
      <header className="sticky top-0 z-40 border-b border-[#24272F] bg-[#0B0B0D]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-sm border border-[#F5B400]/60 bg-[#14161B] text-[#F5B400]">
              <Wrench className="h-5 w-5" />
            </div>
            <div className="leading-none">
              <span className="font-display text-2xl font-extrabold tracking-wider text-white">
                CARFIX <span className="text-[#F5B400]">PRO</span>
              </span>
              <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[#F5B400]/80">
                AUTOMOTIVE GARAGE OS
              </p>
            </div>
          </div>

          <nav className="hidden items-center gap-7 text-xs font-semibold uppercase tracking-widest text-zinc-400 md:flex">
            <a href="#servicios" className="transition hover:text-[#F5B400]">
              Servicios
            </a>
            <a href="#proceso" className="transition hover:text-[#F5B400]">
              Proceso
            </a>
            <a href="#seguimiento" className="transition hover:text-[#F5B400]">
              Seguimiento
            </a>
            <a href="#acceso">
              <Button size="sm">
                Acceder al Sistema <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </a>
          </nav>
        </div>
      </header>

      {/* Hero Section con imagen de auto deportivo en garage oscuro */}
      <section className="relative overflow-hidden border-b border-[#24272F]">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: "url('/images/hero-car.jpg')" }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0B0D] via-[#0B0B0D]/85 to-[#0B0B0D]/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0D] via-transparent to-transparent" />

        <div className="relative mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
          <div className="space-y-5 lg:col-span-7">
            <p className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.25em] text-[#F5B400]">
              <span className="h-0.5 w-6 bg-[#F5B400]" />
              MECÁNICA DE PRECISIÓN &amp; GESTIÓN EN TIEMPO REAL
            </p>
            <h1 className="font-display text-5xl font-extrabold uppercase leading-[0.95] tracking-tight text-white sm:text-6xl lg:text-7xl">
              PRECISIÓN MECÁNICA.
              <br />
              <span className="text-[#F5B400]">POTENCIA EN CADA</span>
              <br />
              <span className="text-[#F5B400]">REPARACIÓN.</span>
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
              Control total de órdenes de trabajo Kanban, inventario atómico de repuestos, auxilio
              mecánico vial 24/7 con GPS y métricas de productividad en la nube Edge.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <a href="#acceso">
                <Button size="lg">
                  Ingresar al Taller <ChevronRight className="h-4 w-4" />
                </Button>
              </a>
              <a href="#seguimiento">
                <Button size="lg" variant="outline">
                  Rastrear mi Vehículo <ChevronRight className="h-4 w-4" />
                </Button>
              </a>
            </div>
          </div>

          {/* Tarjeta de Acceso RBAC en el Hero (visible inmediatamente sin scrollear) */}
          <div id="acceso" className="lg:col-span-5">
            <div className="rounded-md border border-[#2C303A] bg-[#121316]/95 p-6 shadow-2xl shadow-black/70 backdrop-blur">
              <div className="mb-4 flex items-center justify-between border-b border-[#24272F] pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5 text-[#F5B400]" />
                  <h2 className="font-display text-xl font-bold uppercase tracking-wider text-white">
                    Acceso al Sistema (RBAC)
                  </h2>
                </div>
                <Badge>EDGE LIVE</Badge>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Correo electrónico
                  </label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="usuario@autoservicio.pe"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Contraseña
                  </label>
                  <Input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                </div>
                {error && (
                  <p className="rounded-sm border border-red-500/40 bg-red-500/10 p-2.5 text-xs font-medium text-red-400">
                    {error}
                  </p>
                )}
                <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                  {submitting ? 'Ingresando...' : 'Iniciar Sesión'}
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <div className="rounded-sm border border-[#24272F] bg-[#0B0B0D] p-3 text-[11px] text-zinc-400">
                  <p className="mb-1 font-bold uppercase tracking-wider text-[#F5B400]">
                    Cuentas Demo (Clave: Taller2026!)
                  </p>
                  <div className="grid grid-cols-2 gap-1">
                    <span>Admin: admin@autoservicio.pe</span>
                    <span>Recep: recepcion@autoservicio.pe</span>
                    <span>Téc: tecnico1@autoservicio.pe</span>
                    <span>Cliente: cliente@demo.pe</span>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      </section>

      {/* Servicios del Taller — Strip de 6 íconos dorados */}
      <section id="servicios" className="border-b border-[#24272F] bg-[#0F1013] py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="mb-6 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-zinc-300">
            <span className="h-0.5 w-5 bg-[#F5B400]" />
            SERVICIOS &amp; CAPACIDADES DEL TALLER
          </p>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
            {SERVICES.map((s) => {
              const Icon = s.icon;
              return (
                <div
                  key={s.title}
                  className="group rounded-sm border border-[#24272F] bg-[#14161B] p-4 transition hover:border-[#F5B400]/60"
                >
                  <Icon className="mb-3 h-7 w-7 text-[#F5B400] transition group-hover:scale-110" />
                  <h3 className="font-display text-base font-bold uppercase tracking-wide text-white">
                    {s.title}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">{s.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Dyno-Style Metrics Strip */}
      <section className="border-b border-[#24272F] bg-[#0B0B0D] py-10">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="font-display text-3xl font-extrabold uppercase leading-tight text-white">
              RENDIMIENTO PROBADO.
              <br />
              <span className="text-[#F5B400]">RESULTADOS REALES.</span>
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Arquitectura Edge de alta concurrencia verificada en pruebas de estrés reales.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:col-span-8">
            {[
              { value: '24/7', label: 'AUXILIO VIAL GPS' },
              { value: '237ms', label: 'LATENCIA MEDIANA' },
              { value: '100%', label: 'TRAZABILIDAD KANBAN' },
              { value: '0%', label: 'ERRORES DE STOCK' },
            ].map((stat) => (
              <div
                key={stat.label}
                className="border-l border-[#24272F] pl-4 first:border-l-0 first:pl-0"
              >
                <p className="font-display text-4xl font-extrabold text-[#F5B400]">{stat.value}</p>
                <p className="text-[11px] font-bold uppercase tracking-widest text-zinc-400">
                  {stat.label}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Nuestro Proceso (5 pasos con badges numerados estilo TorqueWorks) */}
      <section id="proceso" className="border-b border-[#24272F] bg-[#0F1013] py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="mb-8 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-zinc-300">
            <span className="h-0.5 w-5 bg-[#F5B400]" />
            NUESTRO PROCESO DE REPARACIÓN
          </p>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-5">
            {PROCESS_STEPS.map((step) => (
              <div key={step.num} className="space-y-2">
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 items-center justify-center rounded-sm border border-[#F5B400]/70 bg-[#14161B] font-display text-lg font-bold text-[#F5B400]">
                    {step.num}
                  </span>
                  {step.num === '5' ? (
                    <Flag className="h-5 w-5 text-white" />
                  ) : (
                    <span className="h-px flex-1 bg-[#24272F]" />
                  )}
                </div>
                <h3 className="font-display text-lg font-bold uppercase tracking-wider text-white">
                  {step.title}
                </h3>
                <p className="text-xs leading-relaxed text-zinc-400">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Consulta Rápida de Orden Pública (Clientes) */}
      <section id="seguimiento" className="bg-[#0B0B0D] py-12">
        <div className="mx-auto max-w-3xl px-4 sm:px-6">
          <div className="rounded-md border border-[#24272F] bg-[#14161B] p-6">
            <div className="mb-4 flex items-center gap-2">
              <Search className="h-5 w-5 text-[#F5B400]" />
              <h2 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                Seguimiento de Vehículo en Vivo
              </h2>
            </div>
            <p className="mb-4 text-xs text-zinc-400">
              Ingresa tu código de orden (ej. <code className="text-[#F5B400]">OT-2026-000001</code>)
              para consultar el estado de tu reparación sin iniciar sesión.
            </p>
            <form onSubmit={handleTrack} className="flex gap-2">
              <Input
                value={trackCode}
                onChange={(e) => setTrackCode(e.target.value)}
                placeholder="Ej: OT-2026-000001"
              />
              <Button type="submit">Buscar</Button>
            </form>

            {trackError && (
              <p className="mt-3 rounded-sm border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-300">
                {trackError}
              </p>
            )}

            {tracking && (
              <div className="mt-4 space-y-3 rounded-sm border border-[#2D313B] bg-[#0B0B0D] p-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-sm font-bold text-[#F5B400]">
                    {tracking.code}
                  </span>
                  <Badge>{tracking.status}</Badge>
                </div>
                <p className="text-sm text-zinc-300">
                  Placa: <strong className="text-white">{tracking.plate}</strong> · Cotización:{' '}
                  <strong className="text-[#F5B400]">S/ {tracking.quoteTotal.toFixed(2)}</strong>
                </p>
                <div className="space-y-1.5 border-t border-[#24272F] pt-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                    Historial de estados
                  </p>
                  {tracking.history.map((h, idx) => (
                    <div key={idx} className="flex justify-between text-xs text-zinc-400">
                      <span className="font-medium text-zinc-200">{h.newStatus}</span>
                      <span>{new Date(h.changedAt).toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <footer className="border-t border-[#24272F] bg-[#08090B] py-6 text-center text-xs text-zinc-500">
        <span className="font-display text-sm font-bold uppercase tracking-widest text-zinc-300">
          CARFIX <span className="text-[#F5B400]">PRO</span>
        </span>{' '}
        · Plataforma Automotriz en Cloudflare Edge · © {new Date().getFullYear()}
      </footer>
    </div>
  );
}
