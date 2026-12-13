import type { UserRole } from '@sgit/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BarChart3, Clock, DollarSign, Users, Wrench } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { HoneypotRadarPanel } from '@/components/security/HoneypotRadarPanel';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input, Select } from '@/components/ui/input';
import { useAuth } from '@/context/auth-context';
import { apiClient, ApiProblemError } from '@/lib/api-client';

export function DashboardKpisPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPass, setNewPass] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('TECNICO');
  const [feedback, setFeedback] = useState<string | null>(null);

  const kpisQuery = useQuery({
    queryKey: ['kpis'],
    queryFn: () => apiClient.getKpis(),
  });

  const usersQuery = useQuery({
    queryKey: ['staff-users'],
    queryFn: () => apiClient.listUsers(),
    enabled: user?.role === 'ADMIN',
  });

  const createUserMutation = useMutation({
    mutationFn: apiClient.createUser,
    onSuccess: () => {
      setNewEmail('');
      setNewName('');
      setNewPass('');
      setFeedback('Usuario creado exitosamente');
      void queryClient.invalidateQueries({ queryKey: ['staff-users'] });
    },
    onError: (err) =>
      setFeedback(err instanceof ApiProblemError ? err.message : 'Error al crear usuario'),
  });

  const handleCreateUser = (e: FormEvent) => {
    e.preventDefault();
    createUserMutation.mutate({
      email: newEmail,
      fullName: newName,
      password: newPass,
      role: newRole,
    });
  };

  const kpis = kpisQuery.data;

  return (
    <div className="space-y-6">
      <div className="border-b border-[#24272F] pb-4">
        <h2 className="font-display text-2xl font-extrabold uppercase tracking-wider text-white">
          Telemetría KPI &amp; Personal
        </h2>
        <p className="text-xs text-zinc-400">
          Métricas operativas en tiempo real cacheadas en Upstash Redis (Neon PostgreSQL)
        </p>
      </div>

      {kpis && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-l-2 border-l-[#F5B400]">
              <CardContent className="flex items-center gap-3 p-4">
                <div className="rounded-sm bg-[#F5B400]/15 p-2.5 text-[#F5B400]">
                  <Wrench className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Entregadas / Total
                  </p>
                  <p className="font-display text-3xl font-extrabold text-white">
                    {kpis.summary.deliveredOrders}{' '}
                    <span className="text-lg text-zinc-500">/ {kpis.summary.totalOrders}</span>
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card className="border-l-2 border-l-purple-500">
              <CardContent className="flex items-center gap-3 p-4">
                <div className="rounded-sm bg-purple-500/15 p-2.5 text-purple-400">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Tiempo Promedio
                  </p>
                  <p className="font-display text-3xl font-extrabold text-white">
                    {kpis.summary.avgRepairHours} <span className="text-base text-zinc-400">HRS</span>
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card className="border-l-2 border-l-emerald-500">
              <CardContent className="flex items-center gap-3 p-4">
                <div className="rounded-sm bg-emerald-500/15 p-2.5 text-emerald-400">
                  <DollarSign className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Ingresos Aprobados
                  </p>
                  <p className="font-display text-3xl font-extrabold text-[#F5B400]">
                    S/ {kpis.summary.approvedRevenue.toFixed(2)}
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card className="border-l-2 border-l-red-500">
              <CardContent className="flex items-center gap-3 p-4">
                <div className="rounded-sm bg-red-500/15 p-2.5 text-red-400">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                    Alertas Stock Mínimo
                  </p>
                  <p className="font-display text-3xl font-extrabold text-red-400">
                    {kpis.lowStockCount}
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="h-4 w-4 text-[#F5B400]" /> Productividad por Técnico
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2.5">
                  {kpis.technicianProductivity.map((t) => (
                    <div
                      key={t.technicianId}
                      className="flex items-center justify-between rounded-sm border border-[#1E2128] bg-[#0B0D11] px-3 py-2.5 text-sm"
                    >
                      <span className="font-semibold text-zinc-100">{t.fullName}</span>
                      <div className="flex items-center gap-2 text-xs">
                        <Badge variant="success">{t.deliveredCount} entregadas</Badge>
                        <Badge variant="default">{t.activeCount} activas</Badge>
                        <span className="font-mono text-zinc-400">{t.avgRepairHours} h</span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-base">Top Repuestos Consumidos</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2.5">
                  {kpis.topConsumedParts.map((p) => (
                    <div
                      key={p.partId}
                      className="flex items-center justify-between rounded-sm border border-[#1E2128] bg-[#0B0D11] px-3 py-2.5 text-sm"
                    >
                      <span className="text-zinc-200">
                        <code className="mr-2 text-xs font-bold text-[#F5B400]">{p.sku}</code>
                        {p.name}
                      </span>
                      <Badge variant="secondary">{p.totalOut} uds</Badge>
                    </div>
                  ))}
                  {kpis.topConsumedParts.length === 0 && (
                    <p className="text-xs text-zinc-500">Sin consumos registrados en el período</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {user?.role === 'ADMIN' && (
        <>
          <HoneypotRadarPanel />
          <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-[#F5B400]" /> Gestión de Personal (RBAC)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {feedback && (
              <p className="rounded-sm border border-[#F5B400]/40 bg-[#F5B400]/10 p-2.5 text-xs text-[#F5B400]">
                {feedback}
              </p>
            )}
            <form onSubmit={handleCreateUser} className="grid items-end gap-3 md:grid-cols-5">
              <FormField label="Nombre completo" required>
                <Input
                  placeholder="Ej: Pedro Salas"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Correo" required>
                <Input
                  type="email"
                  placeholder="usuario@carfixpro.pe"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Contraseña" required>
                <Input
                  type="password"
                  placeholder="Mín. 8 caracteres"
                  minLength={8}
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  required
                />
              </FormField>
              <FormField label="Rol RBAC" required>
                <Select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                >
                  <option value="TECNICO">TECNICO</option>
                  <option value="RECEPCION">RECEPCION</option>
                  <option value="ADMIN">ADMIN</option>
                  <option value="CLIENTE">CLIENTE</option>
                </Select>
              </FormField>
              <Button type="submit" disabled={createUserMutation.isPending}>
                Crear Usuario
              </Button>
            </form>

            <div className="divide-y divide-[#1E2128] rounded-sm border border-[#24272F] bg-[#0B0D11]">
              {usersQuery.data?.data.map((u) => (
                <div key={u.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                  <div>
                    <p className="font-semibold text-zinc-100">{u.fullName}</p>
                    <p className="text-xs text-zinc-400">{u.email}</p>
                  </div>
                  <Badge variant={u.isActive ? 'default' : 'destructive'}>{u.role}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        </>
      )}
    </div>
  );
}
