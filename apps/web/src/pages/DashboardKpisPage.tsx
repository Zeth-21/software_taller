import type { UserRole } from '@sgit/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, BarChart3, Clock, DollarSign, Users, Wrench } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useAuth } from '@/context/auth-context';
import { apiClient, ApiProblemError } from '@/lib/api-client';

export function DashboardKpisPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPass, setNewPass] = useState('Taller2026!');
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
      <div>
        <h2 className="text-xl font-bold text-slate-900">Dashboard Operativo y Personal</h2>
        <p className="text-sm text-slate-500">
          KPIs en tiempo real cacheados en Redis (Read Replica PostgreSQL)
        </p>
      </div>

      {kpis && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="rounded-lg bg-blue-100 p-2.5 text-blue-700">
                  <Wrench className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Órdenes (Entregadas / Total)</p>
                  <p className="text-xl font-bold">
                    {kpis.summary.deliveredOrders} / {kpis.summary.totalOrders}
                  </p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="rounded-lg bg-purple-100 p-2.5 text-purple-700">
                  <Clock className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Tiempo Prom. Reparación</p>
                  <p className="text-xl font-bold">{kpis.summary.avgRepairHours} h</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="rounded-lg bg-emerald-100 p-2.5 text-emerald-700">
                  <DollarSign className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Ingresos Aprobados</p>
                  <p className="text-xl font-bold">S/ {kpis.summary.approvedRevenue.toFixed(2)}</p>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="flex items-center gap-3 p-4">
                <div className="rounded-lg bg-red-100 p-2.5 text-red-700">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-slate-500">Alertas Stock Mínimo</p>
                  <p className="text-xl font-bold">{kpis.lowStockCount}</p>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <BarChart3 className="h-4 w-4 text-blue-700" /> Productividad por Técnico
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {kpis.technicianProductivity.map((t) => (
                    <div
                      key={t.technicianId}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"
                    >
                      <span className="font-medium text-slate-800">{t.fullName}</span>
                      <div className="flex items-center gap-2 text-xs">
                        <Badge variant="success">{t.deliveredCount} entregadas</Badge>
                        <Badge variant="default">{t.activeCount} activas</Badge>
                        <span className="text-slate-500">{t.avgRepairHours} h</span>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Top Repuestos Consumidos</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {kpis.topConsumedParts.map((p) => (
                    <div
                      key={p.partId}
                      className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm"
                    >
                      <span>
                        <code className="mr-2 text-xs font-bold text-slate-600">{p.sku}</code>
                        {p.name}
                      </span>
                      <Badge variant="secondary">{p.totalOut} uds</Badge>
                    </div>
                  ))}
                  {kpis.topConsumedParts.length === 0 && (
                    <p className="text-xs text-slate-400">Sin consumos registrados en el período</p>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}

      {user?.role === 'ADMIN' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Users className="h-4 w-4 text-blue-700" /> Gestión de Personal (RBAC)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {feedback && (
              <p className="rounded-lg bg-blue-50 p-2.5 text-xs text-blue-900">{feedback}</p>
            )}
            <form onSubmit={handleCreateUser} className="grid gap-2 md:grid-cols-5">
              <Input
                placeholder="Nombre completo"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                required
              />
              <Input
                type="email"
                placeholder="Email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                required
              />
              <Input
                type="password"
                placeholder="Contraseña"
                value={newPass}
                onChange={(e) => setNewPass(e.target.value)}
                required
              />
              <select
                className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as UserRole)}
              >
                <option value="TECNICO">TECNICO</option>
                <option value="RECEPCION">RECEPCION</option>
                <option value="ADMIN">ADMIN</option>
                <option value="CLIENTE">CLIENTE</option>
              </select>
              <Button type="submit" disabled={createUserMutation.isPending}>
                Crear Usuario
              </Button>
            </form>

            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              {usersQuery.data?.data.map((u) => (
                <div key={u.id} className="flex items-center justify-between px-3 py-2 text-sm">
                  <div>
                    <p className="font-medium text-slate-900">{u.fullName}</p>
                    <p className="text-xs text-slate-500">{u.email}</p>
                  </div>
                  <Badge variant={u.isActive ? 'default' : 'destructive'}>{u.role}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
