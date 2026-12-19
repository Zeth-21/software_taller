import type {
  ApproveQuoteRequest,
  CreateCustomerRequest,
  CreateVehicleRequest,
  CreateWorkOrderRequest,
  Customer,
  ListOrdersQuery,
  OrderPartAllocation,
  PaginatedWorkOrders,
  PresignPhotoRequest,
  PresignPhotoResponse,
  SubmitDiagnosisRequest,
  TransitionOrderStatusRequest,
  UserRole,
  Vehicle,
  WorkOrderDetail,
  WorkOrderSummary,
  WorkOrderTracking,
} from '@sgit/contracts';
import type { CachePort } from '../../../shared/cache/redis-cache.js';
import { Errors } from '../../../shared/errors/problem-details.js';
import type { NotificationQueuePort } from '../../../shared/queue/notification-queue.js';
import type { ObjectStoragePort } from '../../../shared/storage/r2-presigner.js';
import type { InventoryStockPort } from '../../inventory/application/ports.js';
import type { TechnicianAvailabilityPort } from '../../staff/application/ports.js';
import {
  assertValidOrderTransition,
  isTerminalStatus,
} from '../domain/order-state-machine.js';
import {
  calculateUpdatedQuoteTotal,
  generateWorkOrderCode,
} from '../domain/quote-calculator.js';
import type { CreateWorkOrderPort, OrderRepositoryPort } from './ports.js';

export interface RequestActor {
  id: string;
  role: UserRole;
}

export class OrdersService implements CreateWorkOrderPort {
  constructor(
    private readonly repo: OrderRepositoryPort,
    private readonly inventoryStock: InventoryStockPort,
    private readonly techAvailability: TechnicianAvailabilityPort,
    private readonly storage: ObjectStoragePort,
    private readonly cache: CachePort,
    private readonly queue: NotificationQueuePort,
  ) {}

  // ---- Customers & Vehicles ----

  public async listCustomers(q: string | undefined, actor: RequestActor): Promise<Customer[]> {
    const userIdFilter = actor.role === 'CLIENTE' ? actor.id : undefined;
    return this.repo.listCustomers(q, userIdFilter);
  }

  public async createCustomer(input: CreateCustomerRequest): Promise<Customer> {
    const existing = await this.repo.findCustomerByDocument(input.documentNumber);
    if (existing) {
      throw Errors.conflict(
        '/errors/duplicate-document',
        'Duplicate Document Number',
        `Ya existe un cliente con documento ${input.documentNumber}`,
      );
    }
    return this.repo.createCustomer(input);
  }

  public async listVehicles(
    filter: { plate?: string; customerId?: string },
    actor: RequestActor,
  ): Promise<Vehicle[]> {
    if (actor.role === 'CLIENTE') {
      const customer = await this.repo.findCustomerByUserId(actor.id);
      if (!customer) return [];
      return this.repo.listVehicles({ plate: filter.plate, customerId: customer.id });
    }
    return this.repo.listVehicles(filter);
  }

  public async createVehicle(input: CreateVehicleRequest): Promise<Vehicle> {
    const customer = await this.repo.findCustomerById(input.customerId);
    if (!customer) throw Errors.notFound('Cliente');

    const existing = await this.repo.findVehicleByPlate(input.plate);
    if (existing) {
      throw Errors.conflict(
        '/errors/duplicate-plate',
        'Duplicate Vehicle Plate',
        `Ya existe un vehículo registrado con la placa ${input.plate}`,
      );
    }
    return this.repo.createVehicle(input);
  }

  // ---- Work Orders ----

  public async listKanbanOrders(
    query: ListOrdersQuery,
    actor: RequestActor,
  ): Promise<PaginatedWorkOrders> {
    let customerIdFilter: string | undefined;
    if (actor.role === 'CLIENTE') {
      const customer = await this.repo.findCustomerByUserId(actor.id);
      if (!customer) {
        return { data: [], meta: { page: query.page, pageSize: query.pageSize, total: 0 } };
      }
      customerIdFilter = customer.id;
    }

    const cacheKey = `orders:kanban:${query.status ?? 'all'}:${query.technicianId ?? 'all'}:${customerIdFilter ?? 'all'}:p${query.page}:s${query.pageSize}`;
    const cached = await this.cache.get<PaginatedWorkOrders>(cacheKey);
    if (cached) return cached;

    const result = await this.repo.listOrders(query, customerIdFilter);
    await this.cache.set(cacheKey, result, 30);
    return result;
  }

