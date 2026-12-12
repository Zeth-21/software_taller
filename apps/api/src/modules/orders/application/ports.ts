import type {
  CreateCustomerRequest,
  CreateVehicleRequest,
  Customer,
  ListOrdersQuery,
  PaginatedWorkOrders,
  Vehicle,
  WorkOrderDetail,
  WorkOrderStatus,
  WorkOrderSummary,
  WorkOrderTracking,
} from '@sgit/contracts';

export interface OrderEmailContext {
  orderId: string;
  orderCode: string;
  customerEmail: string;
  customerName: string;
  vehiclePlate: string;
  quoteTotal: number;
  diagnosisNotes: string | null;
  customerUserId: string | null;
}

export interface OrderRepositoryPort {
  listCustomers(q?: string, userIdFilter?: string): Promise<Customer[]>;
  findCustomerByDocument(documentNumber: string): Promise<Customer | null>;
  findCustomerById(id: string): Promise<Customer | null>;
  findCustomerByUserId(userId: string): Promise<Customer | null>;
  createCustomer(input: CreateCustomerRequest): Promise<Customer>;

  listVehicles(filter: { plate?: string; customerId?: string }): Promise<Vehicle[]>;
  findVehicleById(id: string): Promise<Vehicle | null>;
  findVehicleByPlate(plate: string): Promise<Vehicle | null>;
  createVehicle(input: CreateVehicleRequest): Promise<Vehicle>;

  listOrders(
    query: ListOrdersQuery,
    customerIdFilter?: string,
  ): Promise<PaginatedWorkOrders>;
  findOrderDetailById(id: string): Promise<WorkOrderDetail | null>;
  findOrderEmailContext(id: string): Promise<OrderEmailContext | null>;
  findOrderTrackingByCode(code: string): Promise<WorkOrderTracking | null>;

  createOrder(input: {
    code: string;
    vehicleId: string;
    technicianId: string | null;
    problemDescription: string;
    actorId: string;
    initialNotes?: string;
  }): Promise<WorkOrderDetail>;

  assignTechnician(orderId: string, technicianId: string): Promise<WorkOrderDetail | null>;

  saveDiagnosisAndMoveToPendingApproval(params: {
    orderId: string;
    diagnosisNotes: string;
    quoteTotal: number;
    actorId: string;
  }): Promise<WorkOrderDetail>;

  approveAndMoveToInRepair(params: {
    orderId: string;
    actorId: string;
    notes?: string;
    allocatedParts: readonly {
      partId: string;
      quantity: number;
      unitPriceSnapshot: number;
    }[];
  }): Promise<WorkOrderDetail>;

  addPartToOrder(params: {
    orderId: string;
    partId: string;
    quantity: number;
    unitPriceSnapshot: number;
    newQuoteTotal: number;
  }): Promise<WorkOrderDetail>;

  transitionStatus(params: {
    orderId: string;
    previousStatus: WorkOrderStatus;
    newStatus: WorkOrderStatus;
    actorId: string;
    notes?: string;
    closeOrder: boolean;
  }): Promise<WorkOrderDetail>;

  attachPhoto(orderId: string, key: string): Promise<WorkOrderDetail | null>;
}

/**
 * Puerto inter-módulo expuesto por `orders` para que `roadside` cree
 * automáticamente una Orden de Trabajo en estado RECEPCION al llegar el vehículo al taller.
 */
export interface CreateWorkOrderPort {
  createOrderFromRoadside(params: {
    vehicleId: string;
    technicianId: string | null;
    problemDescription: string;
    actorId: string;
  }): Promise<WorkOrderSummary>;
}
