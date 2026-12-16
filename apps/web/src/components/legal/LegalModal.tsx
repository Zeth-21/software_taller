import { Cookie, FileText, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';

export type LegalDocType = 'privacy' | 'cookies' | 'terms';

interface LegalModalProps {
  doc: LegalDocType | null;
  onClose: () => void;
}

const META: Record<
  LegalDocType,
  { title: string; subtitle: string; icon: typeof Shield }
> = {
  privacy: {
    title: 'Política de Privacidad',
    subtitle: 'Ley N° 29733 — Protección de Datos Personales (Perú)',
    icon: Shield,
  },
  cookies: {
    title: 'Política de Cookies',
    subtitle: 'Uso de cookies esenciales y preferencias en carfixpro.dev',
    icon: Cookie,
  },
  terms: {
    title: 'Términos y Condiciones',
    subtitle: 'Condiciones de uso del portal y servicios de CarFix Pro',
    icon: FileText,
  },
};

export function LegalModal({ doc, onClose }: LegalModalProps) {
  if (!doc) return null;
  const info = META[doc];
  const Icon = info.icon;

  return (
    <Modal
      open={Boolean(doc)}
      onClose={onClose}
      title={info.title}
      subtitle={info.subtitle}
      icon={<Icon className="h-4 w-4" />}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4 text-xs leading-relaxed text-zinc-300">
        {doc === 'privacy' && (
          <>
            <p>
              En <strong className="text-white">CarFix Pro</strong> (<code>carfixpro.dev</code>)
              protegemos tus datos personales conforme a la{' '}
              <strong className="text-white">
                Ley N° 29733 (Ley de Protección de Datos Personales del Perú)
              </strong>{' '}
              y su Reglamento.
            </p>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#F5B400]">
                1. Datos que recopilamos
              </h3>
              <p>
                Recopilamos únicamente la información necesaria para brindarte el servicio
                automotriz: nombre completo, DNI (8 dígitos), número de celular/WhatsApp, correo
                electrónico, placa y datos técnicos de tu vehículo, así como coordenadas GPS cuando
                solicitas voluntariamente Auxilio Vial 24/7.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#F5B400]">
                2. Finalidad del tratamiento
              </h3>
              <p>
                Usamos tus datos para registrar órdenes de trabajo, enviarte diagnósticos con
                evidencia fotográfica, gestionar la aprobación de cotizaciones, coordinar auxilio
                mecánico vial y notificarte cuando tu vehículo esté listo para entrega.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#F5B400]">
                3. Seguridad y Derechos ARCO
              </h3>
              <p>
                Tus credenciales se protegen con cifrado PBKDF2-SHA256 y comunicaciones HTTPS
                estrictas. Jamás vendemos ni cedemos tus datos a terceros. Puedes ejercer tus
                derechos de Acceso, Rectificación, Cancelación y Oposición (ARCO) escribiendo a{' '}
                <strong className="text-white">WhatsApp +51 916 863 361</strong> o a{' '}
                <code className="text-[#F5B400]">privacidad@carfixpro.dev</code>.
              </p>
            </div>
          </>
        )}

        {doc === 'cookies' && (
          <>
            <p>
              <strong className="text-white">CarFix Pro</strong> utiliza cookies y almacenamiento
              local del navegador para garantizar la seguridad de tu sesión y ofrecer una
              experiencia rápida en <code>carfixpro.dev</code>.
            </p>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#F5B400]">
                1. Cookies estrictamente necesarias (Esenciales)
              </h3>
              <p>
                Permiten mantener tu sesión iniciada de forma segura, recordar tu preferencia de
                cookies y proteger los formularios contra accesos automatizados o fraude. No se
                pueden desactivar porque el sistema las requiere para operar.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#F5B400]">
                2. Cookies de preferencia y experiencia
              </h3>
              <p>
                Guardan ajustes de visualización (como la instalación PWA en tu celular y acceso
                rápido al seguimiento de tu vehículo) para agilizar tus futuras visitas. No usamos
                cookies invasivas de rastreo publicitario de terceros.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#F5B400]">
                3. Gestión de preferencias
              </h3>
              <p>
                Puedes modificar o retirar tu consentimiento en cualquier momento desde el enlace{' '}
                <strong className="text-white">Preferencias de Cookies</strong> en el pie de página
                o borrando los datos del sitio desde tu navegador.
              </p>
            </div>
          </>
        )}

        {doc === 'terms' && (
          <>
            <p>
              Al acceder y utilizar la plataforma <strong className="text-white">CarFix Pro</strong>{' '}
              (<code>carfixpro.dev</code>), aceptas los siguientes Términos y Condiciones de
              servicio:
            </p>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#F5B400]">
                1. Diagnóstico y Aprobación de Cotizaciones
              </h3>
              <p>
                Ninguna reparación mayor se ejecuta sin tu aprobación previa. Tras la inspección
                técnica recibirás un presupuesto detallado en tu portal de cliente; solo al aprobarlo
                iniciaremos los trabajos y la asignación de repuestos.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#F5B400]">
                2. Garantía de Servicio y Repuestos
              </h3>
              <p>
                Todos los trabajos realizados en CarFix Pro cuentan con garantía de mano de obra de
                hasta 6 meses (o 5,000 km, lo que ocurra primero), y los repuestos instalados
                mantienen la garantía oficial del fabricante o proveedor certificado.
              </p>
            </div>
            <div className="space-y-1">
              <h3 className="font-display text-sm font-bold uppercase tracking-wider text-[#F5B400]">
                3. Auxilio Mecánico Vial 24/7 y Uso Responsable
              </h3>
              <p>
                El servicio de auxilio vial con GPS está sujeto a disponibilidad de unidades y
                cobertura en Huamanga, Ayacucho y alrededores. El usuario se compromete a
                proporcionar datos veraces (DNI, teléfono y placa) y a no realizar usos indebidos o
                automatizados sobre la plataforma.
              </p>
            </div>
          </>
        )}

        <div className="flex justify-end border-t border-[#24272F] pt-3">
          <Button size="sm" onClick={onClose}>
            Entendido
          </Button>
        </div>
      </div>
    </Modal>
  );
}