  public async getOrderDetail(orderId: string, actor: RequestActor): Promise<WorkOrderDetail> {
    if (actor.role === 'CLIENTE') {
      await this.assertCustomerOwnsOrder(orderId, actor.id);
    }

    const cacheKey = `orders:detail:${orderId}`;
    const cached = await this.cache.get<WorkOrderDetail>(cacheKey);
    if (cached) return cached;

    const detail = await this.repo.findOrderDetailById(orderId);
    if (!detail) throw Errors.notFound('Orden de trabajo');

    await this.cache.set(cacheKey, detail, 30);
    return detail;
  }

  public async trackOrderByCode(code: string): Promise<WorkOrderTracking> {
    const normalized = code.trim().toUpperCase();
    const cacheKey = `orders:track:${normalized}`;
    const cached = await this.cache.get<WorkOrderTracking>(cacheKey);
    if (cached) return cached;

    const tracking = await this.repo.findOrderTrackingByCode(normalized);
    if (!tracking) throw Errors.notFound('Orden de trabajo');

    await this.cache.set(cacheKey, tracking, 60);
    return tracking;
  }

  public async createOrder(
    input: CreateWorkOrderRequest,
    actorId: string,
  ): Promise<WorkOrderDetail> {
    const vehicle = await this.repo.findVehicleById(input.vehicleId);
    if (!vehicle) throw Errors.notFound('Vehículo');

    if (input.technicianId) {
      const validTech = await this.techAvailability.isActiveTechnician(input.technicianId);
      if (!validTech) {
        throw Errors.badRequest('El técnico especificado no existe o no está activo');
      }
    }

    const created = await this.repo.createOrder({
      code: generateWorkOrderCode(),
      vehicleId: input.vehicleId,
      technicianId: input.technicianId ?? null,
      problemDescription: input.problemDescription,
      actorId,
      initialNotes: 'Orden registrada en RECEPCION',
    });

    await this.invalidateOrderCaches(created.id, created.code);
    return created;
  }

  public async createOrderFromRoadside(params: {
    vehicleId: string;
    technicianId: string | null;
    problemDescription: string;
    actorId: string;
  }): Promise<WorkOrderSummary> {
    const created = await this.repo.createOrder({
      code: generateWorkOrderCode(),
      vehicleId: params.vehicleId,
      technicianId: params.technicianId,
      problemDescription: params.problemDescription,
      actorId: params.actorId,
      initialNotes: 'Orden generada automáticamente desde Auxilio Mecánico Vial',
    });
    await this.invalidateOrderCaches(created.id, created.code);
    return created;
  }

  public async assignTechnician(
    orderId: string,
    technicianId: string,
  ): Promise<WorkOrderDetail> {
    const validTech = await this.techAvailability.isActiveTechnician(technicianId);
    if (!validTech) {
      throw Errors.badRequest('El técnico especificado no existe o no está activo');
    }

    const updated = await this.repo.assignTechnician(orderId, technicianId);
    if (!updated) throw Errors.notFound('Orden de trabajo');

    await this.invalidateOrderCaches(updated.id, updated.code);
    return updated;
  }

  public async submitDiagnosisQuote(
    orderId: string,
    input: SubmitDiagnosisRequest,
    actor: RequestActor,
  ): Promise<WorkOrderDetail> {
    const order = await this.repo.findOrderDetailById(orderId);
    if (!order) throw Errors.notFound('Orden de trabajo');

    if (actor.role === 'TECNICO' && order.technicianId !== actor.id) {
      throw Errors.forbidden('Solo el técnico asignado puede registrar el diagnóstico');
    }

    assertValidOrderTransition({
      from: order.status,
      to: 'PENDIENTE_APROBACION',
      actorRole: actor.role,
      technicianId: order.technicianId,
      quoteApproved: order.quoteApproved,
      diagnosisNotes: input.diagnosisNotes,
    });

    const updated = await this.repo.saveDiagnosisAndMoveToPendingApproval({
      orderId,
      diagnosisNotes: input.diagnosisNotes,
      quoteTotal: input.quoteTotal,
      actorId: actor.id,
    });

    await this.invalidateOrderCaches(updated.id, updated.code);

    const emailCtx = await this.repo.findOrderEmailContext(orderId);
    if (emailCtx) {
      await this.queue.enqueue({
        type: 'ORDER_PENDING_APPROVAL',
        orderId: emailCtx.orderId,
        orderCode: emailCtx.orderCode,
        customerEmail: emailCtx.customerEmail,
        customerName: emailCtx.customerName,
        vehiclePlate: emailCtx.vehiclePlate,
        quoteTotal: updated.quoteTotal,
        diagnosisNotes: input.diagnosisNotes,
        occurredAt: new Date().toISOString(),
      });
    }

    return updated;
  }

