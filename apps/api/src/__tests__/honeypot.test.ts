import type {
  CreateCustomerRequest,
  CreatePartRequest,
  CreateRoadsideRequest,
  CreateVehicleRequest,
  Customer,
  HoneypotSummary,
  InventoryMovement,
  ListOrdersQuery,
  ListPartsQuery,
  LoginResponse,
  OperationalKpis,
  PaginatedWorkOrders,
  Part,
  RoadsideRequest,
  UnbanIpResponse,
  UpdatePartRequest,
  Vehicle,
  WorkOrderDetail,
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
import { DECOY_ROUTES } from '../modules/security/domain/honeypot-policy.js';
import type {
  AvailableTechnician,
  KpiRepositoryPort,
  StaffRepositoryPort,
  StoredUser,
  TechnicianAvailabilityPort,
} from '../modules/staff/application/ports.js';
import { hashPassword } from '../modules/staff/domain/password-hasher.js';
import { InMemoryCache } from '../shared/cache/redis-cache.js';
import { InMemoryNotificationQueue } from '../shared/queue/notification-queue.js';
import { CloudflareR2Presigner } from '../shared/storage/r2-presigner.js';

const JWT_SECRET = 'honeypot-test-secret-minimum-32-bytes-long';
const LOAD_TEST_KEY = 'k6-secret-load-test-key';

async function buildHoneypotTestApp() {
  const pwdHash = await hashPassword('Taller2026!');
  const usersList: StoredUser[] = [
    {
      id: '11111111-1111-4111-8111-111111111111',
      email: 'admin@carfixpro.pe',
      passwordHash: pwdHash,
      fullName: 'Roberto Atao (PIGI)',
      role: 'ADMIN',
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

  const staffRepo: StaffRepositoryPort & TechnicianAvailabilityPort = {
    async findByEmail(email: string) {
      return usersList.find((u) => u.email === email) ?? null;
    },
    async findById(id: string) {
      const found = usersList.find((u) => u.id === id);
      if (!found) return null;
      const { passwordHash: _ph, ...user } = found;
      return user;
    },
    async listUsers() {
      return usersList.map(({ passwordHash: _ph, ...u }) => u);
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
      const { passwordHash: _ph, ...user } = created;
      return user;
    },
    async registerClientUser(input) {
      const created: StoredUser = {
        id: crypto.randomUUID(),
        email: input.email,
        passwordHash: input.passwordHash,
        fullName: input.fullName,
        role: 'CLIENTE',
        isActive: true,
        createdAt: new Date().toISOString(),
      };
      usersList.push(created);
      const { passwordHash: _ph, ...user } = created;
      return user;
    },
    async updateUser() {
      return null;
    },
    async getActiveTechniciansWithLoad(): Promise<AvailableTechnician[]> {
      return [];
    },
    async isActiveTechnician(): Promise<boolean> {
      return false;
    },
  };

  const kpiRepo: KpiRepositoryPort = {
    async getOperationalKpis(from: string, to: string): Promise<OperationalKpis> {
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
          totalOrders: 0,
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
    async listParts(_query: ListPartsQuery): Promise<Part[]> {
      return [];
    },
    async findPartById(): Promise<Part | null> {
      return null;
    },
    async findPartBySku(): Promise<Part | null> {
      return null;
    },
    async createPart(_input: CreatePartRequest): Promise<Part> {
      throw new Error('not implemented');
    },
    async updatePart(_id: string, _patch: UpdatePartRequest): Promise<Part | null> {
      return null;
    },
    async deletePart(): Promise<'deleted' | 'not_found' | 'in_use'> {
      return 'not_found';
    },
    async listMovements(): Promise<InventoryMovement[]> {
      return [];
    },
    async applyMovementAtomic(): Promise<{ part: Part; movement: InventoryMovement }> {
      throw new Error('not implemented');
    },
    async reservePartsBatchAtomic(): Promise<ReservedPartResult[]> {
      throw new Error('not implemented');
    },
  };

  const ordersRepo: OrderRepositoryPort = {
    async listCustomers(): Promise<Customer[]> {
      return [];
    },
    async findCustomerByDocument(): Promise<Customer | null> {
      return null;
    },
    async findCustomerById(): Promise<Customer | null> {
      return null;
    },
    async findCustomerByUserId(): Promise<Customer | null> {
      return null;
    },
    async createCustomer(_input: CreateCustomerRequest): Promise<Customer> {
      throw new Error('not implemented');
    },
    async listVehicles(): Promise<Vehicle[]> {
      return [];
    },
    async findVehicleById(): Promise<Vehicle | null> {
      return null;
    },
    async findVehicleByPlate(): Promise<Vehicle | null> {
      return null;
    },
    async createVehicle(_input: CreateVehicleRequest): Promise<Vehicle> {
      throw new Error('not implemented');
    },
    async listOrders(_query: ListOrdersQuery): Promise<PaginatedWorkOrders> {
      return { data: [], meta: { page: 1, pageSize: 20, total: 0 } };
    },
    async findOrderDetailById(): Promise<WorkOrderDetail | null> {
      return null;
    },
    async findOrderEmailContext(): Promise<OrderEmailContext | null> {
      return null;
    },
    async findOrderTrackingByCode(): Promise<WorkOrderTracking | null> {
      return null;
    },
    async createOrder(): Promise<WorkOrderDetail> {
      throw new Error('not implemented');
    },
    async assignTechnician(): Promise<WorkOrderDetail | null> {
      return null;
    },
    async saveDiagnosisAndMoveToPendingApproval(): Promise<WorkOrderDetail> {
      throw new Error('not implemented');
    },
    async approveAndMoveToInRepair(): Promise<WorkOrderDetail> {
      throw new Error('not implemented');
    },
    async addPartToOrder(): Promise<WorkOrderDetail> {
      throw new Error('not implemented');
    },
    async transitionStatus(): Promise<WorkOrderDetail> {
      throw new Error('not implemented');
    },
    async attachPhoto(): Promise<WorkOrderDetail | null> {
      return null;
    },
  };

  const roadsideRepo: RoadsideRepositoryPort = {
    async list(): Promise<RoadsideRequest[]> {
      return [];
    },
    async findById(): Promise<RoadsideRequest | null> {
      return null;
    },
    async create(input: CreateRoadsideRequest): Promise<RoadsideRequest> {
      return {
        id: crypto.randomUUID(),
        customerId: input.customerId,
        vehicleId: input.vehicleId,
        technicianId: null,
        lat: input.lat,
        lng: input.lng,
        addressRef: input.addressRef,
        status: 'SOLICITADO',
        workOrderId: null,
        createdAt: new Date().toISOString(),
      };
    },
    async assignTechnician(): Promise<RoadsideRequest> {
      throw new Error('not implemented');
    },
    async updateStatus(): Promise<RoadsideRequest | null> {
      return null;
    },
    async verifyCustomerOwnsVehicle(): Promise<boolean> {
      return true;
    },
  };

  const cache = new InMemoryCache();
  const app = createApp({
    jwtSecret: JWT_SECRET,
    loadTestKey: LOAD_TEST_KEY,
    cache,
    queue: new InMemoryNotificationQueue(),
    storage: new CloudflareR2Presigner({
      bucketName: 'test',
      publicBaseUrl: 'https://assets.test.local',
    }),
    staffRepo,
    techAvailability: staffRepo,
    kpiRepo,
    inventoryRepo,
    ordersRepo,
    roadsideRepo,
  });

  const loginAs = async (email: string, ip = '10.0.0.1'): Promise<string> => {
    const res = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
      body: JSON.stringify({ email, password: 'Taller2026!' }),
    });
    expect(res.status).toBe(200);
    const json = (await res.json()) as LoginResponse;
    return json.accessToken;
  };

  return { app, loginAs };
}

describe('Tarros de Miel (Honeypots) — 3 Capas de Defensa Activa', () => {
  it('Capa 1: rechaza y banea bots que llenan el campo trampa "website" en Login, Registro y Auxilio 24/7', async () => {
    const { app, loginAs } = await buildHoneypotTestApp();

    // 1. Login con campo trampa relleno -> 403 y ban
    const loginTrapRes = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '198.51.100.10',
        'User-Agent': 'EvilBot/1.0',
      },
      body: JSON.stringify({
        email: 'cliente@demo.pe',
        password: 'Taller2026!',
        website: 'http://spam-bot.example',
      }),
    });
    expect(loginTrapRes.status).toBe(403);

    // Siguiente request desde la misma IP queda bloqueado por honeypotGuardMiddleware
    const blockedRes = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '198.51.100.10',
      },
      body: JSON.stringify({ email: 'cliente@demo.pe', password: 'Taller2026!' }),
    });
    expect(blockedRes.status).toBe(403);

    // 2. Registro con campo trampa relleno -> 403
    const regTrapRes = await app.request('/api/v1/auth/register', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '198.51.100.11',
      },
      body: JSON.stringify({
        fullName: 'Bot Spam',
        documentNumber: '99887766',
        phone: '999000111',
        email: 'bot@spam.test',
        password: 'Password123!',
        website: 'https://bot-promo.test',
      }),
    });
    expect(regTrapRes.status).toBe(403);

    // 3. Auxilio 24/7 con campo trampa relleno -> 403
    const clientToken = await loginAs('cliente@demo.pe', '10.0.0.2');
    const roadsideTrapRes = await app.request('/api/v1/roadside', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${clientToken}`,
        'CF-Connecting-IP': '198.51.100.12',
      },
      body: JSON.stringify({
        customerId: '44444444-4444-4444-8444-444444444444',
        vehicleId: '55555555-5555-4555-8555-555555555555',
        lat: -12.046374,
        lng: -77.042793,
        addressRef: 'Av. Javier Prado cdra 20',
        website: 'http://roadside-bot.test',
      }),
    });
    expect(roadsideTrapRes.status).toBe(403);
  });

  it('Capa 2: rutas señuelo aplican auto-ban temporal y respetan exención X-Load-Test-Key', async () => {
    const { app, loginAs } = await buildHoneypotTestApp();

    // Verificar todas las rutas señuelo con X-Load-Test-Key (NO debe banear)
    for (const route of DECOY_ROUTES) {
      const exemptRes = await app.request(route, {
        method: 'GET',
        headers: {
          'CF-Connecting-IP': '203.0.113.50',
          'X-Load-Test-Key': LOAD_TEST_KEY,
        },
      });
      expect([403, 404]).toContain(exemptRes.status);
    }

    // La IP de k6 sigue pudiendo autenticarse normalmente porque está exenta
    const k6LoginRes = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '203.0.113.50',
      },
      body: JSON.stringify({ email: 'cliente@demo.pe', password: 'Taller2026!' }),
    });
    expect(k6LoginRes.status).toBe(200);

    // Atacante real sin X-Load-Test-Key toca /.env -> 404 + auto-ban
    const attackerHit = await app.request('/.env', {
      method: 'GET',
      headers: { 'CF-Connecting-IP': '203.0.113.99', 'User-Agent': 'sqlmap/1.7' },
    });
    expect(attackerHit.status).toBe(404);

    // Su siguiente petición a cualquier ruta real es bloqueada con 403
    const attackerNext = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '203.0.113.99',
      },
      body: JSON.stringify({ email: 'cliente@demo.pe', password: 'Taller2026!' }),
    });
    expect(attackerNext.status).toBe(403);

    // /health sigue respondiendo 200 incluso desde IP baneada
    const healthRes = await app.request('/health', {
      method: 'GET',
      headers: { 'CF-Connecting-IP': '203.0.113.99' },
    });
    expect(healthRes.status).toBe(200);

    // Admin puede ver el bloqueo en Radar Honeypot
    const adminToken = await loginAs('admin@carfixpro.pe', '10.0.0.1');
    const summaryRes = await app.request('/api/v1/security/honeypot/summary', {
      headers: { Authorization: `Bearer ${adminToken}`, 'CF-Connecting-IP': '10.0.0.1' },
    });
    expect(summaryRes.status).toBe(200);
    const summary = (await summaryRes.json()) as HoneypotSummary;
    expect(summary.activeBans.some((b) => b.ip === '203.0.113.99')).toBe(true);
    expect(summary.activeBans.some((b) => b.ip === '203.0.113.50')).toBe(false);
  });

  it('Capa 3: credenciales canario disparan alerta CRITICAL, ban 24h y solo ADMIN puede consultar/desbloquear en Radar Honeypot', async () => {
    const { app, loginAs } = await buildHoneypotTestApp();

    // Intento de login con credencial canario -> devuelve 401 estándar para no delatar la trampa
    const canaryRes = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '192.0.2.77',
      },
      body: JSON.stringify({
        email: 'root@carfixpro.pe',
        password: 'SuperPassword123!',
      }),
    });
    expect(canaryRes.status).toBe(401);

    // Siguiente intento desde esa IP es bloqueado con 403
    const blockedAfterCanary = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '192.0.2.77',
      },
      body: JSON.stringify({
        email: 'cliente@demo.pe',
        password: 'Taller2026!',
      }),
    });
    expect(blockedAfterCanary.status).toBe(403);

    // Rol CLIENTE no puede acceder al Radar Honeypot (403 RBAC)
    const clientToken = await loginAs('cliente@demo.pe', '10.0.0.5');
    const forbiddenSummary = await app.request('/api/v1/security/honeypot/summary', {
      headers: { Authorization: `Bearer ${clientToken}`, 'CF-Connecting-IP': '10.0.0.5' },
    });
    expect(forbiddenSummary.status).toBe(403);

    // Rol ADMIN (Roberto Atao - PIGI) ve el evento CRITICAL y desbloquea la IP
    const adminToken = await loginAs('admin@carfixpro.pe', '10.0.0.1');
    const adminSummaryRes = await app.request('/api/v1/security/honeypot/summary', {
      headers: { Authorization: `Bearer ${adminToken}`, 'CF-Connecting-IP': '10.0.0.1' },
    });
    expect(adminSummaryRes.status).toBe(200);
    const summary = (await adminSummaryRes.json()) as HoneypotSummary;
    expect(summary.stats.byLayer.LAYER_3_CANARY_CREDENTIAL).toBe(1);
    expect(summary.activeBans.find((b) => b.ip === '192.0.2.77')?.ttlSeconds).toBe(86400);

    // Desbloquear IP desde Radar Honeypot
    const unbanRes = await app.request('/api/v1/security/honeypot/bans/192.0.2.77', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}`, 'CF-Connecting-IP': '10.0.0.1' },
    });
    expect(unbanRes.status).toBe(200);
    const unbanBody = (await unbanRes.json()) as UnbanIpResponse;
    expect(unbanBody).toEqual({ ip: '192.0.2.77', unbanned: true });

    // Tras desbloquear, la IP puede autenticarse nuevamente
    const restoredLogin = await app.request('/api/v1/auth/login', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '192.0.2.77',
      },
      body: JSON.stringify({
        email: 'cliente@demo.pe',
        password: 'Taller2026!',
      }),
    });
    expect(restoredLogin.status).toBe(200);
  });
});
