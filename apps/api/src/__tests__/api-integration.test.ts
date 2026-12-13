import type {
  CreateCustomerRequest,
  CreatePartRequest,
  CreateRoadsideRequest,
  CreateVehicleRequest,
  Customer,
  InventoryMovement,
  ListOrdersQuery,
  ListPartsQuery,
  MovementType,
  OperationalKpis,
  OrderPartAllocation,
  PaginatedWorkOrders,
  Part,
  RoadsideRequest,
  RoadsideStatus,
  UpdatePartRequest,
  User,
  UserRole,
  Vehicle,
  WorkOrderDetail,
  WorkOrderStatus,
  WorkOrderTracking,
} from '@sgit/contracts';
import { describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import type {
  InventoryRepositoryPort,
  ReservedPartResult,
} from '../modules/inventory/application/ports.js';
import type {
  OrderEmailContext,
  OrderRepositoryPort,
} from '../modules/orders/application/ports.js';
import type { RoadsideRepositoryPort } from '../modules/roadside/application/ports.js';
import type {
  AvailableTechnician,
  KpiRepositoryPort,
  StaffRepositoryPort,
  StoredUser,
  TechnicianAvailabilityPort,
} from '../modules/staff/application/ports.js';
import { hashPassword } from '../modules/staff/domain/password-hasher.js';
import { NoopCache } from '../shared/cache/redis-cache.js';
import { Errors } from '../shared/errors/problem-details.js';
import { InMemoryNotificationQueue } from '../shared/queue/notification-queue.js';
import { CloudflareR2Presigner } from '../shared/storage/r2-presigner.js';

const JWT_SECRET = 'integration-test-secret-minimum-32-bytes';

async function buildTestHarness() {
  const pwdHash = await hashPassword('Taller2026!');
  const usersList: StoredUser[] = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'admin@autoservicio.pe',
      passwordHash: pwdHash,
      fullName: 'Admin',
      role: 'ADMIN',
      isActive: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: '22222222-2222-4222-8222-222222222222',
      email: 'tecnico@autoservicio.pe',
      passwordHash: pwdHash,
      fullName: 'Técnico 1',
      role: 'TECNICO',
      isActive: true,
      createdAt: new Date().toISOString(),
    },
    {
      id: '33333333-3333-4333-8333-333333333333',
      email: 'cliente@demo.pe',
      passwordHash: pwdHash,
      fullName: 'Cliente Demo',
      role: 'CLIENTE',
      isActive: true,
      createdAt: new Date().toISOString(),
    },
  ];

  const customersList: Customer[] = [
    {
      id: '44444444-4444-4444-8444-444444444444',
      userId: '33333333-3333-4333-8333-333333333333',
      fullName: 'Cliente Demo',
      phone: '999888777',
      email: 'cliente@demo.pe',
      documentNumber: '12345678',
    },
  ];

  const vehiclesList: Vehicle[] = [
    {
      id: '55555555-5555-4555-8555-555555555555',
      customerId: '44444444-4444-4444-8444-444444444444',
      plate: 'ABC-123',
      brand: 'Toyota',
      model: 'Corolla',
      year: 2022,
    },
  ];

  const partsMap = new Map<string, Part>([
    [
      '66666666-6666-4666-8666-666666666666',
      {
        id: '66666666-6666-4666-8666-666666666666',
        sku: 'FLT-001',
        name: 'Filtro Aceite',
        brand: 'Bosch',
        stockCurrent: 5,
        stockMin: 2,
        unitPrice: 50,
        supplier: 'Proveedor SA',
        updatedAt: new Date().toISOString(),
      },
    ],
  ]);

  const movementsList: InventoryMovement[] = [];
  const ordersMap = new Map<string, WorkOrderDetail>();
  const roadsideMap = new Map<string, RoadsideRequest>();

  const staffRepo: StaffRepositoryPort & TechnicianAvailabilityPort = {
    async findByEmail(email) {
      return usersList.find((u) => u.email === email.toLowerCase()) ?? null;
    },
    async findById(id) {
      const u = usersList.find((x) => x.id === id);
      if (!u) return null;
      const { passwordHash: _p, ...pub } = u;
      return pub;
    },
    async listUsers(filter) {
      return usersList
        .filter((u) => (!filter.role || u.role === filter.role) && (filter.isActive === undefined || u.isActive === filter.isActive))
        .map(({ passwordHash: _p, ...pub }) => pub);
    },
    async createUser(input) {
      const created: StoredUser = {
        id: crypto.randomUUID(),
        email: input.email,
        passwordHash: input.passwordHash,
        fullName: input.fullName,
        role: input.role,
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      usersList.push(created);
      const { passwordHash: _p, ...pub } = created;
      return pub;
    },
    async registerClientUser(input) {
      const created: StoredUser = {
        id: crypto.randomUUID(),
        email: input.email.toLowerCase(),
        passwordHash: input.passwordHash,
        fullName: input.fullName,
        role: 'CLIENTE',
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      usersList.push(created);
      customersList.push({
        id: crypto.randomUUID(),
        userId: created.id,
        fullName: input.fullName,
        phone: input.phone,
        email: created.email,
        documentNumber: input.documentNumber,
      });
      const { passwordHash: _p, ...pub } = created;
      return pub;
    },
    async updateUser(id, patch) {
      const u = usersList.find((x) => x.id === id);
      if (!u) return null;
      Object.assign(u, patch);
      const { passwordHash: _p, ...pub } = u;
      return pub;
    },
    async isActiveTechnician(id) {
      return usersList.some((u) => u.id === id && u.role === 'TECNICO' && u.isActive);
    },
    async getActiveTechniciansWithLoad(): Promise<AvailableTechnician[]> {
      return usersList
        .filter((u) => u.role === 'TECNICO' && u.isActive)
        .map((u) => ({
          id: u.id,
          fullName: u.fullName,
          activeRoadsideCount: 0,
          activeOrderCount: 0,
        }));
    },
  };

  const kpiRepo: KpiRepositoryPort = {
    async getOperationalKpis(from, to): Promise<OperationalKpis> {
      return {
        period: { from, to },
        ordersByStatus: {
          RECEPCION: 0,
          DIAGNOSTICO: 0,
          PENDIENTE_APROBACION: 0,
          EN_REPARACION: 0,
          LISTO_PARA_ENTREGA: 0,
          ENTREGADO: 0,
          CANCELADA_SIN_REPARACION: 0,
        },
        summary: {
          totalOrders: ordersMap.size,
          deliveredOrders: 0,
          cancelledOrders: 0,
          avgRepairHours: 0,
          approvedRevenue: 0,
        },
        lowStockCount: 0,
        topConsumedParts: [],
        technicianProductivity: [],
      };
    },
  };

  const inventoryRepo: InventoryRepositoryPort = {
    async listParts(_query: ListPartsQuery) {
      return Array.from(partsMap.values());
    },
    async findPartById(id) {
      return partsMap.get(id) ?? null;
    },
    async findPartBySku(sku) {
      return Array.from(partsMap.values()).find((p) => p.sku === sku.toUpperCase()) ?? null;
    },
    async createPart(input: CreatePartRequest) {
      const part: Part = {
        id: crypto.randomUUID(),
        ...input,
        updatedAt: new Date().toISOString(),
      };
      partsMap.set(part.id, part);
      return part;
    },
    async updatePart(id: string, patch: UpdatePartRequest) {
      const p = partsMap.get(id);
      if (!p) return null;
      const updated = { ...p, ...patch, updatedAt: new Date().toISOString() };
      partsMap.set(id, updated);
      return updated;
    },
    async deletePart(id) {
      return partsMap.delete(id) ? 'deleted' : 'not_found';
    },
    async listMovements(partId) {
      return movementsList.filter((m) => m.partId === partId);
    },
    async applyMovementAtomic(params: {
      partId: string;
      type: MovementType;
      quantity: number;
      reason: string;
      createdBy: string;
      orderId?: string | null;
    }) {
      const part = partsMap.get(params.partId);
      if (!part) throw Errors.notFound('Repuesto');
      if (params.type === 'OUT' && part.stockCurrent < params.quantity) {
        throw Errors.insufficientStock(part.sku, params.quantity);
      }
      part.stockCurrent += params.type === 'IN' ? params.quantity : -params.quantity;
      part.updatedAt = new Date().toISOString();
      const movement: InventoryMovement = {
        id: crypto.randomUUID(),
        partId: part.id,
        orderId: params.orderId ?? null,
        type: params.type,
        quantity: params.quantity,
        reason: params.reason,
        createdBy: params.createdBy,
        createdAt: new Date().toISOString(),
      };
      movementsList.push(movement);
      return { part: { ...part }, movement };
    },
    async reservePartsBatchAtomic(params: {
      orderId: string;
      items: readonly OrderPartAllocation[];
      actorId: string;
    }): Promise<ReservedPartResult[]> {
      // Validación atómica de todo el lote antes de mutar (simula transacción SQL)
      for (const item of params.items) {
        const part = partsMap.get(item.partId);
        if (!part) throw Errors.notFound('Repuesto');
        if (part.stockCurrent < item.quantity) {
          throw Errors.insufficientStock(part.sku, item.quantity);
        }
      }
      const results: ReservedPartResult[] = [];
      for (const item of params.items) {
        const part = partsMap.get(item.partId)!;
        part.stockCurrent -= item.quantity;
        movementsList.push({
          id: crypto.randomUUID(),
          partId: part.id,
          orderId: params.orderId,
          type: 'OUT',
          quantity: item.quantity,
          reason: `Orden ${params.orderId}`,
          createdBy: params.actorId,
          createdAt: new Date().toISOString(),
        });
        results.push({
          partId: part.id,
          sku: part.sku,
          name: part.name,
          quantity: item.quantity,
          unitPriceSnapshot: part.unitPrice,
          stockCurrent: part.stockCurrent,
          stockMin: part.stockMin,
        });
      }
      return results;
    },
  };

  const ordersRepo: OrderRepositoryPort = {
    async listCustomers() {
      return customersList;
    },
    async findCustomerByDocument(doc) {
      return customersList.find((c) => c.documentNumber === doc) ?? null;
    },
    async findCustomerById(id) {
      return customersList.find((c) => c.id === id) ?? null;
    },
    async findCustomerByUserId(userId) {
      return customersList.find((c) => c.userId === userId) ?? null;
    },
    async createCustomer(input: CreateCustomerRequest) {
      const c: Customer = { id: crypto.randomUUID(), userId: input.userId ?? null, ...input };
      customersList.push(c);
      return c;
    },
    async listVehicles() {
      return vehiclesList;
    },
    async findVehicleById(id) {
      return vehiclesList.find((v) => v.id === id) ?? null;
    },
    async findVehicleByPlate(plate) {
      return vehiclesList.find((v) => v.plate === plate.toUpperCase()) ?? null;
    },
    async createVehicle(input: CreateVehicleRequest) {
      const v: Vehicle = { id: crypto.randomUUID(), ...input };
      vehiclesList.push(v);
      return v;
    },
    async listOrders(query: ListOrdersQuery): Promise<PaginatedWorkOrders> {
      const all = Array.from(ordersMap.values());
      return {
        data: all,
        meta: { page: query.page, pageSize: query.pageSize, total: all.length },
      };
    },
    async findOrderDetailById(id) {
      return ordersMap.get(id) ?? null;
    },
    async findOrderEmailContext(id): Promise<OrderEmailContext | null> {
      const o = ordersMap.get(id);
      if (!o) return null;
      const v = vehiclesList.find((x) => x.id === o.vehicleId)!;
      const c = customersList.find((x) => x.id === v.customerId)!;
      return {
        orderId: o.id,
        orderCode: o.code,
        customerEmail: c.email,
        customerName: c.fullName,
        vehiclePlate: v.plate,
        quoteTotal: o.quoteTotal,
        diagnosisNotes: o.diagnosisNotes,
        customerUserId: c.userId,
      };
    },
    async findOrderTrackingByCode(code): Promise<WorkOrderTracking | null> {
      const o = Array.from(ordersMap.values()).find((x) => x.code === code);
      if (!o) return null;
      return {
        code: o.code,
        plate: o.vehiclePlate,
        status: o.status,
        quoteTotal: o.quoteTotal,
        quoteApproved: o.quoteApproved,
        updatedAt: o.updatedAt,
        history: o.history.map((h) => ({ newStatus: h.newStatus, changedAt: h.changedAt })),
      };
    },
    async createOrder(input) {
      const v = vehiclesList.find((x) => x.id === input.vehicleId)!;
      const c = customersList.find((x) => x.id === v.customerId)!;
      const now = new Date().toISOString();
      const order: WorkOrderDetail = {
        id: crypto.randomUUID(),
        code: input.code,
        vehicleId: input.vehicleId,
        vehiclePlate: v.plate,
        customerName: c.fullName,
        technicianId: input.technicianId,
        technicianName: input.technicianId ? 'Técnico 1' : null,
        status: 'RECEPCION',
        problemDescription: input.problemDescription,
        diagnosisNotes: null,
        quoteTotal: 0,
        quoteApproved: false,
        photos: [],
        parts: [],
        history: [
          {
            id: crypto.randomUUID(),
            previousStatus: null,
            newStatus: 'RECEPCION',
            changedBy: input.actorId,
            notes: input.initialNotes ?? null,
            changedAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
        closedAt: null,
      };
      ordersMap.set(order.id, order);
      return order;
    },
    async assignTechnician(orderId, technicianId) {
      const o = ordersMap.get(orderId);
      if (!o) return null;
      o.technicianId = technicianId;
      o.technicianName = 'Técnico 1';
      return o;
    },
    async saveDiagnosisAndMoveToPendingApproval(params) {
      const o = ordersMap.get(params.orderId)!;
      o.diagnosisNotes = params.diagnosisNotes;
      o.quoteTotal = params.quoteTotal;
      o.status = 'PENDIENTE_APROBACION';
      o.history.push({
        id: crypto.randomUUID(),
        previousStatus: 'DIAGNOSTICO',
        newStatus: 'PENDIENTE_APROBACION',
        changedBy: params.actorId,
        notes: 'Diagnóstico registrado',
        changedAt: new Date().toISOString(),
      });
      return o;
    },
    async approveAndMoveToInRepair(params) {
      const o = ordersMap.get(params.orderId)!;
      o.quoteApproved = true;
      o.status = 'EN_REPARACION';
      for (const p of params.allocatedParts) {
        const part = partsMap.get(p.partId)!;
        o.parts.push({
          id: crypto.randomUUID(),
          partId: p.partId,
          sku: part.sku,
          name: part.name,
          quantity: p.quantity,
          unitPriceSnapshot: p.unitPriceSnapshot,
        });
      }
      o.history.push({
        id: crypto.randomUUID(),
        previousStatus: 'PENDIENTE_APROBACION',
        newStatus: 'EN_REPARACION',
        changedBy: params.actorId,
        notes: params.notes ?? null,
        changedAt: new Date().toISOString(),
      });
      return o;
    },
    async addPartToOrder(params) {
      const o = ordersMap.get(params.orderId)!;
      const part = partsMap.get(params.partId)!;
      o.parts.push({
        id: crypto.randomUUID(),
        partId: params.partId,
        sku: part.sku,
        name: part.name,
        quantity: params.quantity,
        unitPriceSnapshot: params.unitPriceSnapshot,
      });
      o.quoteTotal = params.newQuoteTotal;
      return o;
    },
    async transitionStatus(params) {
      const o = ordersMap.get(params.orderId)!;
      o.status = params.newStatus;
      if (params.closeOrder) o.closedAt = new Date().toISOString();
      o.history.push({
        id: crypto.randomUUID(),
        previousStatus: params.previousStatus,
        newStatus: params.newStatus,
        changedBy: params.actorId,
        notes: params.notes ?? null,
        changedAt: new Date().toISOString(),
      });
      return o;
    },
    async attachPhoto(orderId, key) {
      const o = ordersMap.get(orderId);
      if (!o) return null;
      o.photos.push(key);
      return o;
    },
  };

  const roadsideRepo: RoadsideRepositoryPort = {
    async list() {
      return Array.from(roadsideMap.values());
    },
    async findById(id) {
      return roadsideMap.get(id) ?? null;
    },
    async create(input: CreateRoadsideRequest) {
      const req: RoadsideRequest = {
        id: crypto.randomUUID(),
        ...input,
        technicianId: null,
        status: 'SOLICITADO',
        workOrderId: null,
        createdAt: new Date().toISOString(),
      };
      roadsideMap.set(req.id, req);
      return req;
    },
    async assignTechnician(id, technicianId) {
      const req = roadsideMap.get(id);
      if (!req) return null;
      req.technicianId = technicianId;
      req.status = 'ASIGNADO';
      return req;
    },
    async updateStatus(params: { id: string; status: RoadsideStatus; workOrderId?: string }) {
      const req = roadsideMap.get(params.id);
      if (!req) return null;
      req.status = params.status;
      if (params.workOrderId) req.workOrderId = params.workOrderId;
      return req;
    },
    async verifyCustomerOwnsVehicle() {
      return true;
    },
  };

  const queue = new InMemoryNotificationQueue();
  const app = createApp({
    jwtSecret: JWT_SECRET,
    cache: new NoopCache(),
    queue,
    storage: new CloudflareR2Presigner({
      bucketName: 'test-bucket',
      publicBaseUrl: 'https://assets.test.local',
    }),
    staffRepo,
    techAvailability: staffRepo,
    kpiRepo,
    inventoryRepo,
    ordersRepo,
    roadsideRepo,
  });

  return { app, queue, partsMap, movementsList };
}

async function loginAs(
  app: ReturnType<typeof createApp>,
  email: string,
): Promise<string> {
  const res = await app.request('/api/v1/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: 'Taller2026!' }),
  });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { accessToken: string };
  return body.accessToken;
}

describe('API Integration — Flujo Completo, Concurrencia e Invariantes SDD', () => {
  it('expone /health y /openapi.json válidos', async () => {
    const { app } = await buildTestHarness();
    const health = await app.request('/health');
    expect(health.status).toBe(200);

    const openapi = await app.request('/openapi.json');
    expect(openapi.status).toBe(200);
    const doc = (await openapi.json()) as { openapi: string; paths: Record<string, unknown> };
    expect(doc.openapi).toBe('3.0.3');
    expect(doc.paths['/api/v1/orders']).toBeDefined();
  });

  it('ejecuta flujo completo de orden SIN repuestos (pasa directo a EN_REPARACION, nunca salta a ENTREGADO)', async () => {
    const { app, queue } = await buildTestHarness();
    const adminToken = await loginAs(app, 'admin@autoservicio.pe');
    const clientToken = await loginAs(app, 'cliente@demo.pe');

    // 1. Crear orden
    const createRes = await app.request('/api/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        vehicleId: '55555555-5555-4555-8555-555555555555',
        technicianId: '22222222-2222-4222-8222-222222222222',
        problemDescription: 'Alineamiento y balanceo general',
      }),
    });
    expect(createRes.status).toBe(201);
    const order = (await createRes.json()) as WorkOrderDetail;
    expect(order.status).toBe('RECEPCION');

    // 2. Pasar a DIAGNOSTICO
    const diagStatusRes = await app.request(`/api/v1/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'DIAGNOSTICO' }),
    });
    expect(diagStatusRes.status).toBe(200);

    // 3. Registrar diagnóstico y cotización -> PENDIENTE_APROBACION + email encolado
    const diagRes = await app.request(`/api/v1/orders/${order.id}/diagnosis`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ diagnosisNotes: 'Requiere calibración computarizada', quoteTotal: 120 }),
    });
    expect(diagRes.status).toBe(200);
    expect(queue.events.some((e) => e.type === 'ORDER_PENDING_APPROVAL')).toBe(true);

    // 4. Cliente aprueba SIN repuestos -> pasa a EN_REPARACION (no a ENTREGADO)
    const approveRes = await app.request(`/api/v1/orders/${order.id}/approve`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${clientToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ parts: [] }),
    });
    expect(approveRes.status).toBe(200);
    const approved = (await approveRes.json()) as WorkOrderDetail;
    expect(approved.status).toBe('EN_REPARACION');
    expect(approved.quoteApproved).toBe(true);

    // 5. Pasar a LISTO_PARA_ENTREGA -> encola notificación
    const readyRes = await app.request(`/api/v1/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'LISTO_PARA_ENTREGA' }),
    });
    expect(readyRes.status).toBe(200);
    expect(queue.events.some((e) => e.type === 'ORDER_READY_FOR_DELIVERY')).toBe(true);

    // 6. Entregar
    const deliveredRes = await app.request(`/api/v1/orders/${order.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'ENTREGADO' }),
    });
    expect(deliveredRes.status).toBe(200);
    const delivered = (await deliveredRes.json()) as WorkOrderDetail;
    expect(delivered.status).toBe('ENTREGADO');
    expect(delivered.closedAt).not.toBeNull();
  });

  it('garantiza cero race conditions bajo 20 descuentos concurrentes (stock=5 -> 5 éxitos, 15 conflictos 409)', async () => {
    const { app, queue, partsMap, movementsList } = await buildTestHarness();
    const adminToken = await loginAs(app, 'admin@autoservicio.pe');
    const partId = '66666666-6666-4666-8666-666666666666';

    const requests = Array.from({ length: 20 }, () =>
      app.request(`/api/v1/inventory/parts/${partId}/movements`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'OUT', quantity: 1, reason: 'Test concurrencia' }),
      }),
    );

    const responses = await Promise.all(requests);
    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(5);
    expect(conflicts).toHaveLength(15);
    expect(partsMap.get(partId)?.stockCurrent).toBe(0);
    expect(movementsList).toHaveLength(5);
    expect(queue.events.some((e) => e.type === 'LOW_STOCK_ALERT')).toBe(true);

    // Verificar formato RFC 7807 en un 409
    const problem = (await conflicts[0]!.json()) as { type: string; status: number };
    expect(conflicts[0]!.headers.get('content-type')).toContain('application/problem+json');
    expect(problem.type).toBe('/errors/insufficient-stock');
    expect(problem.status).toBe(409);
  });

  it('convierte automáticamente un Auxilio Mecánico en Orden de Trabajo al llegar al taller', async () => {
    const { app } = await buildTestHarness();
    const adminToken = await loginAs(app, 'admin@autoservicio.pe');

    // 1. Solicitar auxilio
    const createRes = await app.request('/api/v1/roadside', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customerId: '44444444-4444-4444-8444-444444444444',
        vehicleId: '55555555-5555-4555-8555-555555555555',
        lat: -12.05,
        lng: -77.04,
        addressRef: 'Av. Arequipa 1200, Lima',
      }),
    });
    expect(createRes.status).toBe(201);
    const roadside = (await createRes.json()) as RoadsideRequest;

    // 2. Asignación automática (sin technicianId)
    const assignRes = await app.request(`/api/v1/roadside/${roadside.id}/assign`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(assignRes.status).toBe(200);
    const assigned = (await assignRes.json()) as RoadsideRequest;
    expect(assigned.status).toBe('ASIGNADO');
    expect(assigned.technicianId).toBe('22222222-2222-4222-8222-222222222222');

    // 3. EN_CAMINO
    const enCaminoRes = await app.request(`/api/v1/roadside/${roadside.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'EN_CAMINO' }),
    });
    expect(enCaminoRes.status).toBe(200);

    // 4. TRASLADADO_A_TALLER -> genera Orden en RECEPCION
    const arrivedRes = await app.request(`/api/v1/roadside/${roadside.id}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'TRASLADADO_A_TALLER' }),
    });
    expect(arrivedRes.status).toBe(200);
    const arrived = (await arrivedRes.json()) as {
      roadside: RoadsideRequest;
      workOrder: { id: string; status: string } | null;
    };
    expect(arrived.workOrder).not.toBeNull();
    expect(arrived.workOrder?.status).toBe('RECEPCION');
    expect(arrived.roadside.workOrderId).toBe(arrived.workOrder?.id);
  });

  it('permite auto-registro público de CLIENTE y rechaza correos duplicados con 409', async () => {
    const { app } = await buildTestHarness();
    const res = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Luis Vargas',
        documentNumber: '77889900',
        phone: '916863361',
        email: 'luis.vargas@demo.pe',
        password: 'MiPassword2026!',
      }),
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { accessToken: string; user: { role: string } };
    expect(body.accessToken).toBeTruthy();
    expect(body.user.role).toBe('CLIENTE');

    const dupRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Luis Duplicado',
        documentNumber: '77889901',
        phone: '916863361',
        email: 'luis.vargas@demo.pe',
        password: 'MiPassword2026!',
      }),
    });
    expect(dupRes.status).toBe(409);
  });

  it('soporta Chatbot público (/assistant/chat) y Copiloto administrativo (/assistant/copilot) con acciones reales', async () => {
    const { app, partsMap } = await buildTestHarness();

    // 1. Chat público sin auth
    const chatRes = await app.request('/api/v1/assistant/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Necesito auxilio vial urgente' }),
    });
    expect(chatRes.status).toBe(200);
    const chatBody = (await chatRes.json()) as { reply: string; suggestedAction: string | null };
    expect(chatBody.reply.length).toBeGreaterThan(10);
    expect(chatBody.suggestedAction).toBe('WHATSAPP');

    // 2. Copiloto interno autenticado: ingreso real de stock por comando
    const adminToken = await loginAs(app, 'admin@autoservicio.pe');
    const copilotRes = await app.request('/api/v1/assistant/copilot', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'Ingresa 4 unidades al repuesto FLT-001' }),
    });
    expect(copilotRes.status).toBe(200);
    const copilotBody = (await copilotRes.json()) as {
      actionExecuted: string | null;
      navigateTo: string | null;
    };
    expect(copilotBody.actionExecuted).toBe('INVENTORY_IN');
    expect(copilotBody.navigateTo).toBe('inventory');
    expect(partsMap.get('66666666-6666-4666-8666-666666666666')?.stockCurrent).toBe(9);
  });
});
