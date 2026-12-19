import type {
  AdminCopilotRequest,
  AdminCopilotResponse,
  ApproveQuoteRequest,
  CreateCustomerRequest,
  CreateInventoryMovementRequest,
  CreatePartRequest,
  CreateRoadsideRequest,
  CreateUserRequest,
  CreateVehicleRequest,
  CreateWorkOrderRequest,
  Customer,
  HoneypotSummary,
  InventoryMovement,
  LoginRequest,
  LoginResponse,
  OperationalKpis,
  OrderPartAllocation,
  PaginatedWorkOrders,
  Part,
  PresignPhotoRequest,
  PresignPhotoResponse,
  ProblemDetails,
  PublicChatRequest,
  PublicChatResponse,
  RegisterClientRequest,
  RoadsideRequest,
  SubmitDiagnosisRequest,
  TransitionOrderStatusRequest,
  UnbanIpResponse,
  UpdateRoadsideStatusRequest,
  UpdateRoadsideStatusResponse,
  User,
  Vehicle,
  WorkOrderDetail,
  WorkOrderTracking,
} from '@sgit/contracts';

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? 'http://localhost:8787';

export class ApiProblemError extends Error {
  public readonly problem: ProblemDetails;

  constructor(problem: ProblemDetails) {
    super(problem.detail ?? problem.title);
    this.name = 'ApiProblemError';
    this.problem = problem;
  }
}

