import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ExternalLink, LocateFixed, MapPin, Navigation, Plus, Truck, X } from 'lucide-react';
import { type FormEvent, useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { HoneypotField } from '@/components/security/HoneypotField';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FormField, Input, Select } from '@/components/ui/input';
import { Modal } from '@/components/ui/modal';
import { useAuth } from '@/context/auth-context';
import { apiClient, ApiProblemError } from '@/lib/api-client';

const ROADSIDE_STEPS = ['SOLICITADO', 'ASIGNADO', 'EN_CAMINO', 'TRASLADADO_A_TALLER'] as const;

export function RoadsidePage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [lat, setLat] = useState('-12.046374');
  const [lng, setLng] = useState('-77.042793');
  const [addressRef, setAddressRef] = useState('');
  const [roadsideWebsite, setRoadsideWebsite] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const roadsideQuery = useQuery({
    queryKey: ['roadside'],
    queryFn: apiClient.listRoadside,
    refetchInterval: 10_000,
  });

  const customersQuery = useQuery({
    queryKey: ['customers'],
    queryFn: () => apiClient.listCustomers(),
    enabled: showCreate,
  });

  const vehiclesQuery = useQuery({
    queryKey: ['vehicles'],
    queryFn: () => apiClient.listVehicles(),
    enabled: showCreate,
  });

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const map = L.map(mapContainerRef.current).setView([-12.046374, -77.042793], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      className: 'dark-map-tiles',
    }).addTo(map);
    const layer = L.layerGroup().addTo(map);
    mapRef.current = map;
    markersRef.current = layer;

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
    };
  }, []);

  useEffect(() => {
    const layer = markersRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;
    layer.clearLayers();
    const list = roadsideQuery.data?.data ?? [];
    for (const req of list) {
      L.circleMarker([req.lat, req.lng], {
        radius: 9,
        color: req.status === 'TRASLADADO_A_TALLER' ? '#10b981' : '#F5B400',
        fillOpacity: 0.85,
      })
        .bindPopup(`<strong>${req.status}</strong><br/>${req.addressRef}`)
        .addTo(layer);
    }
    if (list[0]) {
      map.setView([list[0].lat, list[0].lng], 13);
    }
  }, [roadsideQuery.data]);

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['roadside'] });
    void queryClient.invalidateQueries({ queryKey: ['orders'] });
  };

  const createMutation = useMutation({
    mutationFn: apiClient.createRoadside,
    onSuccess: () => {
      setShowCreate(false);
      setAddressRef('');
      setRoadsideWebsite('');
      setFeedback('Emergencia vial registrada en estado SOLICITADO');
      refresh();
    },
    onError: (err) =>
      setFeedback(err instanceof ApiProblemError ? err.message : 'Error al registrar emergencia'),
  });

  const assignMutation = useMutation({
    mutationFn: (id: string) => apiClient.assignRoadside(id),
    onSuccess: () => {
      setFeedback('Técnico más disponible asignado automáticamente');
      refresh();
    },
    onError: (err) =>
      setFeedback(err instanceof ApiProblemError ? err.message : 'Error al asignar técnico'),
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'EN_CAMINO' | 'TRASLADADO_A_TALLER' }) =>
      apiClient.updateRoadsideStatus(id, { status }),
    onSuccess: (res) => {
      if (res.workOrder) {
        setFeedback(
          `Vehículo trasladado al taller — Orden ${res.workOrder.code} creada automáticamente en RECEPCION`,
        );
      } else {
        setFeedback('Estado actualizado a EN_CAMINO');
      }
      refresh();
    },
    onError: (err) =>
      setFeedback(err instanceof ApiProblemError ? err.message : 'Error al actualizar estado'),
  });

  const useMyLocation = () => {
    if (!navigator.geolocation) {
      setFeedback('Geolocalización no soportada en este dispositivo');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
      },
      () => setFeedback('No se pudo obtener la ubicación GPS'),
    );
  };

  const handleCreate = (e: FormEvent) => {
    e.preventDefault();
    createMutation.mutate({
      customerId,
      vehicleId,
      lat: Number(lat),
      lng: Number(lng),
      addressRef,
      ...(roadsideWebsite ? { website: roadsideWebsite } : {}),
    });
  };

  const requests = roadsideQuery.data?.data ?? [];
  const canCreate = user?.role !== 'TECNICO';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#24272F] pb-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold uppercase tracking-wider text-white">
            Auxilio Mecánico Vial 24/7
          </h2>
          <p className="text-xs text-zinc-400">
            Geolocalización, asignación por carga y conversión automática a Orden de Trabajo
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="h-4 w-4" /> Nueva Emergencia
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

      <div className="grid gap-4 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <MapPin className="h-4 w-4 text-[#F5B400]" /> Mapa de Emergencias Activas
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div
              ref={mapContainerRef}
              className="h-[380px] w-full rounded-sm border border-[#24272F]"
            />
          </CardContent>
        </Card>

        <div className="space-y-3 lg:col-span-2">
          {requests.map((req) => {
            const stepIdx = ROADSIDE_STEPS.indexOf(req.status);
            return (
              <Card key={req.id}>
                <CardContent className="space-y-2.5 p-4">
                  <div className="flex items-center justify-between">
                    <Badge
                      variant={
                        req.status === 'TRASLADADO_A_TALLER'
                          ? 'success'
                          : req.status === 'SOLICITADO'
                            ? 'destructive'
                            : 'warning'
                      }
                    >
                      {req.status}
                    </Badge>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${req.lat},${req.lng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#F5B400] hover:underline"
                    >
                      Google Maps <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>

                  {/* Stepper de progreso del auxilio */}
                  <div className="grid grid-cols-4 gap-1">
                    {ROADSIDE_STEPS.map((st, i) => (
                      <div
                        key={st}
                        className={`h-1 rounded-full ${
                          i <= stepIdx ? 'bg-[#F5B400]' : 'bg-[#24272F]'
                        }`}
                      />
                    ))}
                  </div>

                  <p className="text-sm font-semibold text-white">{req.addressRef}</p>
                  <p className="font-mono text-xs text-zinc-400">
                    GPS: {req.lat.toFixed(5)}, {req.lng.toFixed(5)}
                  </p>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {req.status === 'SOLICITADO' &&
                      (user?.role === 'ADMIN' || user?.role === 'RECEPCION') && (
                        <Button size="sm" onClick={() => assignMutation.mutate(req.id)}>
                          Asignar Técnico Auto
                        </Button>
                      )}
                    {req.status === 'ASIGNADO' &&
                      (user?.role === 'ADMIN' || user?.role === 'TECNICO') && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() =>
                            statusMutation.mutate({ id: req.id, status: 'EN_CAMINO' })
                          }
                        >
                          <Navigation className="h-3.5 w-3.5" /> Marcar En Camino
                        </Button>
                      )}
                    {req.status === 'EN_CAMINO' && user?.role !== 'CLIENTE' && (
                      <Button
                        size="sm"
                        onClick={() =>
                          statusMutation.mutate({ id: req.id, status: 'TRASLADADO_A_TALLER' })
                        }
                      >
                        <Truck className="h-3.5 w-3.5" /> Trasladado (Crear Orden)
                      </Button>
                    )}
                    {req.workOrderId && <Badge variant="purple">Orden vinculada generada</Badge>}
                  </div>
                </CardContent>
              </Card>
            );
          })}
          {requests.length === 0 && (
            <Card>
              <CardContent className="py-8 text-center text-sm text-zinc-500">
                No hay solicitudes de auxilio registradas
              </CardContent>
            </Card>
          )}
        </div>
      </div>

      <Modal
        open={showCreate}
        onClose={() => setShowCreate(false)}
        title="Registrar Auxilio Vial"
        subtitle="Despacho de emergencia 24/7 con coordenadas GPS"
        icon={<Truck className="h-4 w-4" />}
      >
        <form onSubmit={handleCreate} className="relative space-y-3.5">
          <HoneypotField
            id="roadside-website"
            value={roadsideWebsite}
            onChange={setRoadsideWebsite}
          />
          <FormField label="Cliente" required>
            <Select
              value={customerId}
              onChange={(e) => setCustomerId(e.target.value)}
              required
            >
              <option value="">Seleccionar cliente...</option>
              {customersQuery.data?.data.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} ({c.documentNumber})
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Vehículo" required>
            <Select
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              required
            >
              <option value="">Seleccionar vehículo...</option>
              {vehiclesQuery.data?.data.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.plate} — {v.brand} {v.model}
                </option>
              ))}
            </Select>
          </FormField>

          <div className="grid grid-cols-2 gap-3">
            <FormField label="Latitud" required>
              <Input
                type="number"
                step="any"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                required
              />
            </FormField>
            <FormField label="Longitud" required>
              <Input
                type="number"
                step="any"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                required
              />
            </FormField>
          </div>

          <Button type="button" variant="outline" size="sm" onClick={useMyLocation}>
            <LocateFixed className="h-4 w-4" /> Usar mi ubicación GPS
          </Button>

          <FormField label="Referencia de dirección" required>
            <Input
              placeholder="Ej: Av. Javier Prado cdra 24"
              value={addressRef}
              onChange={(e) => setAddressRef(e.target.value)}
              required
            />
          </FormField>

          <Button type="submit" size="lg" className="w-full" disabled={createMutation.isPending}>
            {createMutation.isPending ? 'Registrando...' : 'Enviar Solicitud de Auxilio'}
          </Button>
        </form>
      </Modal>
    </div>
  );
}
