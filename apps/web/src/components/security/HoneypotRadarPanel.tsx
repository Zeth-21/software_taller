import type { HoneypotLayer, HoneypotSeverity } from '@sgit/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertOctagon,
  Ban,
  Eye,
  Radar,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { apiClient, ApiProblemError } from '@/lib/api-client';

const LAYER_LABELS: Record<HoneypotLayer, string> = {
  LAYER_1_FORM_TRAP: 'Capa 1 · Form Trap',
  LAYER_2_DECOY_ROUTE: 'Capa 2 · Ruta Señuelo',
  LAYER_3_CANARY_CREDENTIAL: 'Capa 3 · Canario',
};

function severityVariant(severity: HoneypotSeverity): 'destructive' | 'warning' | 'secondary' {
  if (severity === 'CRITICAL') return 'destructive';
  if (severity === 'HIGH') return 'warning';
  return 'secondary';
}

export function HoneypotRadarPanel() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<string | null>(null);

  const summaryQuery = useQuery({
    queryKey: ['honeypot-summary'],
    queryFn: apiClient.getHoneypotSummary,
    refetchInterval: 15_000,
  });

  const unbanMutation = useMutation({
    mutationFn: (ip: string) => apiClient.unbanHoneypotIp(ip),
    onSuccess: (res) => {
      setFeedback(
        res.unbanned
          ? `IP ${res.ip} desbloqueada correctamente del firewall Redis.`
          : `La IP ${res.ip} ya no tenía un bloqueo activo.`,
      );
      void queryClient.invalidateQueries({ queryKey: ['honeypot-summary'] });
    },
    onError: (err) => {
      setFeedback(err instanceof ApiProblemError ? err.message : 'No se pudo desbloquear la IP');
    },
  });

  const data = summaryQuery.data;

  return (
    <Card className="border-red-500/30 bg-[#111318]">
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b border-[#24272F] pb-4">
        <div className="space-y-1">
          <CardTitle className="flex items-center gap-2 text-base text-white">
            <Radar className="h-5 w-5 text-red-400" />
            Radar Honeypot — Defensa Activa (3 Capas)
            <Badge variant="destructive" className="ml-1 text-[10px]">
              SOLO ADMIN
            </Badge>
          </CardTitle>
          <p className="text-xs text-zinc-400">
            Detección de bots, rutas señuelo y credenciales canario con auto-ban en Upstash Redis
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void summaryQuery.refetch()}
          disabled={summaryQuery.isFetching}
        >
          <RefreshCw className={`h-3.5 w-3.5 ${summaryQuery.isFetching ? 'animate-spin' : ''}`} />
          Actualizar Radar
        </Button>
      </CardHeader>

      <CardContent className="space-y-5 pt-5">
        {feedback && (
          <div className="rounded-sm border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
            {feedback}
          </div>
        )}

        {summaryQuery.isError && (
          <div className="rounded-sm border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            No se pudo cargar la telemetría Honeypot. Verifica tu sesión ADMIN.
          </div>
        )}

        {data && (
          <>
            {/* KPIs del Radar */}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-sm border border-[#24272F] bg-[#0B0D11] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-zinc-400">
                  Eventos Registrados
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold text-white">
                  {data.stats.totalEvents}
                </p>
              </div>
              <div className="rounded-sm border border-red-500/30 bg-[#0B0D11] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-red-400">
                  IPs Bloqueadas Activas
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold text-red-400">
                  {data.stats.activeBansCount}
                </p>
              </div>
              <div className="rounded-sm border border-amber-500/30 bg-[#0B0D11] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-amber-400">
                  Capa 1 + Capa 2 (Bots/Scanners)
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold text-amber-300">
                  {data.stats.byLayer.LAYER_1_FORM_TRAP + data.stats.byLayer.LAYER_2_DECOY_ROUTE}
                </p>
              </div>
              <div className="rounded-sm border border-purple-500/30 bg-[#0B0D11] p-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-purple-400">
                  Capa 3 (Alertas Canario)
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold text-purple-300">
                  {data.stats.byLayer.LAYER_3_CANARY_CREDENTIAL}
                </p>
              </div>
            </div>

            {/* IPs Bloqueadas */}
            <div className="space-y-2.5">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-300">
                <Ban className="h-4 w-4 text-red-400" />
                IPs Bloqueadas en Upstash Redis ({data.activeBans.length})
              </h3>
              {data.activeBans.length === 0 ? (
                <div className="flex items-center gap-2 rounded-sm border border-emerald-500/20 bg-emerald-500/5 px-3 py-3 text-xs text-emerald-300">
                  <ShieldCheck className="h-4 w-4 shrink-0" />
                  Sin IPs bloqueadas actualmente. Todas las trampas están armadas y vigilando.
                </div>
              ) : (
                <div className="divide-y divide-[#1E2128] rounded-sm border border-[#24272F] bg-[#0B0D11]">
                  {data.activeBans.map((ban) => (
                    <div
                      key={ban.ip}
                      className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <code className="font-mono text-sm font-bold text-red-400">{ban.ip}</code>
                          <Badge variant="warning">{LAYER_LABELS[ban.layer]}</Badge>
                          <Badge variant="secondary">{ban.hitCount} impacto(s)</Badge>
                        </div>
                        <p className="text-zinc-300">{ban.reason}</p>
                        <p className="text-[11px] text-zinc-500">
                          Ruta: <code className="text-zinc-300">{ban.path}</code> · Expira:{' '}
                          {new Date(ban.expiresAt).toLocaleString()}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => unbanMutation.mutate(ban.ip)}
                        disabled={unbanMutation.isPending}
                        className="border-emerald-500/50 text-emerald-300 hover:bg-emerald-500/15"
                      >
                        <Unlock className="h-3.5 w-3.5" />
                        Desbloquear IP
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Eventos Recientes */}
            <div className="space-y-2.5">
              <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-zinc-300">
                <ShieldAlert className="h-4 w-4 text-[#F5B400]" />
                Últimos Eventos Detectados ({Math.min(data.recentEvents.length, 20)})
              </h3>
              {data.recentEvents.length === 0 ? (
                <p className="rounded-sm border border-[#24272F] bg-[#0B0D11] px-3 py-3 text-xs text-zinc-500">
                  Aún no se han registrado disparos de Honeypot.
                </p>
              ) : (
                <div className="max-h-72 divide-y divide-[#1E2128] overflow-y-auto rounded-sm border border-[#24272F] bg-[#0B0D11]">
                  {data.recentEvents.slice(0, 20).map((ev) => (
                    <div
                      key={ev.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={severityVariant(ev.severity)}>{ev.severity}</Badge>
                          <span className="font-semibold text-zinc-200">
                            {LAYER_LABELS[ev.layer]}
                          </span>
                          <code className="font-mono text-[#F5B400]">{ev.ip}</code>
                          <code className="text-[11px] text-zinc-400">
                            {ev.method} {ev.path}
                          </code>
                        </div>
                        <p className="text-[11px] text-zinc-400">{ev.detail}</p>
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                        {ev.exempt ? (
                          <Badge variant="secondary">EXENTA k6</Badge>
                        ) : ev.banned ? (
                          <Badge variant="destructive">BANEADA</Badge>
                        ) : (
                          <Badge variant="default">ALERTA</Badge>
                        )}
                        <span>{new Date(ev.timestamp).toLocaleTimeString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Trampas Armadas */}
            <div className="grid gap-3 border-t border-[#24272F] pt-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  <AlertOctagon className="h-3.5 w-3.5 text-purple-400" />
                  Credenciales Canario Armadas (Capa 3)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {data.canaryAccounts.map((acc) => (
                    <code
                      key={acc}
                      className="rounded-sm border border-purple-500/30 bg-purple-500/10 px-2 py-0.5 text-[11px] text-purple-300"
                    >
                      {acc}
                    </code>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  <Eye className="h-3.5 w-3.5 text-amber-400" />
                  Rutas Señuelo Activas (Capa 2)
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {data.decoyRoutes.map((route) => (
                    <code
                      key={route}
                      className="rounded-sm border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300"
                    >
                      {route}
                    </code>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
