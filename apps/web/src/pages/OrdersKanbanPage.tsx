import type { WorkOrderStatus, WorkOrderSummary } from '@sgit/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, CheckCircle2, ClipboardList, Plus, UserCheck, X } from 'lucide-react';
import { type ChangeEvent, type FormEvent, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormField, Input, Select, Textarea } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useAuth } from '@/context/auth-context';
import { apiClient, ApiProblemError } from '@/lib/api-client';

const KANBAN_COLUMNS: { status: WorkOrderStatus; label: string; color: string }[] = [
  { status: 'RECEPCION', label: 'Recepción', color: 'border-t-zinc-500' },
  { status: 'DIAGNOSTICO', label: 'Diagnóstico', color: 'border-t-sky-500' },
  { status: 'PENDIENTE_APROBACION', label: 'Pend. Aprobación', color: 'border-t-[#F5B400]' },
  { status: 'EN_REPARACION', label: 'En Reparación', color: 'border-t-purple-500' },
  { status: 'LISTO_PARA_ENTREGA', label: 'Listo Entrega', color: 'border-t-emerald-500' },
  { status: 'ENTREGADO', label: 'Entregado', color: 'border-t-teal-400' },
];

export function OrdersKanbanPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [showNewModal, setShowNewModal] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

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
      setFeedback('Orden de trabajo registrada en RECEPCION');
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
  const currentStepIdx = detail
    ? KANBAN_COLUMNS.findIndex((c) => c.status === detail.status)
    : -1;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#24272F] pb-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wider text-white">
            Tablero Kanban de Órdenes
          </h2>
          <p className="text-xs text-zinc-400">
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
        <div className="flex items-center justify-between rounded-sm border border-[#F5B400]/40 bg-[#F5B400]/10 px-4 py-2.5 text-xs font-medium text-[#F5B400]">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)} className="text-[#F5B400]">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {ordersQuery.isError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-300">
          <span>No se pudieron cargar las órdenes. Verifica tu conexión e inténtalo de nuevo.</span>
          <Button size="sm" variant="secondary" onClick={() => void ordersQuery.refetch()}>
            Reintentar
          </Button>
        </div>
      )}

      {ordersQuery.isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {KANBAN_COLUMNS.map((col) => (
            <div
              key={col.status}
              className={`flex h-[460px] flex-col gap-3 rounded-sm border border-[#24272F] border-t-4 bg-[#111216] p-3 md:h-[calc(100vh-210px)] ${col.color}`}
            >
              <div className="h-5 w-28 animate-pulse rounded-sm bg-[#1E2128]" />
              <div className="h-24 animate-pulse rounded-sm bg-[#181B21]" />
              <div className="h-24 animate-pulse rounded-sm bg-[#181B21]" />
            </div>
          ))}
        </div>
      ) : (
      <div className="grid gap-4 overflow-x-auto pb-2 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {KANBAN_COLUMNS.map((col) => {
          const colOrders = orders.filter((o) => o.status === col.status);
          return (
            <div
              key={col.status}
              className={`flex h-[460px] flex-col rounded-sm border border-[#24272F] border-t-4 bg-[#111216] p-3 md:h-[calc(100vh-210px)] md:min-h-[420px] md:max-h-[700px] ${col.color}`}
            >
              <div className="mb-3 flex shrink-0 items-center justify-between border-b border-[#24272F]/70 pb-2">
                <span className="font-display text-sm font-bold uppercase tracking-wider text-zinc-200">
                  {col.label}
                </span>
                <Badge variant="secondary">{colOrders.length}</Badge>
              </div>
              <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto pr-1 [scrollbar-color:#2E323D_transparent] [scrollbar-width:thin]">
                {colOrders.map((order) => (
                  <Card
                    key={order.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => setSelectedOrderId(order.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedOrderId(order.id);
                      }
                    }}
                    className="cursor-pointer transition hover:-translate-y-0.5 hover:border-[#F5B400]/70 hover:bg-[#191C22] focus:outline-none focus:ring-2 focus:ring-[#F5B400]"
                  >
                    <CardContent className="space-y-2 p-3">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-xs font-bold text-[#F5B400]">
                          {order.code}
                        </span>
                        <Badge variant="default">{order.vehiclePlate}</Badge>
                      </div>
                      <p className="line-clamp-2 text-xs text-zinc-300">
                        {order.problemDescription}
                      </p>
                      <div className="flex items-center justify-between border-t border-[#24272F] pt-2 text-[11px] text-zinc-400">
                        <span className="truncate">{order.technicianName ?? 'Sin técnico'}</span>
                        <span className="font-mono font-bold text-white">
                          S/ {order.quoteTotal.toFixed(2)}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
                {colOrders.length === 0 && (
                  <div className="rounded-sm border border-dashed border-[#24272F] py-8 text-center text-[11px] text-zinc-600">
                    Sin órdenes
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
      )}

      {/* Modal Nueva Orden con FormField + Select UI/UX */}
      <Modal
        open={showNewModal}
        onClose={() => setShowNewModal(false)}
        title="Nueva Orden de Trabajo"
        subtitle="Ingreso inicial del vehículo en RECEPCION"
        icon={<ClipboardList className="h-4 w-4" />}
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          <FormField label="Vehículo (Placa)" required>
            <Select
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
            </Select>
          </FormField>

          <FormField label="Técnico responsable" hint="Opcional">
            <Select
              value={selectedTechId}
              onChange={(e) => setSelectedTechId(e.target.value)}
            >
              <option value="">Sin asignar aún</option>
              {techsQuery.data?.data.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Problema reportado" required>
            <Textarea
              value={problemDescription}
              onChange={(e) => setProblemDescription(e.target.value)}
              placeholder="Describa la falla reportada por el cliente..."
              required
            />
          </FormField>

          <Button type="submit" size="lg" className="w-full" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Registrando...' : 'Crear Orden en RECEPCION'}
          </Button>
        </form>
      </Modal>

      {/* Modal Detalle de Orden con Stepper Visual */}
      <Modal
        open={Boolean(selectedOrderId && detail)}
        onClose={() => setSelectedOrderId(null)}
        title={detail ? `${detail.code} — ${detail.vehiclePlate}` : ''}
        subtitle={detail ? `Cliente: ${detail.customerName}` : undefined}
        icon={<ClipboardList className="h-4 w-4" />}
        maxWidthClass="max-w-2xl"
      >
        {detail && (
          <div className="space-y-4">
            {/* Stepper visual de progreso */}
            <div className="grid grid-cols-6 gap-1">
              {KANBAN_COLUMNS.map((col, idx) => (
                <div key={col.status} className="space-y-1">
                  <div
                    className={`h-1.5 rounded-full transition ${
                      idx <= currentStepIdx ? 'bg-[#F5B400]' : 'bg-[#24272F]'
                    }`}
                  />
                  <p
                    className={`truncate text-center text-[9px] font-bold uppercase tracking-wider ${
                      idx === currentStepIdx ? 'text-[#F5B400]' : 'text-zinc-500'
                    }`}
                  >
                    {col.label}
                  </p>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Badge>{detail.status}</Badge>
              <Badge variant={detail.quoteApproved ? 'success' : 'warning'}>
                {detail.quoteApproved ? 'Cotización Aprobada' : 'Pendiente Aprobación'}
              </Badge>
              <span className="ml-auto font-mono text-base font-bold text-[#F5B400]">
                Total: S/ {detail.quoteTotal.toFixed(2)}
              </span>
            </div>

            <div className="rounded-sm border border-[#24272F] bg-[#0B0D11] p-3.5 text-sm text-zinc-200">
              <p className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Problema reportado
              </p>
              <p className="mt-1">{detail.problemDescription}</p>
              {detail.diagnosisNotes && (
                <>
                  <p className="mt-3 text-[11px] font-bold uppercase tracking-wider text-[#F5B400]">
                    Diagnóstico técnico
                  </p>
                  <p className="mt-1">{detail.diagnosisNotes}</p>
                </>
              )}
            </div>

            {canCreate && detail.status === 'RECEPCION' && (
              <div className="space-y-2.5 rounded-sm border border-[#24272F] bg-[#0B0D11] p-3.5">
                <FormField label="Asignar Técnico Responsable">
                  <div className="flex flex-wrap gap-2">
                    <div className="flex-1">
                      <Select
                        value={selectedTechId || detail.technicianId || ''}
                        onChange={(e) => setSelectedTechId(e.target.value)}
                      >
                        <option value="">Seleccionar técnico...</option>
                        {techsQuery.data?.data.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.fullName}
                          </option>
                        ))}
                      </Select>
                    </div>
                    <Button
                      variant="secondary"
                      disabled={assignMutation.isPending || !selectedTechId}
                      onClick={() =>
                        selectedTechId &&
                        assignMutation.mutate({ id: detail.id, techId: selectedTechId })
                      }
                    >
                      <UserCheck className="h-4 w-4" />{' '}
                      {assignMutation.isPending ? 'Asignando...' : 'Asignar'}
                    </Button>
                    <Button
                      disabled={statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({ id: detail.id, status: 'DIAGNOSTICO' })
                      }
                    >
                      {statusMutation.isPending ? 'Actualizando...' : 'Pasar a Diagnóstico'}
                    </Button>
                  </div>
                </FormField>
              </div>
            )}

            {detail.status === 'DIAGNOSTICO' && user?.role !== 'CLIENTE' && (
              <div className="space-y-3 rounded-sm border border-sky-500/30 bg-sky-500/5 p-3.5">
                <FormField label="Diagnóstico técnico y trabajos requeridos" required>
                  <Textarea
                    value={diagnosisNotes}
                    onChange={(e) => setDiagnosisNotes(e.target.value)}
                    placeholder="Detalle del diagnóstico y trabajos requeridos..."
                  />
                </FormField>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="flex-1">
                    <FormField label="Monto cotizado (S/)" required>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={quoteTotal}
                        onChange={(e) => setQuoteTotal(e.target.value)}
                        placeholder="Monto cotizado (S/)"
                      />
                    </FormField>
                  </div>
                  <Button
                    disabled={diagnosisMutation.isPending}
                    onClick={() =>
                      diagnosisMutation.mutate({
                        id: detail.id,
                        notes: diagnosisNotes,
                        total: Number(quoteTotal),
                      })
                    }
                  >
                    {diagnosisMutation.isPending ? 'Enviando...' : 'Enviar Cotización'}
                  </Button>
                </div>
              </div>
            )}

            {detail.status === 'PENDIENTE_APROBACION' &&
              (user?.role === 'ADMIN' ||
                user?.role === 'RECEPCION' ||
                user?.role === 'CLIENTE') && (
                <div className="space-y-3 rounded-sm border border-[#F5B400]/40 bg-[#F5B400]/5 p-3.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-[#F5B400]">
                    Aprobación de Cotización (descuento atómico opcional de repuesto)
                  </p>
                  {user.role !== 'CLIENTE' && (
                    <div className="flex flex-wrap items-end gap-2">
                      <div className="flex-1">
                        <FormField label="Repuesto a descontar" hint="Opcional">
                          <Select
                            value={selectedPartId}
                            onChange={(e) => setSelectedPartId(e.target.value)}
                          >
                            <option value="">Sin repuestos (solo mano de obra)</option>
                            {partsQuery.data?.data.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.sku} — {p.name} (Stock: {p.stockCurrent})
                              </option>
                            ))}
                          </Select>
                        </FormField>
                      </div>
                      {selectedPartId && (
                        <div className="w-24">
                          <FormField label="Cant.">
                            <Input
                              type="number"
                              min="1"
                              value={partQty}
                              onChange={(e) => setPartQty(e.target.value)}
                            />
                          </FormField>
                        </div>
                      )}
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button
                      disabled={approveMutation.isPending || statusMutation.isPending}
                      onClick={() =>
                        approveMutation.mutate({
                          id: detail.id,
                          parts: selectedPartId
                            ? [{ partId: selectedPartId, quantity: Number(partQty) || 1 }]
                            : [],
                        })
                      }
                    >
                      <CheckCircle2 className="h-4 w-4" />{' '}
                      {approveMutation.isPending
                        ? 'Aprobando...'
                        : 'Aprobar e Iniciar Reparación'}
                    </Button>
                    <Button
                      variant="destructive"
                      disabled={approveMutation.isPending || statusMutation.isPending}
                      onClick={() =>
                        statusMutation.mutate({
                          id: detail.id,
                          status: 'CANCELADA_SIN_REPARACION',
                          notes: 'Cotización rechazada',
                        })
                      }
                    >
                      {statusMutation.isPending ? 'Procesando...' : 'Rechazar'}
                    </Button>
                  </div>
                </div>
              )}

            {detail.status === 'EN_REPARACION' &&
              (user?.role === 'ADMIN' || user?.role === 'TECNICO') && (
                <Button
                  className="w-full"
                  disabled={statusMutation.isPending}
                  onClick={() =>
                    statusMutation.mutate({ id: detail.id, status: 'LISTO_PARA_ENTREGA' })
                  }
                >
                  {statusMutation.isPending
                    ? 'Actualizando...'
                    : 'Marcar LISTO PARA ENTREGA (Notificar Cliente)'}
                </Button>
              )}

            {detail.status === 'LISTO_PARA_ENTREGA' && canCreate && (
              <Button
                className="w-full"
                disabled={statusMutation.isPending}
                onClick={() => statusMutation.mutate({ id: detail.id, status: 'ENTREGADO' })}
              >
                {statusMutation.isPending
                  ? 'Confirmando...'
                  : 'Confirmar ENTREGA y Cerrar Orden'}
              </Button>
            )}

            {user?.role !== 'CLIENTE' && (
              <div className="flex items-center justify-between rounded-sm border border-[#24272F] bg-[#0B0D11] p-3">
                <div className="text-xs text-zinc-400">
                  <span className="font-bold text-zinc-200">Fotos adjuntas (R2):</span>{' '}
                  {detail.photos.length}
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-sm border border-[#2D313B] bg-[#1A1D24] px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-zinc-200 transition hover:border-[#F5B400] hover:text-[#F5B400]">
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

            <div className="border-t border-[#24272F] pt-3">
              <p className="mb-2 text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Historial Auditable de Estados
              </p>
              <div className="space-y-1.5">
                {detail.history.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between rounded-sm border border-[#1E2128] bg-[#0B0D11] px-3 py-2 text-xs text-zinc-300"
                  >
                    <span>
                      <strong className="text-zinc-400">{h.previousStatus ?? 'INICIO'}</strong> →{' '}
                      <strong className="text-[#F5B400]">{h.newStatus}</strong>
                      {h.notes ? ` — ${h.notes}` : ''}
                    </span>
                    <span className="text-zinc-500">
                      {new Date(h.changedAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
