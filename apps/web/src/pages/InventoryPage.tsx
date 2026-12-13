import type { Part } from '@sgit/contracts';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, ArrowDownCircle, ArrowUpCircle, Package, Plus, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { FormField, Input } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useAuth } from '@/context/auth-context';
import { apiClient, ApiProblemError } from '@/lib/api-client';

export function InventoryPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [movPart, setMovPart] = useState<Part | null>(null);
  const [movType, setMovType] = useState<'IN' | 'OUT'>('IN');
  const [movQty, setMovQty] = useState('1');
  const [movReason, setMovReason] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const [sku, setSku] = useState('');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [stockCurrent, setStockCurrent] = useState('10');
  const [stockMin, setStockMin] = useState('5');
  const [unitPrice, setUnitPrice] = useState('50');
  const [supplier, setSupplier] = useState('');

  const partsQuery = useQuery({
    queryKey: ['parts', search, lowStockOnly],
    queryFn: () => apiClient.listParts(search || undefined, lowStockOnly),
  });

  const createMutation = useMutation({
    mutationFn: apiClient.createPart,
    onSuccess: () => {
      setShowCreate(false);
      setSku('');
      setName('');
      setBrand('');
      setSupplier('');
      setFeedback('Repuesto creado en inventario');
      void queryClient.invalidateQueries({ queryKey: ['parts'] });
    },
    onError: (err) =>
      setFeedback(err instanceof ApiProblemError ? err.message : 'Error al crear repuesto'),
  });

  const movMutation = useMutation({
    mutationFn: ({
      partId,
      type,
      quantity,
      reason,
    }: {
      partId: string;
      type: 'IN' | 'OUT';
      quantity: number;
      reason: string;
    }) => apiClient.registerMovement(partId, { type, quantity, reason }),
    onSuccess: () => {
      setMovPart(null);
      setMovReason('');
      setFeedback('Movimiento atómico aplicado');
      void queryClient.invalidateQueries({ queryKey: ['parts'] });
    },
    onError: (err) =>
      setFeedback(
        err instanceof ApiProblemError
          ? `${err.problem.status} — ${err.message}`
          : 'Error al registrar movimiento',
      ),
  });

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      sku,
      name,
      brand,
      stockCurrent: Number(stockCurrent),
      stockMin: Number(stockMin),
      unitPrice: Number(unitPrice),
      supplier,
    });
  };

  const handleMovement = (e: FormEvent) => {
    e.preventDefault();
    if (!movPart) return;
    movMutation.mutate({
      partId: movPart.id,
      type: movType,
      quantity: Number(movQty),
      reason: movReason,
    });
  };

  const parts = partsQuery.data?.data ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#24272F] pb-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wider text-white">
            Inventario de Repuestos
          </h2>
          <p className="text-xs text-zinc-400">
            Control atómico de stock (cero race conditions) y alertas mínimas
          </p>
        </div>
        {user?.role === 'ADMIN' && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" /> Nuevo Repuesto
          </Button>
        )}
      </div>

      {feedback && (
        <div className="flex items-center justify-between rounded-sm border border-[#F5B400]/40 bg-[#F5B400]/10 px-4 py-2.5 text-xs font-medium text-[#F5B400]">
          <span>{feedback}</span>
          <button onClick={() => setFeedback(null)}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Input
          className="max-w-xs"
          placeholder="Buscar por SKU, nombre o marca..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button
          variant={lowStockOnly ? 'destructive' : 'secondary'}
          size="sm"
          onClick={() => setLowStockOnly((v) => !v)}
        >
          <AlertTriangle className="h-4 w-4" /> Solo Stock Mínimo
        </Button>
      </div>

      <Card>
        <CardContent className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#24272F] bg-[#0E1014] text-[11px] font-bold uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">SKU</th>
                <th className="px-4 py-3">Repuesto</th>
                <th className="px-4 py-3">Nivel de Stock</th>
                <th className="px-4 py-3">Precio Unit.</th>
                <th className="px-4 py-3">Proveedor</th>
                <th className="px-4 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2128]">
              {parts.map((part) => {
                const isLow = part.stockCurrent <= part.stockMin;
                const pct = Math.min(100, Math.round((part.stockCurrent / Math.max(1, part.stockMin * 2)) * 100));
                return (
                  <tr key={part.id} className="hover:bg-[#191C22]">
                    <td className="px-4 py-3 font-mono text-xs font-bold text-[#F5B400]">
                      {part.sku}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-semibold text-white">{part.name}</p>
                      <p className="text-xs text-zinc-400">{part.brand}</p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="space-y-1">
                        <Badge variant={isLow ? 'destructive' : 'success'}>
                          {part.stockCurrent} / mín {part.stockMin}
                        </Badge>
                        <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[#24272F]">
                          <div
                            className={`h-full rounded-full ${isLow ? 'bg-red-500' : 'bg-emerald-500'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-zinc-100">
                      S/ {part.unitPrice.toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-zinc-400">{part.supplier}</td>
                    <td className="px-4 py-3 text-right">
                      {(user?.role === 'ADMIN' || user?.role === 'RECEPCION') && (
                        <div className="inline-flex gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              setMovPart(part);
                              setMovType('IN');
                            }}
                          >
                            <ArrowUpCircle className="h-3.5 w-3.5 text-emerald-400" /> Ingreso
                          </Button>
                          {user.role === 'ADMIN' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setMovPart(part);
                                setMovType('OUT');
                              }}
                            >
                              <ArrowDownCircle className="h-3.5 w-3.5 text-red-400" /> Salida
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
              {parts.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-zinc-500">
                    <Package className="mx-auto mb-2 h-6 w-6" />
                    No se encontraron repuestos
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Nuevo Repuesto"
        subtitle="Alta en el catálogo maestro de inventario"
        icon={<Package className="h-4 w-4" />}
      >
        <form onSubmit={handleCreate} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <FormField label="SKU" required>
              <Input placeholder="Ej: FLT-009" value={sku} onChange={(e) => setSku(e.target.value)} required />
            </FormField>
            <FormField label="Marca" required>
              <Input placeholder="Ej: Bosch" value={brand} onChange={(e) => setBrand(e.target.value)} required />
            </FormField>
          </div>
          <FormField label="Nombre del repuesto" required>
            <Input placeholder="Ej: Filtro de aceite sintético" value={name} onChange={(e) => setName(e.target.value)} required />
          </FormField>
          <div className="grid grid-cols-3 gap-2.5">
            <FormField label="Stock inicial" required>
              <Input type="number" min="0" value={stockCurrent} onChange={(e) => setStockCurrent(e.target.value)} required />
            </FormField>
            <FormField label="Stock mín." required>
              <Input type="number" min="0" value={stockMin} onChange={(e) => setStockMin(e.target.value)} required />
            </FormField>
            <FormField label="Precio (S/)" required>
              <Input type="number" min="0" step="0.01" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} required />
            </FormField>
          </div>
          <FormField label="Proveedor" required>
            <Input placeholder="Ej: Autopartes Perú SAC" value={supplier} onChange={(e) => setSupplier(e.target.value)} required />
          </FormField>
          <Button type="submit" size="lg" className="w-full" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Guardando...' : 'Guardar Repuesto'}
          </Button>
        </form>
      </Modal>

      <Modal
        open={Boolean(movPart)}
        onClose={() => setMovPart(null)}
        title={movPart ? `Movimiento ${movType} — ${movPart.sku}` : ''}
        subtitle={movPart ? `${movPart.name} (Stock actual: ${movPart.stockCurrent})` : undefined}
        maxWidthClass="max-w-sm"
      >
        <form onSubmit={handleMovement} className="space-y-3.5">
          <FormField label="Cantidad" required>
            <Input
              type="number"
              min="1"
              value={movQty}
              onChange={(e) => setMovQty(e.target.value)}
              required
            />
          </FormField>
          <FormField label="Motivo del movimiento" required>
            <Input
              placeholder="Ej: Reposición de proveedor / Ajuste"
              value={movReason}
              onChange={(e) => setMovReason(e.target.value)}
              required
            />
          </FormField>
          <Button type="submit" size="lg" className="w-full" disabled={movMutation.isPending}>
            Confirmar {movType}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
