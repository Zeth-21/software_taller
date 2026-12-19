import type { WorkOrderTracking } from '@sgit/contracts';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  ChevronRight,
  Circle,
  Cpu,
  Crosshair,
  Disc3,
  Eye,
  EyeOff,
  Flag,
  Gauge,
  Lock,
  MapPin,
  Maximize2,
  Menu,
  PackageCheck,
  Phone,
  Search,
  ShieldCheck,
  Star,
  Truck,
  UserPlus,
  X,
} from 'lucide-react';
import { type FormEvent, type KeyboardEvent, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { PublicChatWidget } from '@/components/chat/PublicChatWidget';
import { WorkshopLocationMap } from '@/components/landing/WorkshopLocationMap';
import {
  COOKIE_CONSENT_STORAGE_KEY,
  CookieConsentBanner,
  type CookieConsentChoice,
} from '@/components/legal/CookieConsentBanner';
import { type LegalDocType, LegalModal } from '@/components/legal/LegalModal';
import { HoneypotField } from '@/components/security/HoneypotField';
import { FormField, Input } from '@/components/ui/input';
import {
  InteractivePartsLightbox,
  type ShowcaseItem,
} from '@/components/ui/interactive-parts-viewer';
import { Modal } from '@/components/ui/modal';
import { useAuth } from '@/context/auth-context';
import { apiClient, ApiProblemError } from '@/lib/api-client';
import {
  evaluatePasswordStrength,
  isValidDni,
  isValidEmail,
  isValidPeruvianPhone,
  sanitizeDniInput,
  sanitizePeruvianPhoneInput,
} from '@/lib/form-validation';

const WHATSAPP_NUMBER = '51916863361';
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
  'Hola CarFix Pro, quisiera consultar por un servicio mecánico para mi vehículo.',
)}`;

const SERVICES = [
  { icon: Cpu, title: 'DIAGNÓSTICO ECU', desc: 'Escaneo computarizado y cotización digital transparente.' },
  { icon: Gauge, title: 'MOTOR & POTENCIA', desc: 'Reparación mayor, afinamiento y control por técnico.' },
  { icon: Disc3, title: 'FRENOS & SEGURIDAD', desc: 'Cambio de pastillas, discos y sistemas ABS certificados.' },
  { icon: PackageCheck, title: 'REPUESTOS ORIGINALES', desc: 'Piezas certificadas con disponibilidad inmediata y garantía.' },
  { icon: Truck, title: 'AUXILIO VIAL 24/7', desc: 'Geolocalización GPS y traslado directo a recepción.' },
  { icon: Activity, title: 'SEGUIMIENTO EN VIVO', desc: 'Consulta el avance de tu reparación paso a paso desde tu celular.' },
];

const FEATURED_BUILDS: readonly ShowcaseItem[] = [
  {
    image: '/images/build-engine.webp',
    title: 'AFINAMIENTO TURBO & MOTOR',
    specs: 'OVERHAUL COMPLETO · INYECCIÓN DIRECTA',
    tag: 'MOTOR',
    description:
      'Calibración de tren motriz, limpieza de inyectores, cambio de filtros sintéticos y verificación de presión de aceite.',
    hotspots: [
      {
        id: 'eng-turbo-l',
        x: 27,
        y: 63,
        partName: 'Turbocompresor Izquierdo',
        category: 'SOBREALIMENTACIÓN',
        detail: 'Inspección de presión de boost, holgura axial de turbina y líneas de lubricación.',
      },
      {
        id: 'eng-turbo-r',
        x: 42,
        y: 72,
        partName: 'Turbocompresor Derecho & Ductos',
        category: 'ADMISIÓN DE AIRE',
        detail: 'Limpieza de ductos de titanio/intercooler y prueba de estanqueidad ante fugas.',
      },
      {
        id: 'eng-intake',
        x: 44,
        y: 53,
        partName: 'Múltiple de Admisión',
        category: 'FLUJO & SENSORES',
        detail: 'Calibración de sensores MAF/MAP, cuerpo de aceleración y limpieza ultrasónica.',
      },
      {
        id: 'eng-valves',
        x: 50,
        y: 62,
        partName: 'Tapa de Válvulas & Bobinas',
        category: 'ENCENDIDO',
        detail: 'Cambio de bujías de iridio, revisión de inyectores y prueba de compresión.',
      },
      {
        id: 'eng-tools',
        x: 80,
        y: 73,
        partName: 'Torquímetro Calibrado',
        category: 'PRECISIÓN DE FÁBRICA',
        detail: 'Apriete exacto con torque de fabricante y control de calidad documentado.',
      },
    ],
  },
  {
    image: '/images/build-brakes.webp',
    title: 'SISTEMA DE FRENOS BREMBO',
    specs: 'DISCOS RANURADOS · CALIBRACIÓN ABS',
    tag: 'FRENOS',
    description:
      'Instalación de pastillas cerámicas de alto desempeño, rectificado de discos, purgado de líquido DOT 4 y prueba ABS.',
    hotspots: [
      {
        id: 'brk-caliper',
        x: 40,
        y: 51,
        partName: 'Caliper de 6 Pistones',
        category: 'FRENADO ACTIVO',
        detail: 'Cambio de pastillas cerámicas, lubricación de guías y purgado completo DOT 4.',
      },
      {
        id: 'brk-rotor',
        x: 53,
        y: 41,
        partName: 'Disco Ranurado Ventilado',
        category: 'DISIPACIÓN TÉRMICA',
        detail: 'Medición micrométrica de espesor, rectificado y control de alabeo.',
      },
      {
        id: 'brk-hub',
        x: 51,
        y: 50,
        partName: 'Buje, Rodamiento & Pernos',
        category: 'TREN RODANTE',
        detail: 'Verificación de rodamientos, sensor ABS y torque exacto en pernos de rueda.',
      },
      {
        id: 'brk-tire',
        x: 47,
        y: 19,
        partName: 'Neumático & Geometría',
        category: 'ESTABILIDAD',
        detail: 'Balanceo computarizado, revisión de desgaste y alineamiento de dirección.',
      },
    ],
  },
  {
    image: '/images/build-ecu.webp',
    title: 'DIAGNÓSTICO ECU & SENSORES',
    specs: 'TELEMETRÍA OBD-II · ESCANEO EN VIVO',
    tag: 'ELECTRÓNICA',
    description:
      'Lectura profunda de módulos de motor, transmisión y ABS con cotización digital y evidencia fotográfica.',
    hotspots: [
      {
        id: 'ecu-scanner',
        x: 80,
        y: 42,
        partName: 'Escáner ECU & Telemetría',
        category: 'DIAGNÓSTICO DIGITAL',
        detail: 'Lectura de códigos DTC, gráficas de sensores en tiempo real y calibración ECU.',
      },
      {
        id: 'ecu-engine',
        x: 30,
        y: 49,
        partName: 'Módulo Motor & Sensores',
        category: 'INYECCIÓN ELECTRÓNICA',
        detail: 'Pruebas de alternador, batería, sensores de oxígeno (O2) y presión de riel.',
      },
      {
        id: 'ecu-lights',
        x: 39,
        y: 56,
        partName: 'Iluminación LED & Módulo BCM',
        category: 'ELECTRÓNICA',
        detail: 'Diagnóstico de faros adaptativos, fusibles inteligentes y red CAN-Bus.',
      },
      {
        id: 'ecu-abs',
        x: 53,
        y: 68,
        partName: 'Sensores ABS & ESP',
        category: 'SEGURIDAD ACTIVA',
        detail: 'Calibración de sensores de velocidad de rueda y control de estabilidad.',
      },
    ],
  },
  {
    image: '/images/build-sedan.webp',
    title: 'MANTENIMIENTO INTEGRAL PRO',
    specs: 'SUSPENSIÓN · ALINEAMIENTO · ENTREGA VIP',
    tag: 'INTEGRAL',
    description:
      'Servicio completo por kilometraje, alineamiento computarizado, control de 40 puntos y entrega notificada.',
    hotspots: [
      {
        id: 'sed-cooling',
        x: 27,
        y: 60,
        partName: 'Parrilla & Refrigeración',
        category: 'SISTEMA TÉRMICO',
        detail: 'Revisión de radiador, termostato, nivel de refrigerante y condensador de A/C.',
      },
      {
        id: 'sed-lights',
        x: 39,
        y: 59,
        partName: 'Faros & Alineación Óptica',
        category: 'VISIBILIDAD',
        detail: 'Inspección eléctrica completa y calibración de altura de haz luminoso.',
      },
      {
        id: 'sed-front',
        x: 52,
        y: 70,
        partName: 'Suspensión Delantera & Frenos',
        category: 'TREN DELANTERO',
        detail: 'Chequeo de amortiguadores, rótulas, terminales de dirección y frenos.',
      },
      {
        id: 'sed-cabin',
        x: 65,
        y: 46,
        partName: 'Cabina & Filtros A/C',
        category: 'CONFORT',
        detail: 'Cambio de filtro de cabina con carbón activo y control final de 40 puntos.',
      },
      {
        id: 'sed-rear',
        x: 81,
        y: 65,
        partName: 'Tren Posterior & Diferencial',
        category: 'TRACCIÓN',
        detail: 'Alineamiento en 4 ruedas, revisión de frenos traseros y lubricación de eje.',
      },
    ],
  },
];

const PROCESS_STEPS = [
  { num: '1', title: 'RECEPCIÓN', desc: 'Registro de vehículo, placa y evidencia fotográfica.' },
  { num: '2', title: 'DIAGNÓSTICO', desc: 'Inspección técnica y presupuesto detallado.' },
  { num: '3', title: 'APROBACIÓN', desc: 'Autorización del cliente con aviso automático.' },
  { num: '4', title: 'REPARACIÓN', desc: 'Descuento atómico de repuestos y trabajo técnico.' },
  { num: '5', title: 'ENTREGA', desc: 'Control de calidad, notificación y cierre auditable.' },
];

const REVIEWS = [
  {
    name: 'Carlos R.',
    vehicle: 'Toyota Corolla 2022',
    photo: '/images/build-sedan.webp',
    quote:
      '“Me llegó el diagnóstico con fotos y el precio exacto antes de tocar el carro. Aprobé desde mi celular y en la tarde ya estaba listo. Cero sorpresas.”',
  },
  {
    name: 'Andrea M.',
    vehicle: 'Hyundai Tucson 2023',
    photo: '/images/build-brakes.webp',
    quote:
      '“Me quedé varada en Av. Javier Prado de noche, pedí auxilio vial con GPS y el técnico llegó en 20 minutos. Al llegar al taller ya tenía mi orden creada.”',
  },
  {
    name: 'Diego V.',
    vehicle: 'BMW M340i',
    photo: '/images/build-engine.webp',
    quote:
      '“El nivel de orden y precisión es otro nivel. Pude ver el estado de mi vehículo en tiempo real con mi código OT y el acabado del motor quedó impecable.”',
  },
];

type AuthModalTab = 'login' | 'register';

interface LoginPageProps {
  onReturnToPanel?: () => void;
}

export function LoginPage({ onReturnToPanel }: LoginPageProps = {}) {
  const { login, register } = useAuth();
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [legalDoc, setLegalDoc] = useState<LegalDocType | null>(null);
  const [showCookieBanner, setShowCookieBanner] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(COOKIE_CONSENT_STORAGE_KEY);
    } catch {
      return true;
    }
  });
  const [authTab, setAuthTab] = useState<AuthModalTab>('login');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [regPasswordFocused, setRegPasswordFocused] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);

  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
  const [initialHotspotId, setInitialHotspotId] = useState<string | null>(null);
  const [hoveredCardPart, setHoveredCardPart] = useState<Record<number, string>>({});

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loginWebsite, setLoginWebsite] = useState('');
  const [regName, setRegName] = useState('');
  const [regDoc, setRegDoc] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirmPassword, setRegConfirmPassword] = useState('');
  const [regWebsite, setRegWebsite] = useState('');

  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loginEmailValid = isValidEmail(email);
  const loginPasswordReady = password.length >= 8;

  const regDniValid = isValidDni(regDoc);
  const regPhoneStartsWith9 = regPhone.length === 0 || regPhone.startsWith('9');
  const regPhoneValid = isValidPeruvianPhone(regPhone);
  const regEmailValid = isValidEmail(regEmail);
  const passwordStrength = evaluatePasswordStrength(regPassword);
  const missingPasswordRules = passwordStrength.rules.filter((r) => !r.met);
  const showPasswordHints =
    regPasswordFocused || (regPassword.length > 0 && !passwordStrength.isValid);
  const passwordsMatch = regConfirmPassword.length > 0 && regPassword === regConfirmPassword;
  const canSubmitRegister =
    regName.trim().length >= 2 &&
    regDniValid &&
    regPhoneValid &&
    regEmailValid &&
    passwordStrength.isValid &&
    passwordsMatch;

  const handlePasswordKeyEvent = (e: KeyboardEvent<HTMLInputElement>) => {
    setCapsLockOn(e.getModifierState('CapsLock'));
  };

  const [trackCode, setTrackCode] = useState('');
  const [tracking, setTracking] = useState<WorkOrderTracking | null>(null);
  const [trackError, setTrackError] = useState<string | null>(null);

  const openAuthModal = (tab: AuthModalTab) => {
    setError(null);
    setShowPassword(false);
    setShowConfirmPassword(false);
    setRegPasswordFocused(false);
    setCapsLockOn(false);
    setLoginWebsite('');
    setRegWebsite('');
    setMobileMenuOpen(false);
    setAuthTab(tab);
    setShowAuthModal(true);
  };

  const handleCookieChoice = (choice: CookieConsentChoice) => {
    try {
      localStorage.setItem(COOKIE_CONSENT_STORAGE_KEY, choice);
    } catch {
      // almacenamiento bloqueado
    }
    setShowCookieBanner(false);
  };

  const openInspector = (buildIdx: number, hotspotId?: string) => {
    setInitialHotspotId(hotspotId ?? null);
    setLightboxIndex(buildIdx);
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!loginEmailValid) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }
    if (!loginPasswordReady) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    setSubmitting(true);
    try {
      await login(email, password, loginWebsite || undefined);
    } catch (err) {
      setError(err instanceof ApiProblemError ? err.message : 'Error al iniciar sesión');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!regDniValid) {
      setError('El DNI debe tener exactamente 8 dígitos numéricos.');
      return;
    }
    if (!regPhoneValid) {
      setError('El celular debe tener 9 dígitos y empezar con el número 9.');
      return;
    }
    if (!regEmailValid) {
      setError('Ingresa un correo electrónico válido.');
      return;
    }
    if (!passwordStrength.isValid) {
      setError(
        'La contraseña debe tener mínimo 8 caracteres, mayúscula, minúscula, número y símbolo.',
      );
      return;
    }
    if (!passwordsMatch) {
      setError('Las contraseñas no coinciden. Verifica la confirmación.');
      return;
    }
    setSubmitting(true);
    try {
      await register({
        fullName: regName.trim(),
        documentNumber: regDoc,
        phone: regPhone,
        email: regEmail.trim(),
        password: regPassword,
        ...(regWebsite ? { website: regWebsite } : {}),
      });
    } catch (err) {
      setError(err instanceof ApiProblemError ? err.message : 'Error al crear la cuenta');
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
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#24272F] bg-[#0B0B0D]/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6">
          <a href="#" className="flex items-center gap-3 focus:outline-none">
            <img
              src="/images/carfix-emblem.png"
              alt="Logo CarFix Pro"
              className="h-9 w-auto object-contain sm:h-10"
            />
            <div className="leading-none">
              <span className="font-display text-2xl font-extrabold tracking-wider text-white">
                CARFIX <span className="text-[#F5B400]">PRO</span>
              </span>
              <p className="text-[10px] font-semibold uppercase tracking-[0.25em] text-[#F5B400]/80">
                AUTOMOTIVE GARAGE OS
              </p>
            </div>
          </a>

          <nav
            aria-label="Navegación principal"
            className="flex items-center gap-3 text-xs font-semibold uppercase tracking-widest text-zinc-400 sm:gap-6"
          >
            <a href="#servicios" className="hidden transition hover:text-[#F5B400] lg:inline">
              Servicios
            </a>
            <a href="#trabajos" className="hidden transition hover:text-[#F5B400] lg:inline">
              Trabajos
            </a>
            <a href="#proceso" className="hidden transition hover:text-[#F5B400] md:inline">
              Proceso
            </a>
            <a href="#resenas" className="hidden transition hover:text-[#F5B400] md:inline">
              Reseñas
            </a>
            <a href="#seguimiento" className="hidden transition hover:text-[#F5B400] md:inline">
              Seguimiento
            </a>
            <a href="#ubicacion" className="hidden transition hover:text-[#F5B400] xl:inline">
              Ubicación
            </a>
            <Button
              size="sm"
              onClick={() => (onReturnToPanel ? onReturnToPanel() : openAuthModal('login'))}
            >
              {onReturnToPanel ? 'Volver al Panel' : 'Acceder al Sistema'}{' '}
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label={mobileMenuOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
              aria-expanded={mobileMenuOpen}
              className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-[#24272F] bg-[#14161B] text-zinc-200 transition hover:border-[#F5B400] hover:text-[#F5B400] lg:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </nav>
        </div>

        {/* Menú desplegable móvil */}
        {mobileMenuOpen && (
          <nav
            aria-label="Navegación móvil"
            className="border-t border-[#24272F] bg-[#0F1013] px-4 py-3 lg:hidden"
          >
            <div className="flex flex-col gap-2 text-xs font-semibold uppercase tracking-widest text-zinc-300">
              {[
                { href: '#servicios', label: 'Servicios' },
                { href: '#trabajos', label: 'Trabajos' },
                { href: '#proceso', label: 'Proceso' },
                { href: '#resenas', label: 'Reseñas' },
                { href: '#seguimiento', label: 'Seguimiento en Vivo' },
                { href: '#ubicacion', label: 'Ubicación (Ayacucho)' },
              ].map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-sm px-2 py-2 transition hover:bg-[#14161B] hover:text-[#F5B400]"
                >
                  {link.label}
                </a>
              ))}
            </div>
          </nav>
        )}
      </header>

      <main>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#24272F]">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: "url('/images/hero-car.webp')" }}
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B0B0D] via-[#0B0B0D]/75 to-transparent" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0B0B0D] via-transparent to-transparent" />

        <div className="relative mx-auto flex min-h-[540px] max-w-7xl items-center px-4 py-20 sm:px-6 lg:min-h-[600px]">
          <div className="max-w-2xl space-y-5">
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
              Diagnóstico computarizado con evidencia fotográfica, repuestos certificados, auxilio
              mecánico vial 24/7 con GPS y seguimiento en vivo desde tu celular.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Button
                size="lg"
                onClick={() => (onReturnToPanel ? onReturnToPanel() : openAuthModal('register'))}
              >
                {onReturnToPanel ? 'Volver al Panel' : 'Crear Cuenta Cliente'}{' '}
                <ChevronRight className="h-4 w-4" />
              </Button>
              <a href="#seguimiento">
                <Button size="lg" variant="outline">
                  Rastrear mi Vehículo <ChevronRight className="h-4 w-4" />
                </Button>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* Servicios */}
      <section id="servicios" className="scroll-mt-20 border-b border-[#24272F] bg-[#0F1013] py-12">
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
                  className="group rounded-sm border border-[#24272F] bg-[#14161B] p-4 transition duration-300 hover:-translate-y-1 hover:border-[#F5B400]/60"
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

      {/* Métricas de Negocio */}
      <section className="border-b border-[#24272F] bg-[#0B0B0D] py-10">
        <div className="mx-auto grid max-w-7xl items-center gap-8 px-4 sm:px-6 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <h2 className="font-display text-3xl font-extrabold uppercase leading-tight text-white">
              RENDIMIENTO PROBADO.
              <br />
              <span className="text-[#F5B400]">RESULTADOS REALES.</span>
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Diagnóstico transparente, repuestos garantizados y seguimiento en vivo para tu
              vehículo.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:col-span-8">
            {[
              { value: '24/7', label: 'AUXILIO VIAL GPS' },
              { value: '+1,500', label: 'VEHÍCULOS ATENDIDOS' },
              { value: '100%', label: 'PRESUPUESTO PREVIO' },
              { value: '6 MESES', label: 'GARANTÍA DE TALLER' },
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

      {/* Trabajos Destacados — Imágenes Interactivas con Hotspots de Piezas */}
      <section id="trabajos" className="scroll-mt-20 border-b border-[#24272F] bg-[#0F1013] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-zinc-300">
                <span className="h-0.5 w-5 bg-[#F5B400]" />
                TRABAJOS DESTACADOS · PASA EL MOUSE POR LAS PIEZAS O EXPANDE
              </p>
              <h2 className="font-display text-3xl font-extrabold uppercase tracking-wide text-white">
                INGENIERÍA EN CADA <span className="text-[#F5B400]">PIEZA</span>
              </h2>
            </div>
            <a href={WHATSAPP_URL} target="_blank" rel="noreferrer">
              <Button variant="outline" size="sm">
                Cotizar por WhatsApp <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </a>
          </div>

          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {FEATURED_BUILDS.map((item, idx) => {
              const hoveredName = hoveredCardPart[idx];
              return (
                <div
                  key={item.title}
                  className="group overflow-hidden rounded-sm border border-[#24272F] bg-[#14161B] transition-all duration-300 hover:border-[#F5B400]/70 hover:shadow-[0_18px_40px_rgba(245,180,0,0.12)]"
                >
                  <div className="relative aspect-video overflow-hidden bg-black">
                    <img
                      src={item.image}
                      alt={item.title}
                      loading="lazy"
                      onClick={() => openInspector(idx)}
                      className="h-full w-full cursor-pointer object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#14161B] via-transparent to-transparent" />
                    <span className="pointer-events-none absolute left-2.5 top-2.5 rounded-sm bg-[#0B0B0D]/85 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-[#F5B400] backdrop-blur">
                      {item.tag}
                    </span>

                    <button
                      type="button"
                      onClick={() => openInspector(idx)}
                      className="absolute right-2.5 top-2.5 inline-flex items-center gap-1 rounded-sm border border-[#F5B400]/50 bg-black/80 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white transition hover:bg-[#F5B400] hover:text-black"
                      title="Expandir inspector de piezas"
                    >
                      <Maximize2 className="h-3 w-3" /> Expandir
                    </button>

                    {/* Hotspots interactivos directamente sobre las piezas de cada tarjeta */}
                    {item.hotspots.map((spot) => (
                      <button
                        key={spot.id}
                        type="button"
                        style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                        onMouseEnter={() =>
                          setHoveredCardPart((prev) => ({ ...prev, [idx]: spot.partName }))
                        }
                        onMouseLeave={() =>
                          setHoveredCardPart((prev) => {
                            const copy = { ...prev };
                            delete copy[idx];
                            return copy;
                          })
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          openInspector(idx, spot.id);
                        }}
                        aria-label={`Inspeccionar ${spot.partName}`}
                        className="absolute z-20 flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white bg-[#F5B400] shadow-[0_0_12px_rgba(245,180,0,0.9)] transition hover:scale-150"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-black" />
                      </button>
                    ))}

                    {/* Indicador dinámico de la pieza al pasar el mouse */}
                    {hoveredName && (
                      <div className="pointer-events-none absolute bottom-2 left-2 right-2 z-20 truncate rounded-sm border border-[#F5B400]/60 bg-black/85 px-2.5 py-1 text-[11px] font-bold text-[#F5B400] backdrop-blur">
                        {hoveredName}
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 p-4">
                    <h3 className="font-display text-lg font-bold uppercase tracking-wide text-white">
                      {item.title}
                    </h3>
                    <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">
                      {item.specs}
                    </p>
                    <button
                      type="button"
                      onClick={() => openInspector(idx)}
                      className="inline-flex items-center gap-1 pt-2 text-[11px] font-bold uppercase tracking-widest text-[#F5B400] transition hover:translate-x-1"
                    >
                      <Crosshair className="h-3.5 w-3.5" /> Inspeccionar {item.hotspots.length} Piezas
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Nuestro Proceso */}
      <section id="proceso" className="scroll-mt-20 border-b border-[#24272F] bg-[#0B0B0D] py-12">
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

      {/* Reseñas */}
      <section id="resenas" className="scroll-mt-20 border-b border-[#24272F] bg-[#0F1013] py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="mb-8 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-zinc-300">
            <span className="h-0.5 w-5 bg-[#F5B400]" />
            LO QUE DICEN NUESTROS CLIENTES
          </p>
          <div className="grid gap-5 md:grid-cols-3">
            {REVIEWS.map((r, idx) => (
              <div
                key={r.name}
                className="flex flex-col justify-between rounded-sm border border-[#24272F] bg-[#14161B] p-5 transition hover:border-[#F5B400]/50"
              >
                <div>
                  <div className="mb-3 flex gap-1 text-[#F5B400]">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-[#F5B400]" />
                    ))}
                  </div>
                  <p className="text-sm leading-relaxed text-zinc-300">{r.quote}</p>
                </div>
                <div className="mt-5 flex items-center gap-3 border-t border-[#24272F] pt-4">
                  <button
                    type="button"
                    onClick={() => openInspector(idx % FEATURED_BUILDS.length)}
                    className="shrink-0 overflow-hidden rounded-full border border-[#F5B400]/60 transition hover:scale-110"
                    title="Expandir foto interactiva"
                  >
                    <img
                    src={r.photo}
                    alt={r.vehicle}
                    loading="lazy"
                    width={44}
                    height={44}
                    className="h-11 w-11 object-cover"
                  />
                  </button>
                  <div>
                    <p className="font-display text-base font-bold uppercase tracking-wide text-white">
                      {r.name}
                    </p>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#F5B400]">
                      {r.vehicle}
                    </p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contacto y Seguimiento en Vivo */}
      <section id="seguimiento" className="scroll-mt-20 bg-[#0B0B0D] py-14">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-5">
            <h2 className="font-display text-4xl font-extrabold uppercase leading-none text-white">
              ¿LISTO PARA DARLE A TU AUTO{' '}
              <span className="text-[#F5B400]">ATENCIÓN DE PRECISIÓN?</span>
            </h2>
            <p className="text-sm text-zinc-400">
              Crea tu cuenta de cliente para aprobar cotizaciones en línea, ver tu historial y pedir
              auxilio vial 24/7, o escríbenos directo por WhatsApp.
            </p>
            <div className="space-y-2 pt-2 text-sm text-zinc-300">
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#F5B400]" /> +51 916 863 361 (WhatsApp &amp; Auxilio
                24/7)
              </p>
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#F5B400]" /> Huamanga, Ayacucho · Taller y Rescate
                Vial GPS
              </p>
            </div>
            <div className="flex flex-wrap gap-3 pt-2">
              <a href={WHATSAPP_URL} target="_blank" rel="noreferrer">
                <Button size="lg" className="bg-[#25D366] text-black hover:bg-[#22c55e]">
                  Escribir por WhatsApp <ChevronRight className="h-4 w-4" />
                </Button>
              </a>
              <Button size="lg" variant="outline" onClick={() => openAuthModal('register')}>
                <UserPlus className="h-4 w-4" /> Registrarme
              </Button>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-md border border-[#24272F] bg-[#14161B] p-6">
              <div className="mb-3 flex items-center gap-2">
                <Search className="h-5 w-5 text-[#F5B400]" />
                <h3 className="font-display text-2xl font-bold uppercase tracking-wide text-white">
                  Seguimiento de Vehículo en Vivo
                </h3>
              </div>
              <p className="mb-4 text-xs text-zinc-400">
                Ingresa tu <strong className="text-white">número de placa</strong> (ej.{' '}
                <code className="text-[#F5B400]">ABC-123</code>) o tu{' '}
                <strong className="text-white">código corto</strong> (ej.{' '}
                <code className="text-[#F5B400]">CF-4821</code>) para ver el estado al instante.
              </p>
              <form onSubmit={handleTrack} className="flex gap-2">
                <Input
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value)}
                  placeholder="Placa (ABC-123) o código (CF-4821)"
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
        </div>
      </section>

      {/* Ubicación del Taller — Huamanga, Ayacucho */}
      <WorkshopLocationMap whatsappUrl={WHATSAPP_URL} />
      </main>

      <footer className="border-t border-[#24272F] bg-[#08090B] py-10 text-xs text-zinc-400">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:grid-cols-2 lg:grid-cols-4 sm:px-6">
          <div className="space-y-2.5">
            <img
              src="/images/carfix-logo-transparent.png"
              alt="CarFix Pro"
              className="h-11 w-auto object-contain"
            />
            <p className="max-w-xs leading-relaxed text-zinc-500">
              Taller mecánico automotriz de precisión con diagnóstico ECU, repuestos certificados y
              auxilio vial 24/7.
            </p>
          </div>
          <div className="space-y-2">
            <p className="font-display text-sm font-bold uppercase tracking-wider text-white">
              Navegación Rápida
            </p>
            <div className="flex flex-col gap-1.5">
              <a href="#servicios" className="transition hover:text-[#F5B400]">
                Servicios &amp; Capacidades
              </a>
              <a href="#trabajos" className="transition hover:text-[#F5B400]">
                Trabajos Destacados
              </a>
              <a href="#proceso" className="transition hover:text-[#F5B400]">
                Proceso de Reparación
              </a>
              <a href="#seguimiento" className="transition hover:text-[#F5B400]">
                Seguimiento en Vivo
              </a>
              <a href="#ubicacion" className="transition hover:text-[#F5B400]">
                Ubicación (Huamanga, Ayacucho)
              </a>
            </div>
          </div>
          <div className="space-y-2">
            <p className="font-display text-sm font-bold uppercase tracking-wider text-white">
              Legal &amp; Privacidad
            </p>
            <div className="flex flex-col items-start gap-1.5">
              <button
                type="button"
                onClick={() => setLegalDoc('privacy')}
                className="transition hover:text-[#F5B400]"
              >
                Política de Privacidad
              </button>
              <button
                type="button"
                onClick={() => setLegalDoc('terms')}
                className="transition hover:text-[#F5B400]"
              >
                Términos y Condiciones
              </button>
              <button
                type="button"
                onClick={() => setLegalDoc('cookies')}
                className="transition hover:text-[#F5B400]"
              >
                Política de Cookies
              </button>
              <button
                type="button"
                onClick={() => setShowCookieBanner(true)}
                className="text-[11px] text-zinc-500 underline-offset-2 transition hover:text-[#F5B400] hover:underline"
              >
                Preferencias de Cookies
              </button>
            </div>
          </div>
          <div className="space-y-2">
            <p className="font-display text-sm font-bold uppercase tracking-wider text-white">
              Atención &amp; Auxilio 24/7
            </p>
            <p className="flex items-center gap-2 text-zinc-300">
              <Phone className="h-3.5 w-3.5 text-[#F5B400]" /> +51 916 863 361
            </p>
            <p className="flex items-center gap-2 text-zinc-400">
              <MapPin className="h-3.5 w-3.5 text-[#F5B400]" /> Huamanga, Ayacucho, Perú · Rescate
              GPS
            </p>
            <p className="pt-2 text-[11px] text-zinc-500">
              © {new Date().getFullYear()} CarFix Pro · carfixpro.dev
            </p>
          </div>
        </div>
      </footer>

      {/* Botón Flotante de WhatsApp (+51 916863361) */}
      <PublicChatWidget
        whatsappUrl={WHATSAPP_URL}
        onOpenRegister={() => openAuthModal('register')}
      />
      <a
        href={WHATSAPP_URL}
        target="_blank"
        rel="noreferrer"
        aria-label="Contactar por WhatsApp al 916863361"
        className="group fixed bottom-5 right-5 z-40 flex items-center gap-2.5 rounded-full border border-[#25D366]/60 bg-[#25D366] px-4 py-3 text-black shadow-xl shadow-black/60 transition hover:scale-105 hover:bg-[#22c55e]"
      >
        <svg viewBox="0 0 32 32" className="h-5 w-5 fill-current" aria-hidden="true">
          <path d="M16.01 3C8.84 3 3 8.83 3 16c0 2.54.73 4.92 1.99 6.93L3.67 29l6.24-1.64A12.94 12.94 0 0 0 16.01 29C23.18 29 29 23.17 29 16S23.18 3 16.01 3zm7.58 18.37c-.32.9-1.88 1.72-2.6 1.83-.67.1-1.52.14-2.45-.15-.57-.18-1.3-.42-2.23-.82-3.93-1.7-6.5-5.67-6.7-5.93-.2-.26-1.6-2.13-1.6-4.07 0-1.94 1.01-2.89 1.37-3.28.36-.39.78-.49 1.04-.49.26 0 .52.01.75.02.24.01.56-.09.88.67.32.78 1.1 2.7 1.2 2.9.1.2.16.43.03.69-.13.26-.2.42-.39.65-.2.23-.41.51-.59.68-.2.2-.4.41-.17.81.23.39 1.02 1.68 2.19 2.72 1.5 1.34 2.77 1.76 3.16 1.96.39.2.62.17.85-.1.23-.26.98-1.14 1.24-1.53.26-.39.52-.33.88-.2.36.13 2.28 1.07 2.67 1.27.39.2.65.29.75.46.1.16.1.94-.22 1.84z" />
        </svg>
        <span className="hidden text-xs font-extrabold uppercase tracking-wider sm:inline">
          WhatsApp
        </span>
      </a>

      {/* Inspector Interactivo de Piezas (Expandible + Hover por Pieza) */}
      <InteractivePartsLightbox
        items={FEATURED_BUILDS}
        activeIndex={lightboxIndex}
        initialHotspotId={initialHotspotId}
        onClose={() => setLightboxIndex(null)}
        onChangeIndex={(idx) => {
          setInitialHotspotId(null);
          setLightboxIndex(idx);
        }}
        onRequestService={() => openAuthModal('register')}
      />

      {/* Modal de Acceso al Sistema */}
      <Modal
        open={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        title="Acceso al Sistema"
        subtitle="Portal seguro de clientes y equipo CarFix Pro"
        icon={<ShieldCheck className="h-4 w-4" />}
        maxWidthClass={authTab === 'register' ? 'max-w-lg' : 'max-w-md'}
      >
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-sm border border-[#24272F] bg-[#0B0B0D] p-1">
          <button
            type="button"
            onClick={() => {
              setError(null);
              setRegPasswordFocused(false);
              setAuthTab('login');
            }}
            className={`rounded-sm py-2 text-xs font-bold uppercase tracking-wider transition ${
              authTab === 'login'
                ? 'bg-[#F5B400] text-black shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Iniciar Sesión
          </button>
          <button
            type="button"
            onClick={() => {
              setError(null);
              setRegPasswordFocused(false);
              setAuthTab('register');
            }}
            className={`rounded-sm py-2 text-xs font-bold uppercase tracking-wider transition ${
              authTab === 'register'
                ? 'bg-[#F5B400] text-black shadow-sm'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Crear Cuenta
          </button>
        </div>

        {authTab === 'login' ? (
          <form onSubmit={handleLogin} className="relative space-y-4">
            <FormField label="Correo electrónico" required>
              <div className="relative">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="usuario@carfixpro.pe"
                  className={
                    email.length > 0
                      ? loginEmailValid
                        ? 'border-emerald-500/60 pr-9'
                        : 'border-amber-500/60 pr-9'
                      : ''
                  }
                  autoFocus
                  required
                />
                {email.length > 0 && (
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                    {loginEmailValid ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    ) : (
                      <AlertCircle className="h-4 w-4 text-amber-400" />
                    )}
                  </span>
                )}
              </div>
              {email.length > 0 && !loginEmailValid && (
                <p className="mt-1 text-[11px] text-amber-400">
                  Ingresa un formato válido, ej. nombre@correo.com
                </p>
              )}
            </FormField>
            <FormField label="Contraseña" hint="Mín. 8 caracteres" required>
              <div className="relative">
                <Input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={handlePasswordKeyEvent}
                  onKeyDown={handlePasswordKeyEvent}
                  placeholder="Ingresa tu contraseña"
                  minLength={8}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-[#F5B400]"
                  aria-label="Mostrar u ocultar contraseña"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1 text-zinc-400">
                  <Lock className="h-3 w-3 text-[#F5B400]" />
                  {password.length === 0
                    ? 'Usa tu contraseña registrada (mín. 8 caracteres)'
                    : loginPasswordReady
                      ? 'Longitud válida'
                      : `Faltan ${8 - password.length} caracteres`}
                </span>
                {capsLockOn && (
                  <span className="font-semibold text-amber-400">Bloq Mayús activo</span>
                )}
              </div>
            </FormField>
            {error && (
              <p className="rounded-sm border border-red-500/40 bg-red-500/10 p-2.5 text-xs font-medium text-red-400">
                {error}
              </p>
            )}
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={submitting || !loginEmailValid || !loginPasswordReady}
            >
              {submitting ? 'Ingresando...' : 'Iniciar Sesión'}
              <ChevronRight className="h-4 w-4" />
            </Button>
            <HoneypotField id="login-website" value={loginWebsite} onChange={setLoginWebsite} />
          </form>
        ) : (
          <form onSubmit={handleRegister} className="relative space-y-3">
            <HoneypotField id="register-website" value={regWebsite} onChange={setRegWebsite} />
            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Nombre completo" required>
                <Input
                  placeholder="Ej: Juan Pérez"
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  autoFocus
                  required
                />
              </FormField>
              <FormField label="Correo electrónico" required>
                <div className="relative">
                  <Input
                    type="email"
                    placeholder="tu@correo.com"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    className={
                      regEmail.length > 0
                        ? regEmailValid
                          ? 'border-emerald-500/60 pr-9'
                          : 'border-amber-500/60 pr-9'
                        : ''
                    }
                    required
                  />
                  {regEmail.length > 0 && (
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
                      {regEmailValid ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      ) : (
                        <AlertCircle className="h-4 w-4 text-amber-400" />
                      )}
                    </span>
                  )}
                </div>
              </FormField>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <FormField label="DNI (8 dígitos)" required>
                <Input
                  inputMode="numeric"
                  maxLength={8}
                  pattern="\d{8}"
                  placeholder="Ej: 45678912"
                  value={regDoc}
                  onChange={(e) => setRegDoc(sanitizeDniInput(e.target.value))}
                  className={
                    regDoc.length > 0
                      ? regDniValid
                        ? 'border-emerald-500/60'
                        : 'border-amber-500/60'
                      : ''
                  }
                  required
                />
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span className={regDniValid ? 'text-emerald-400' : 'text-zinc-400'}>
                    {regDniValid ? 'DNI válido' : 'Obligatorio 8 dígitos'}
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      regDniValid ? 'text-emerald-400' : 'text-zinc-500'
                    }`}
                  >
                    {regDoc.length}/8
                  </span>
                </div>
              </FormField>
              <FormField label="Celular / WhatsApp" required>
                <Input
                  inputMode="numeric"
                  maxLength={9}
                  pattern="9\d{8}"
                  placeholder="Ej: 916863361"
                  value={regPhone}
                  onChange={(e) => setRegPhone(sanitizePeruvianPhoneInput(e.target.value))}
                  className={
                    regPhone.length > 0
                      ? regPhoneValid
                        ? 'border-emerald-500/60'
                        : 'border-red-500/60'
                      : ''
                  }
                  required
                />
                <div className="mt-1 flex items-center justify-between text-[11px]">
                  <span
                    className={
                      !regPhoneStartsWith9
                        ? 'font-medium text-red-400'
                        : regPhoneValid
                          ? 'text-emerald-400'
                          : 'text-zinc-400'
                    }
                  >
                    {!regPhoneStartsWith9
                      ? 'Debe empezar con 9'
                      : regPhoneValid
                        ? 'Celular válido'
                        : 'Empieza con 9'}
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      regPhoneValid ? 'text-emerald-400' : 'text-zinc-500'
                    }`}
                  >
                    {regPhone.length}/9
                  </span>
                </div>
              </FormField>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <FormField label="Contraseña segura" required>
                <div className="relative">
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="Ej: Taller2026!"
                    minLength={8}
                    value={regPassword}
                    onFocus={() => setRegPasswordFocused(true)}
                    onBlur={() => setRegPasswordFocused(false)}
                    onChange={(e) => setRegPassword(e.target.value)}
                    onKeyUp={handlePasswordKeyEvent}
                    onKeyDown={handlePasswordKeyEvent}
                    className={
                      regPassword.length > 0
                        ? passwordStrength.isValid
                          ? 'border-emerald-500/60 pr-10'
                          : 'border-amber-500/60 pr-10'
                        : 'pr-10'
                    }
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-[#F5B400]"
                    aria-label="Mostrar u ocultar contraseña"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {!showPasswordHints && passwordStrength.isValid && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-medium text-emerald-400">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Contraseña segura
                  </p>
                )}
              </FormField>

              <FormField label="Confirmar contraseña" required>
                <div className="relative">
                  <Input
                    type={showConfirmPassword ? 'text' : 'password'}
                    placeholder="Repite tu contraseña"
                    minLength={8}
                    value={regConfirmPassword}
                    onChange={(e) => setRegConfirmPassword(e.target.value)}
                    className={
                      regConfirmPassword.length > 0
                        ? passwordsMatch && passwordStrength.isValid
                          ? 'border-emerald-500/60 pr-10'
                          : 'border-red-500/60 pr-10'
                        : 'pr-10'
                    }
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-[#F5B400]"
                    aria-label="Mostrar u ocultar confirmación de contraseña"
                  >
                    {showConfirmPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {regConfirmPassword.length > 0 && !passwordStrength.isValid && (
                  <p className="mt-1 flex items-start gap-1 text-[11px] font-medium text-amber-400">
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                      La contraseña aún no cumple:{' '}
                      {missingPasswordRules.map((r) => r.label.toLowerCase()).join(', ')}.
                    </span>
                  </p>
                )}
                {regConfirmPassword.length > 0 && passwordStrength.isValid && (
                  <p
                    className={`mt-1 flex items-center gap-1 text-[11px] font-medium ${
                      passwordsMatch ? 'text-emerald-400' : 'text-red-400'
                    }`}
                  >
                    {passwordsMatch ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Las contraseñas coinciden
                      </>
                    ) : (
                      <>
                        <AlertCircle className="h-3.5 w-3.5" /> Las contraseñas no coinciden
                      </>
                    )}
                  </p>
                )}
              </FormField>
            </div>

            {/* Sugerencias de contraseña: SOLO visibles al interactuar o mientras falten requisitos */}
            {showPasswordHints && (
              <div className="space-y-1.5 rounded-sm border border-[#24272F] bg-[#0B0D11] p-2.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-zinc-400">Sugerencia de seguridad:</span>
                  <span
                    className={
                      passwordStrength.level === 'strong'
                        ? 'font-bold text-emerald-400'
                        : passwordStrength.level === 'good'
                          ? 'font-bold text-[#F5B400]'
                          : passwordStrength.level === 'fair'
                            ? 'font-bold text-amber-400'
                            : passwordStrength.level === 'weak'
                              ? 'font-bold text-red-400'
                              : 'text-zinc-500'
                    }
                  >
                    {passwordStrength.label}
                  </span>
                </div>
                <div className="grid grid-cols-5 gap-1">
                  {[1, 2, 3, 4, 5].map((step) => {
                    const active = passwordStrength.score >= step;
                    const barColor =
                      passwordStrength.score >= 5
                        ? 'bg-emerald-500'
                        : passwordStrength.score >= 4
                          ? 'bg-[#F5B400]'
                          : passwordStrength.score >= 3
                            ? 'bg-amber-500'
                            : 'bg-red-500';
                    return (
                      <div
                        key={step}
                        className={`h-1 rounded-full transition-colors ${
                          active ? barColor : 'bg-[#24272F]'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 pt-0.5 sm:grid-cols-3">
                  {passwordStrength.rules.map((rule) => (
                    <div
                      key={rule.id}
                      className={`flex items-center gap-1 text-[10.5px] ${
                        rule.met ? 'text-emerald-400' : 'text-zinc-400'
                      }`}
                    >
                      {rule.met ? (
                        <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                      ) : (
                        <Circle className="h-3 w-3 shrink-0 text-zinc-600" />
                      )}
                      <span>{rule.label}</span>
                    </div>
                  ))}
                </div>
                {capsLockOn && (
                  <p className="text-[11px] font-semibold text-amber-400">
                    Aviso: tienes Bloq Mayús activado
                  </p>
                )}
              </div>
            )}

            {error && (
              <p className="rounded-sm border border-red-500/40 bg-red-500/10 p-2 text-xs font-medium text-red-400">
                {error}
              </p>
            )}
            <Button
              type="submit"
              size="lg"
              className="w-full"
              disabled={submitting || !canSubmitRegister}
            >
              {submitting ? 'Creando cuenta...' : 'Crear Cuenta de Cliente'}
              <ChevronRight className="h-4 w-4" />
            </Button>
            <p className="text-center text-[10.5px] leading-snug text-zinc-500">
              Al registrarte aceptas nuestros{' '}
              <button
                type="button"
                onClick={() => setLegalDoc('terms')}
                className="text-zinc-300 underline-offset-2 hover:text-[#F5B400] hover:underline"
              >
                Términos y Condiciones
              </button>{' '}
              y la{' '}
              <button
                type="button"
                onClick={() => setLegalDoc('privacy')}
                className="text-zinc-300 underline-offset-2 hover:text-[#F5B400] hover:underline"
              >
                Política de Privacidad
              </button>
              .
            </p>
          </form>
        )}
      </Modal>

      {/* Banner de Consentimiento de Cookies y Modales Legales */}
      <CookieConsentBanner
        visible={showCookieBanner}
        onAccept={handleCookieChoice}
        onOpenLegal={setLegalDoc}
      />
      <LegalModal doc={legalDoc} onClose={() => setLegalDoc(null)} />
    </div>
  );
}
