import type { WorkOrderStatus, WorkOrderSummary } from '@sgit/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, CheckCircle2, ClipboardList, Plus, UserCheck, X } from 'lucide-react';
import { type ChangeEvent, type FormEvent, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import { useAuth } from '@/context/auth-context';
import { apiClient, ApiProblemError } from '@/lib/api-client';

const KANBAN_COLUMNS: { status: WorkOrderStatus; label: string; color: string }[] = [
  { status: 'RECEPCION', label: 'Recepción', color: 'border-t-slate-500' },
  { status: 'DIAGNOSTICO', label: 'Diagnóstico', color: 'border-t-blue-500' },
  { status: 'PENDIENTE_APROBACION', label: 'Pend. Aprobación', color: 'border-t-amber-500' },
  { status: 'EN_REPARACION', label: 'En Reparación', color: 'border-t-purple-500' },
  { status: 'LISTO_PARA_ENTREGA', label: 'Listo Entrega', color: 'border-t-emerald-500' },
  { status: 'ENTREGADO', label: 'Entregado', color: 'border-t-teal-600' },
];

export function OrdersKanbanPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Form states
  const [vehicleId, setVehicleId] = useState('');
  const [problemDescription, setProblemDescription] = useState('');
  const [diagnosisNotes, setDiagnosisNotes] = useState('');
  const [quoteTotal, setQuoteTotal] = useState('0');
  const [selectedPartId, setSelectedPartId] = useState('');
  const [partQty, setPartQty] = useState('1');
  const [selectedTechId, setSelectedTechId] = useState('');

  const canCreate = user?.role === 'ADMIN' || user?.role === 'RECEPCION';

  const ordersQuery = useQuery({
    queryKey: ['orders'],
    queryFn: () => apiClient.listOrders(100),
    refetchInterval: 15_000,
  });

  const vehiclesQuery = useQuery({
    queryKey: ['vehicles'],
    queryFn: () => apiClient.listVehicles(),
    enabled: showNewModal,
  });

  const techsQuery = useQuery({
    queryKey: ['technicians'],
    queryFn: () => apiClient.listUsers('TECNICO'),
    enabled: Boolean(selectedOrderId || showNewModal) && user?.role !== 'CLIENTE',
  });

  const partsQuery = useQuery({
    queryKey: ['parts'],
    queryFn: () => apiClient.listParts(),
    enabled: Boolean(selectedOrderId) && user?.role !== 'CLIENTE',
  });

  const detailQuery = useQuery({
    queryKey: ['order', selectedOrderId],
    queryFn: () => apiClient.getOrder(selectedOrderId!),
    enabled: Boolean(selectedOrderId),
  });

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
    if (selectedOrderId) {
      void queryClient.invalidateQueries({ queryKey: ['order', selectedOrderId] });
    }
    void queryClient.invalidateQueries({ queryKey: ['parts'] });
  };

  const handleError = (err: unknown) => {
    setFeedback(err instanceof ApiProblemError ? err.message : 'Error al ejecutar operación');
  };

  const createMutation = useMutation({
    mutationFn: apiClient.createOrder,
    onSuccess: () => {
      setShowNewModal(false);
      setProblemDescription('');
      setFeedback(null);
      refresh();
    },
    onError: handleError,
  });

  const assignMutation = useMutation({
    mutationFn: ({ id, techId }: { id: string; techId: string }) =>
      apiClient.assignOrderTech(id, techId),
    onSuccess: () => {
      setFeedback('Técnico asignado correctamente');
      refresh();
    },
    onError: handleError,
  });

  const diagnosisMutation = useMutation({
    mutationFn: ({ id, notes, total }: { id: string; notes: string; total: number }) =>
      apiClient.submitDiagnosis(id, { diagnosisNotes: notes, quoteTotal: total }),
    onSuccess: () => {
      setDiagnosisNotes('');
      setFeedback('Diagnóstico registrado y notificación enviada al cliente');
      refresh();
    },
    onError: handleError,
  });

  const approveMutation = useMutation({
    mutationFn: ({
      id,
      parts,
    }: {
      id: string;
      parts: { partId: string; quantity: number }[];
    }) => apiClient.approveQuote(id, { parts }),
    onSuccess: () => {
      setFeedback('Cotización aprobada — Orden movida a EN_REPARACION');
      refresh();
    },
    onError: handleError,
  });

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
      notes,
    }: {
      id: string;
      status: WorkOrderStatus;
      notes?: string;
    }) => apiClient.transitionOrderStatus(id, { status, notes }),
    onSuccess: () => {
      setFeedback('Estado actualizado');
      refresh();
    },
    onError: handleError,
  });

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!vehicleId) return;
    createMutation.mutate({
      vehicleId,
      technicianId: selectedTechId || null,
      problemDescription,
    });
  };

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>, orderId: string) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFeedback('Solo se permiten imágenes JPEG, PNG o WEBP');
      return;
    }
    try {
      const presigned = await apiClient.presignPhoto(orderId, {
        contentType: file.type as 'image/jpeg' | 'image/png' | 'image/webp',
        fileSizeBytes: file.size,
      });
      await apiClient.attachPhoto(orderId, presigned.key);
      setFeedback('Foto vinculada a la orden (R2)');
      refresh();
    } catch (err) {
      handleError(err);
    }
  };

  const orders: WorkOrderSummary[] = ordersQuery.data?.data ?? [];
  const detail = detailQuery.data;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Tablero Kanban de Órdenes</h2>
          <p className="text-sm text-slate-500">
            Trazabilidad completa desde Recepción hasta Entrega
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setShowNewModal(true)}>
            <Plus className="h-4 w-4" /> Nueva Orden
          </Button>
        )}
      </div>

      {feedback && (
        <div className="flex items-center justify-between rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-sm text-blue-900">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-blue-700">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {KANBAN_COLUMNS.map((col) => {
          const colOrders = orders.filter((o) => o.status === col.status);
          return (
            <div
              key={col.status}
              className={`flex min-h-[320px] flex-col rounded-xl border border-slate-200 border-t-4 bg-slate-100/70 p-3 ${col.color}`}
            >
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  {col.label}
                </span>
                <Badge variant="secondary">{colOrders.length}</Badge>
              </div>
              <div className="space-y-2.5">
                {colOrders.map((order) => (
                  <Card
                    key={order.id}
                    onClick={() => setSelectedOrderId(order.id)}
                    className="cursor-pointer transition hover:border-blue-400 hover:shadow-md"
                  >
                    <CardContent className="space-y-1.5 p-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-bold text-blue-800">
                          {order.code}
                        </span>
                        <Badge variant="default">{order.vehiclePlate}</Badge>
                      </div>
                      <p className="line-clamp-2 text-xs text-slate-700">
                        {order.problemDescription}
                      </p>
                      <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                        <span>{order.technicianName ?? 'Sin técnico'}</span>
                        <span className="font-semibold text-slate-800">
                          S/ {order.quoteTotal.toFixed(2)}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Nueva Orden */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="w-full max-w-md">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Nueva Orden de Trabajo</CardTitle>
              <button onClick={() => setShowNewModal(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateSubmit} className="space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">Vehículo</label>
                  <select
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    value={vehicleId}
                    onChange={(e) => setVehicleId(e.target.value)}
                    required
                  >
                    <option value="">Seleccionar placa...</option>
                    {vehiclesQuery.data?.data.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.plate} — {v.brand} {v.model} ({v.year})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Técnico responsable (opcional)
                  </label>
                  <select
                    className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                    value={selectedTechId}
                    onChange={(e) => setSelectedTechId(e.target.value)}
                  >
                    <option value="">Sin asignar aún</option>
                    {techsQuery.data?.data.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Problema reportado
                  </label>
                  <Textarea
                    value={problemDescription}
                    onChange={(e) => setProblemDescription(e.target.value)}
                    placeholder="Describa la falla reportada por el cliente..."
                    required
                  />
                </div>
                <Button type="submit" className="w-full" disabled={createMutation.isPending}>
                  Crear Orden en RECEPCION
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Modal Detalle de Orden */}
      {selectedOrderId && detail && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <Card className="max-h-[90vh] w-full max-w-2xl overflow-y-auto">
            <CardHeader className="flex-row items-center justify-between border-b border-slate-100">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ClipboardList className="h-5 w-5 text-blue-700" />
                  {detail.code} — {detail.vehiclePlate}
                </CardTitle>
                <p className="text-xs text-slate-500">Cliente: {detail.customerName}</p>
              </div>
              <button onClick={() => setSelectedOrderId(null)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </CardHeader>

            <CardContent className="space-y-4 pt-4">
              <div className="flex flex-wrap items-center gap-2">
                <Badge>{detail.status}</Badge>
                <Badge variant={detail.quoteApproved ? 'success' : 'warning'}>
                  {detail.quoteApproved ? 'Cotización Aprobada' : 'Pendiente Aprobación'}
                </Badge>
                <span className="ml-auto text-sm font-bold text-slate-900">
                  Total: S/ {detail.quoteTotal.toFixed(2)}
                </span>
              </div>

              <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
                <p className="text-xs font-semibold text-slate-500">Problema reportado</p>
                <p>{detail.problemDescription}</p>
                {detail.diagnosisNotes && (
                  <>
                    <p className="mt-2 text-xs font-semibold text-slate-500">Diagnóstico técnico</p>
                    <p>{detail.diagnosisNotes}</p>
                  </>
                )}
              </div>

              {/* Asignar técnico */}
              {canCreate && detail.status === 'RECEPCION' && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 p-3">
                  <select
                    className="h-9 flex-1 rounded-lg border border-slate-300 px-2 text-sm"
                    value={selectedTechId || detail.technicianId || ''}
                    onChange={(e) => setSelectedTechId(e.target.value)}
                  >
                    <option value="">Seleccionar técnico...</option>
                    {techsQuery.data?.data.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.fullName}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      selectedTechId &&
                      assignMutation.mutate({ id: detail.id, techId: selectedTechId })
                    }
                  >
                    <UserCheck className="h-4 w-4" /> Asignar
                  </Button>
                  <Button
                    size="sm"
                    onClick={() =>
                      statusMutation.mutate({ id: detail.id, status: 'DIAGNOSTICO' })
                    }
                  >
                    Pasar a Diagnóstico
                  </Button>
                </div>
              )}

              {/* Registrar Diagnóstico y Cotización */}
              {detail.status === 'DIAGNOSTICO' && user?.role !== 'CLIENTE' && (
                <div className="space-y-2 rounded-lg border border-blue-200 bg-blue-50/50 p-3">
                  <p className="text-xs font-bold text-blue-900">
                    Registrar Diagnóstico y Cotización
                  </p>
                  <Textarea
                    value={diagnosisNotes}
                    onChange={(e) => setDiagnosisNotes(e.target.value)}
                    placeholder="Detalle del diagnóstico y trabajos requeridos..."
                  />
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={quoteTotal}
                      onChange={(e) => setQuoteTotal(e.target.value)}
                      placeholder="Monto cotizado (S/)"
                    />
                    <Button
                      onClick={() =>
                        diagnosisMutation.mutate({
                          id: detail.id,
                          notes: diagnosisNotes,
                          total: Number(quoteTotal),
                        })
                      }
                    >
                      Enviar Cotización
                    </Button>
                  </div>
                </div>
              )}

              {/* Aprobar Cotización (con o sin repuestos) */}
              {detail.status === 'PENDIENTE_APROBACION' &&
                (user?.role === 'ADMIN' ||
                  user?.role === 'RECEPCION' ||
                  user?.role === 'CLIENTE') && (
                  <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                    <p className="text-xs font-bold text-amber-900">
                      Aprobación de Cotización (descuento atómico opcional de repuesto)
                    </p>
                    {user.role !== 'CLIENTE' && (
                      <div className="flex gap-2">
                        <select
                          className="h-9 flex-1 rounded-lg border border-slate-300 bg-white px-2 text-sm"
                          value={selectedPartId}
                          onChange={(e) => setSelectedPartId(e.target.value)}
                        >
                          <option value="">Sin repuestos (solo mano de obra)</option>
                          {partsQuery.data?.data.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.sku} — {p.name} (Stock: {p.stockCurrent})
                            </option>
                          ))}
                        </select>
                        {selectedPartId && (
                          <Input
                            type="number"
                            min="1"
                            className="w-20"
                            value={partQty}
                            onChange={(e) => setPartQty(e.target.value)}
                          />
                        )}
                      </div>
                    )}
                    <div className="flex gap-2">
                      <Button
                        onClick={() =>
                          approveMutation.mutate({
                            id: detail.id,
                            parts: selectedPartId
                              ? [{ partId: selectedPartId, quantity: Number(partQty) || 1 }]
                              : [],
                          })
                        }
                      >
                        <CheckCircle2 className="h-4 w-4" /> Aprobar e Iniciar Reparación
                      </Button>
                      <Button
                        variant="destructive"
                        onClick={() =>
                          statusMutation.mutate({
                            id: detail.id,
                            status: 'CANCELADA_SIN_REPARACION',
                            notes: 'Cotización rechazada',
                          })
                        }
                      >
                        Rechazar
                      </Button>
                    </div>
                  </div>
                )}

              {/* Avanzar Reparación / Entrega */}
              {detail.status === 'EN_REPARACION' &&
                (user?.role === 'ADMIN' || user?.role === 'TECNICO') && (
                  <Button
                    onClick={() =>
                      statusMutation.mutate({ id: detail.id, status: 'LISTO_PARA_ENTREGA' })
                    }
                  >
                    Marcar LISTO PARA ENTREGA (Notificar Cliente)
                  </Button>
                )}

              {detail.status === 'LISTO_PARA_ENTREGA' && canCreate && (
                <Button
                  onClick={() => statusMutation.mutate({ id: detail.id, status: 'ENTREGADO' })}
                >
                  Confirmar ENTREGA y Cerrar Orden
                </Button>
              )}

              {/* Fotos R2 */}
              {user?.role !== 'CLIENTE' && (
                <div className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div className="text-xs text-slate-600">
                    <span className="font-semibold">Fotos adjuntas (R2):</span>{' '}
                    {detail.photos.length}
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-200">
                    <Camera className="h-4 w-4" /> Adjuntar Foto
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => void handlePhotoUpload(e, detail.id)}
                    />
                  </label>
                </div>
              )}

              {/* Historial auditable */}
              <div className="border-t border-slate-100 pt-3">
                <p className="mb-2 text-xs font-bold uppercase text-slate-500">
                  Historial Auditable de Estados
                </p>
                <div className="space-y-1.5">
                  {detail.history.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5 text-xs"
                    >
                      <span>
                        <strong>{h.previousStatus ?? 'INICIO'}</strong> →{' '}
                        <strong>{h.newStatus}</strong>
                        {h.notes ? ` — ${h.notes}` : ''}
                      </span>
                      <span className="text-slate-400">
                        {new Date(h.changedAt).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