function getToken(): string | null {
  return localStorage.getItem('sgit_access_token');
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(init.headers);
  if (init.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(`${API_BASE}${path}`, { ...init, headers });

  if (!res.ok) {
    let problem: ProblemDetails = {
      type: '/errors/http-error',
      title: res.statusText || 'Error HTTP',
      status: res.status,
      detail: `Error ${res.status} al comunicarse con el servidor`,
    };
    try {
      const json = (await res.json()) as Partial<ProblemDetails>;
      if (json.title && json.status) {
        problem = {
          type: json.type ?? '/errors/http-error',
          title: json.title,
          status: json.status,
          detail: json.detail,
          instance: json.instance,
          requestId: json.requestId,
          errors: json.errors,
        };
      }
    } catch {
      // respuesta no JSON
    }
    if (
      res.status === 401 &&
      !path.startsWith('/api/v1/auth/login') &&
      !path.startsWith('/api/v1/auth/register')
    ) {
      localStorage.removeItem('sgit_access_token');
      window.dispatchEvent(new CustomEvent('sgit:auth-expired'));
    }
    throw new ApiProblemError(problem);
  }

  if (res.status === 204) {
    return undefined as T;
  }

  return (await res.json()) as T;
}

export const apiClient = {
  // Auth
  login: (body: LoginRequest) =>
    request<LoginResponse>('/api/v1/auth/login', { method: 'POST', body: JSON.stringify(body) }),
  register: (body: RegisterClientRequest) =>
    request<LoginResponse>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  me: () => request<User>('/api/v1/auth/me'),

  // Staff & KPIs
  listUsers: (role?: string) =>
    request<{ data: User[] }>(`/api/v1/staff/users${role ? `?role=${role}` : ''}`),
  createUser: (body: CreateUserRequest) =>
    request<User>('/api/v1/staff/users', { method: 'POST', body: JSON.stringify(body) }),
  getKpis: (from?: string, to?: string) => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const qs = params.toString();
    return request<OperationalKpis>(`/api/v1/reports/kpis${qs ? `?${qs}` : ''}`);
  },

  // Customers & Vehicles
  listCustomers: (q?: string) =>
    request<{ data: Customer[] }>(`/api/v1/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  createCustomer: (body: CreateCustomerRequest) =>
    request<Customer>('/api/v1/customers', { method: 'POST', body: JSON.stringify(body) }),
  listVehicles: (plate?: string) =>
    request<{ data: Vehicle[] }>(
      `/api/v1/vehicles${plate ? `?plate=${encodeURIComponent(plate)}` : ''}`,
    ),
  createVehicle: (body: CreateVehicleRequest) =>
    request<Vehicle>('/api/v1/vehicles', { method: 'POST', body: JSON.stringify(body) }),

  // Orders
  trackOrder: (code: string) =>
    request<WorkOrderTracking>(`/api/v1/orders/track/${encodeURIComponent(code)}`),
  listOrders: (pageSize = 100) =>
    request<PaginatedWorkOrders>(`/api/v1/orders?page=1&pageSize=${pageSize}`),
  getOrder: (id: string) => request<WorkOrderDetail>(`/api/v1/orders/${id}`),
  createOrder: (body: CreateWorkOrderRequest) =>
    request<WorkOrderDetail>('/api/v1/orders', { method: 'POST', body: JSON.stringify(body) }),
  assignOrderTech: (id: string, technicianId: string) =>
    request<WorkOrderDetail>(`/api/v1/orders/${id}/assign`, {
      method: 'PATCH',
      body: JSON.stringify({ technicianId }),
    }),
  submitDiagnosis: (id: string, body: SubmitDiagnosisRequest) =>
    request<WorkOrderDetail>(`/api/v1/orders/${id}/diagnosis`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  approveQuote: (id: string, body: ApproveQuoteRequest) =>
    request<WorkOrderDetail>(`/api/v1/orders/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  addOrderPart: (id: string, body: OrderPartAllocation) =>
    request<WorkOrderDetail>(`/api/v1/orders/${id}/parts`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  transitionOrderStatus: (id: string, body: TransitionOrderStatusRequest) =>
    request<WorkOrderDetail>(`/api/v1/orders/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  presignPhoto: (id: string, body: PresignPhotoRequest) =>
    request<PresignPhotoResponse>(`/api/v1/orders/${id}/photos/presign`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  attachPhoto: (id: string, key: string) =>
    request<WorkOrderDetail>(`/api/v1/orders/${id}/photos`, {
      method: 'POST',
      body: JSON.stringify({ key }),
    }),

  // Inventory
  listParts: (q?: string, lowStockOnly?: boolean) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (lowStockOnly) params.set('lowStockOnly', 'true');
    const qs = params.toString();
    return request<{ data: Part[] }>(`/api/v1/inventory/parts${qs ? `?${qs}` : ''}`);
  },
  createPart: (body: CreatePartRequest) =>
    request<Part>('/api/v1/inventory/parts', { method: 'POST', body: JSON.stringify(body) }),
  registerMovement: (partId: string, body: CreateInventoryMovementRequest) =>
    request<{ part: Part; movement: InventoryMovement }>(
      `/api/v1/inventory/parts/${partId}/movements`,
      { method: 'POST', body: JSON.stringify(body) },
    ),

  // Roadside
  listRoadside: () => request<{ data: RoadsideRequest[] }>('/api/v1/roadside'),
  createRoadside: (body: CreateRoadsideRequest) =>
    request<RoadsideRequest>('/api/v1/roadside', { method: 'POST', body: JSON.stringify(body) }),
  assignRoadside: (id: string, technicianId?: string) =>
    request<RoadsideRequest>(`/api/v1/roadside/${id}/assign`, {
      method: 'POST',
      body: JSON.stringify(technicianId ? { technicianId } : {}),
    }),
  updateRoadsideStatus: (id: string, body: UpdateRoadsideStatusRequest) =>
    request<UpdateRoadsideStatusResponse>(`/api/v1/roadside/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),

  // Assistant (Cloudflare Workers AI)
  publicChat: (body: PublicChatRequest) =>
    request<PublicChatResponse>('/api/v1/assistant/chat', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  adminCopilot: (body: AdminCopilotRequest) =>
    request<AdminCopilotResponse>('/api/v1/assistant/copilot', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  // Security / Radar Honeypot (solo ADMIN)
  getHoneypotSummary: () => request<HoneypotSummary>('/api/v1/security/honeypot/summary'),
  unbanHoneypotIp: (ip: string) =>
    request<UnbanIpResponse>(`/api/v1/security/honeypot/bans/${encodeURIComponent(ip)}`, {
      method: 'DELETE',
    }),
};