  /**
   * Regla crítica:
   * - El cliente (o recepción/admin) aprueba la cotización en estado PENDIENTE_APROBACION.
   * - Si requiere repuestos (`parts.length > 0`), se descuentan atómicamente vía InventoryStockPort.
   *   Si falla por stock insuficiente -> 409 Conflict y la orden NO cambia de estado.
   * - Si NO requiere repuestos (`parts.length === 0`), pasa directamente a EN_REPARACION (nunca a ENTREGADO).
   */
  public async approveQuote(
    orderId: string,
    input: ApproveQuoteRequest,
    actor: RequestActor,
  ): Promise<WorkOrderDetail> {
    const order = await this.repo.findOrderDetailById(orderId);
    if (!order) throw Errors.notFound('Orden de trabajo');

    if (actor.role === 'CLIENTE') {
      await this.assertCustomerOwnsOrder(orderId, actor.id);
      if (input.parts.length > 0) {
        throw Errors.forbidden(
          'Solo el personal del taller puede asignar repuestos al aprobar la cotización',
        );
      }
    }

    assertValidOrderTransition({
      from: order.status,
      to: 'EN_REPARACION',
      actorRole: actor.role,
      technicianId: order.technicianId,
      quoteApproved: true, // Se aprueba explícitamente en este caso de uso
      diagnosisNotes: order.diagnosisNotes,
    });

    const allocatedParts =
      input.parts.length > 0
        ? await this.inventoryStock.reservePartsForOrder(orderId, input.parts, actor.id)
        : [];

    let updated: WorkOrderDetail;
    try {
      updated = await this.repo.approveAndMoveToInRepair({
        orderId,
        actorId: actor.id,
        notes:
          input.notes ??
          (allocatedParts.length > 0
            ? 'Cotización aprobada con descuento atómico de repuestos'
            : 'Cotización aprobada sin repuestos; inicio de reparación'),
        allocatedParts: allocatedParts.map((p) => ({
          partId: p.partId,
          quantity: p.quantity,
          unitPriceSnapshot: p.unitPriceSnapshot,
        })),
      });
    } catch (err) {
      if (allocatedParts.length > 0) {
        await this.inventoryStock
          .releasePartsForOrder(
            orderId,
            allocatedParts.map((p) => ({ partId: p.partId, quantity: p.quantity })),
            actor.id,
            `Compensación automática tras fallo al aprobar orden ${orderId}`,
          )
          .catch(() => {
            // Se relanza el error original de aprobación
          });
      }
      throw err;
    }

    await this.invalidateOrderCaches(updated.id, updated.code);
    return updated;
  }

  public async addPartToOrder(
    orderId: string,
    allocation: OrderPartAllocation,
    actor: RequestActor,
  ): Promise<WorkOrderDetail> {
    const order = await this.repo.findOrderDetailById(orderId);
    if (!order) throw Errors.notFound('Orden de trabajo');

    if (order.status !== 'EN_REPARACION' || !order.quoteApproved) {
      throw Errors.unprocessable(
        '/errors/quote-not-approved',
        'Order Not In Repair',
        'Solo se pueden asignar repuestos adicionales a órdenes aprobadas en estado EN_REPARACION',
      );
    }

    if (actor.role === 'TECNICO' && order.technicianId !== actor.id) {
      throw Errors.forbidden('Solo el técnico asignado puede agregar repuestos a esta orden');
    }

    const [reserved] = await this.inventoryStock.reservePartsForOrder(
      orderId,
      [allocation],
      actor.id,
    );
    if (!reserved) {
      throw new Error('Error inesperado al reservar repuesto');
    }

    const newQuoteTotal = calculateUpdatedQuoteTotal(
      order.quoteTotal,
      reserved.quantity,
      reserved.unitPriceSnapshot,
    );

    const updated = await this.repo.addPartToOrder({
      orderId,
      partId: reserved.partId,
      quantity: reserved.quantity,
      unitPriceSnapshot: reserved.unitPriceSnapshot,
      newQuoteTotal,
    });

    await this.invalidateOrderCaches(updated.id, updated.code);
    return updated;
  }

