import type { WorkOrderTracking } from '@sgit/contracts';
import { Search, ShieldCheck, Wrench } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/auth-context';
import { apiClient, ApiProblemError } from '@/lib/api-client';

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
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 px-4 py-10">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex items-center justify-center gap-3 text-white">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-600 shadow-lg">
            <Wrench className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight">AutoServicio Total</h1>
            <p className="text-sm text-blue-200">
              Sistema de Gestión Integral para Taller Mecánico (SGIT)
            </p>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-2">
          <Card className="border-slate-800/40 shadow-xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <ShieldCheck className="h-5 w-5 text-blue-700" />
                Acceso al Sistema (RBAC)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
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
                  <label className="mb-1 block text-xs font-medium text-slate-600">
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
                  <p className="rounded-lg bg-red-50 p-2.5 text-xs font-medium text-red-700">
                    {error}
                  </p>
                )}
                <Button type="submit" className="w-full" disabled={submitting}>
                  {submitting ? 'Ingresando...' : 'Iniciar Sesión'}
                </Button>
                <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
                  <p className="font-semibold text-slate-700">Cuentas demo (seed):</p>
                  <p>Admin: admin@autoservicio.pe</p>
                  <p>Recepción: recepcion@autoservicio.pe</p>
                  <p>Técnico: tecnico1@autoservicio.pe</p>
                  <p>Cliente: cliente@demo.pe (Clave: Taller2026!)</p>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="border-slate-800/40 shadow-xl">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-lg">
                <Search className="h-5 w-5 text-blue-700" />
                Consulta Rápida de Orden (Clientes)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleTrack} className="flex gap-2">
                <Input
                  value={trackCode}
                  onChange={(e) => setTrackCode(e.target.value)}
                  placeholder="Ej: OT-2026-000001"
                />
                <Button type="submit" variant="secondary">
                  Buscar
                </Button>
              </form>

              {trackError && (
                <p className="mt-3 rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">
                  {trackError}
                </p>
              )}

              {tracking && (
                <div className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-bold text-slate-900">
                      {tracking.code}
                    </span>
                    <Badge>{tracking.status}</Badge>
                  </div>
                  <p className="text-sm text-slate-700">
                    Placa: <strong>{tracking.plate}</strong> · Cotización:{' '}
                    <strong>S/ {tracking.quoteTotal.toFixed(2)}</strong>
                  </p>
                  <div className="space-y-1 border-t border-slate-200 pt-2">
                    <p className="text-xs font-semibold text-slate-500">Historial de estados</p>
                    {tracking.history.map((h, idx) => (
                      <div key={idx} className="flex justify-between text-xs text-slate-600">
                        <span>{h.newStatus}</span>
                        <span>{new Date(h.changedAt).toLocaleString()}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
