import { Cookie, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { LegalDocType } from './LegalModal';

export const COOKIE_CONSENT_STORAGE_KEY = 'carfixpro_cookie_consent';
export type CookieConsentChoice = 'all' | 'essential';

interface CookieConsentBannerProps {
  visible: boolean;
  onAccept: (choice: CookieConsentChoice) => void;
  onOpenLegal: (doc: LegalDocType) => void;
}

export function CookieConsentBanner({
  visible,
  onAccept,
  onOpenLegal,
}: CookieConsentBannerProps) {
  if (!visible) return null;

  return (
    <aside
      role="region"
      aria-label="Aviso de cookies"
      className="fixed bottom-4 left-4 right-20 z-40 max-w-md rounded-md border border-[#F5B400]/40 bg-[#121419]/95 p-4 shadow-2xl shadow-black/80 backdrop-blur sm:right-auto"
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-sm bg-[#F5B400]/15 text-[#F5B400]">
          <Cookie className="h-4 w-4" />
        </div>
        <div className="space-y-2.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <p className="font-display text-sm font-bold uppercase tracking-wider text-white">
              Uso de Cookies
            </p>
            <button
              type="button"
              onClick={() => onAccept('essential')}
              aria-label="Cerrar aviso de cookies"
              className="text-zinc-500 transition hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <p className="leading-relaxed text-zinc-400">
            Usamos cookies esenciales para proteger tu sesión y mejorar tu experiencia en{' '}
            <strong className="text-zinc-200">CarFix Pro</strong>. Revisa nuestra{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('cookies')}
              className="font-semibold text-[#F5B400] underline-offset-2 hover:underline"
            >
              Política de Cookies
            </button>{' '}
            y{' '}
            <button
              type="button"
              onClick={() => onOpenLegal('privacy')}
              className="font-semibold text-[#F5B400] underline-offset-2 hover:underline"
            >
              Política de Privacidad
            </button>
            .
          </p>
          <div className="flex flex-wrap gap-2 pt-0.5">
            <Button size="sm" onClick={() => onAccept('all')}>
              Aceptar todas
            </Button>
            <Button size="sm" variant="outline" onClick={() => onAccept('essential')}>
              Solo esenciales
            </Button>
          </div>
        </div>
      </div>
    </aside>
  );
}