  public async transitionStatus(
    orderId: string,
    input: TransitionOrderStatusRequest,
    actor: RequestActor,
  ): Promise<WorkOrderDetail> {
    const order = await this.repo.findOrderDetailById(orderId);
    if (!order) throw Errors.notFound('Orden de trabajo');

    if (actor.role === 'CLIENTE') {
      await this.assertCustomerOwnsOrder(orderId, actor.id);
    }
    if (actor.role === 'TECNICO' && order.technicianId !== actor.id) {
      throw Errors.forbidden('Solo el técnico asignado puede cambiar el estado de esta orden');
    }

    // Para pasar a EN_REPARACION debe usarse /approve (garantiza aprobación + descuento de repuestos)
    if (input.status === 'EN_REPARACION' && !order.quoteApproved) {
      throw Errors.unprocessable(
        '/errors/quote-not-approved',
        'Quote Not Approved',
        'Use el endpoint POST /orders/:id/approve para aprobar la cotización y pasar a EN_REPARACION',
      );
    }

    assertValidOrderTransition({
      from: order.status,
      to: input.status,
      actorRole: actor.role,
      technicianId: order.technicianId,
      quoteApproved: order.quoteApproved,
      diagnosisNotes: order.diagnosisNotes,
      notes: input.notes,
    });

    const updated = await this.repo.transitionStatus({
      orderId,
      previousStatus: order.status,
      newStatus: input.status,
      actorId: actor.id,
      notes: input.notes,
      closeOrder: isTerminalStatus(input.status),
    });

    await this.invalidateOrderCaches(updated.id, updated.code);

    if (input.status === 'LISTO_PARA_ENTREGA') {
      const emailCtx = await this.repo.findOrderEmailContext(orderId);
      if (emailCtx) {
        await this.queue.enqueue({
          type: 'ORDER_READY_FOR_DELIVERY',
          orderId: emailCtx.orderId,
          orderCode: emailCtx.orderCode,
          customerEmail: emailCtx.customerEmail,
          customerName: emailCtx.customerName,
          vehiclePlate: emailCtx.vehiclePlate,
          quoteTotal: updated.quoteTotal,
          occurredAt: new Date().toISOString(),
        });
      }
    }

    return updated;
  }

  public async presignPhoto(
    orderId: string,
    input: PresignPhotoRequest,
  ): Promise<PresignPhotoResponse> {
    const order = await this.repo.findOrderDetailById(orderId);
    if (!order) throw Errors.notFound('Orden de trabajo');
    return this.storage.createPresignedUploadUrl({
      orderId,
      contentType: input.contentType,
      fileSizeBytes: input.fileSizeBytes,
    });
  }

  public async attachPhoto(orderId: string, key: string): Promise<WorkOrderDetail> {
    if (!key.startsWith(`orders/${orderId}/`)) {
      throw Errors.badRequest('El key de la foto no corresponde a la orden indicada');
    }
    const updated = await this.repo.attachPhoto(orderId, key);
    if (!updated) throw Errors.notFound('Orden de trabajo');
    await this.invalidateOrderCaches(updated.id, updated.code);
    return updated;
  }

  private async assertCustomerOwnsOrder(orderId: string, userId: string): Promise<void> {
    const ctx = await this.repo.findOrderEmailContext(orderId);
    if (!ctx) throw Errors.notFound('Orden de trabajo');
    if (ctx.customerUserId !== userId) {
      throw Errors.forbidden('Solo puede consultar o aprobar sus propias órdenes de trabajo');
    }
  }

  private async invalidateOrderCaches(orderId: string, code: string): Promise<void> {
    await Promise.all([
      this.cache.del(`orders:detail:${orderId}`, `orders:track:${code}`),
      this.cache.delByPrefix('orders:kanban:'),
      this.cache.delByPrefix('reports:kpis:'),
    ]);
  }
}
