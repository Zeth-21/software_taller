import type {
  CreateCustomerRequest,
  CreateVehicleRequest,
  Customer,
  ListOrdersQuery,
  PaginatedWorkOrders,
  Vehicle,
  WorkOrderDetail,
  WorkOrderStatus,
  WorkOrderTracking,
} from '@sgit/contracts';
import {
  and,
  asc,
  customers,
  type Database,
  desc,
  eq,
  ilike,
  or,
  orderParts,
  orderStatusHistory,
  parts,
  sql,
  users,
  vehicles,
  workOrders,
} from '@sgit/db';
import { Errors } from '../../../shared/errors/problem-details.js';
import type { OrderEmailContext, OrderRepositoryPort } from '../application/ports.js';

function mapCustomer(row: typeof customers.$inferSelect): Customer {
  return {
    id: row.id,
    userId: row.userId,
    fullName: row.fullName,
    phone: row.phone,
    email: row.email,
    documentNumber: row.documentNumber,
  };
}

function mapVehicle(row: typeof vehicles.$inferSelect): Vehicle {
  return {
    id: row.id,
    customerId: row.customerId,
    plate: row.plate,
    brand: row.brand,
    model: row.model,
    year: row.year,
  };
}

export class DrizzleOrdersRepository implements OrderRepositoryPort {
  constructor(private readonly db: Database) {}

  public async listCustomers(q?: string, userIdFilter?: string): Promise<Customer[]> {
    const conditions = [];
    if (userIdFilter) conditions.push(eq(customers.userId, userIdFilter));
    if (q) {
      const pattern = `%${q}%`;
      conditions.push(
        or(
          ilike(customers.fullName, pattern),
          ilike(customers.documentNumber, pattern),
          ilike(customers.email, pattern),
        ),
      );
    }

    const rows =
      conditions.length > 0
        ? await this.db
            .select()
            .from(customers)
            .where(and(...conditions))
            .orderBy(asc(customers.fullName))
            .limit(200)
        : await this.db.select().from(customers).orderBy(asc(customers.fullName)).limit(200);

    return rows.map(mapCustomer);
  }

  public async findCustomerByDocument(documentNumber: string): Promise<Customer | null> {
    const [row] = await this.db
      .select()
      .from(customers)
      .where(eq(customers.documentNumber, documentNumber));
    return row ? mapCustomer(row) : null;
  }

  public async findCustomerById(id: string): Promise<Customer | null> {
    const [row] = await this.db.select().from(customers).where(eq(customers.id, id));
    return row ? mapCustomer(row) : null;
  }

  public async findCustomerByUserId(userId: string): Promise<Customer | null> {
    const [row] = await this.db.select().from(customers).where(eq(customers.userId, userId));
    return row ? mapCustomer(row) : null;
  }

  public async createCustomer(input: CreateCustomerRequest): Promise<Customer> {
    const [row] = await this.db
      .insert(customers)
      .values({
        userId: input.userId ?? null,
        fullName: input.fullName,
        phone: input.phone,
        email: input.email.toLowerCase(),
        documentNumber: input.documentNumber,
      })
      .returning();
    if (!row) throw new Error('No se pudo crear el cliente');
    return mapCustomer(row);
  }

  public async listVehicles(filter: { plate?: string; customerId?: string }): Promise<Vehicle[]> {
    const conditions = [];
    if (filter.plate) conditions.push(ilike(vehicles.plate, `%${filter.plate.toUpperCase()}%`));
    if (filter.customerId) conditions.push(eq(vehicles.customerId, filter.customerId));

    const rows =
      conditions.length > 0
        ? await this.db
            .select()
            .from(vehicles)
            .where(and(...conditions))
            .orderBy(asc(vehicles.plate))
            .limit(200)
        : await this.db.select().from(vehicles).orderBy(asc(vehicles.plate)).limit(200);

    return rows.map(mapVehicle);
  }

  public async findVehicleById(id: string): Promise<Vehicle | null> {
    const [row] = await this.db.select().from(vehicles).where(eq(vehicles.id, id));
    return row ? mapVehicle(row) : null;
  }

  public async findVehicleByPlate(plate: string): Promise<Vehicle | null> {
    const [row] = await this.db
      .select()
      .from(vehicles)
      .where(eq(vehicles.plate, plate.toUpperCase()));
    return row ? mapVehicle(row) : null;
  }

  public async createVehicle(input: CreateVehicleRequest): Promise<Vehicle> {
    const [row] = await this.db
      .insert(vehicles)
      .values({
        customerId: input.customerId,
        plate: input.plate.toUpperCase(),
        brand: input.brand,
        model: input.model,
        year: input.year,
      })
      .returning();
    if (!row) throw new Error('No se pudo crear el vehículo');
    return mapVehicle(row);
  }

  public async listOrders(
    query: ListOrdersQuery,
    customerIdFilter?: string,
  ): Promise<PaginatedWorkOrders> {
    const conditions = [];
    if (query.status) conditions.push(eq(workOrders.status, query.status));
    if (query.technicianId) conditions.push(eq(workOrders.technicianId, query.technicianId));
    if (customerIdFilter) conditions.push(eq(vehicles.customerId, customerIdFilter));

    const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
    const offset = (query.page - 1) * query.pageSize;

    const [countRow] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(workOrders)
      .innerJoin(vehicles, eq(workOrders.vehicleId, vehicles.id))
      .where(whereClause);

    const rows = await this.db
      .select({
        order: workOrders,
        vehiclePlate: vehicles.plate,
        customerName: customers.fullName,
        technicianName: users.fullName,
      })
      .from(workOrders)
      .innerJoin(vehicles, eq(workOrders.vehicleId, vehicles.id))
      .innerJoin(customers, eq(vehicles.customerId, customers.id))
      .leftJoin(users, eq(workOrders.technicianId, users.id))
      .where(whereClause)
      .orderBy(desc(workOrders.updatedAt))
      .limit(query.pageSize)
      .offset(offset);

    return {
      data: rows.map((r) => ({
        id: r.order.id,
        code: r.order.code,
        vehicleId: r.order.vehicleId,
        vehiclePlate: r.vehiclePlate,
        customerName: r.customerName,
        technicianId: r.order.technicianId,
        technicianName: r.technicianName ?? null,
        status: r.order.status,
        problemDescription: r.order.problemDescription,
        quoteTotal: Number(r.order.quoteTotal),
        quoteApproved: r.order.quoteApproved,
        createdAt: r.order.createdAt.toISOString(),
        updatedAt: r.order.updatedAt.toISOString(),
        closedAt: r.order.closedAt ? r.order.closedAt.toISOString() : null,
      })),
      meta: {
        page: query.page,
        pageSize: query.pageSize,
        total: countRow?.total ?? 0,
      },
    };
  }

  public async findOrderDetailById(id: string): Promise<WorkOrderDetail | null> {
    const [row] = await this.db
      .select({
        order: workOrders,
        vehiclePlate: vehicles.plate,
        customerName: customers.fullName,
        technicianName: users.fullName,
      })
      .from(workOrders)
      .innerJoin(vehicles, eq(workOrders.vehicleId, vehicles.id))
      .innerJoin(customers, eq(vehicles.customerId, customers.id))
      .leftJoin(users, eq(workOrders.technicianId, users.id))
      .where(eq(workOrders.id, id));

    if (!row) return null;

    const assignedParts = await this.db
      .select({
        id: orderParts.id,
        partId: orderParts.partId,
        sku: parts.sku,
        name: parts.name,
        quantity: orderParts.quantity,
        unitPriceSnapshot: orderParts.unitPriceSnapshot,
      })
      .from(orderParts)
      .innerJoin(parts, eq(orderParts.partId, parts.id))
      .where(eq(orderParts.orderId, id));

    const history = await this.db
      .select()
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, id))
      .orderBy(asc(orderStatusHistory.changedAt));

    return {
      id: row.order.id,
      code: row.order.code,
      vehicleId: row.order.vehicleId,
      vehiclePlate: row.vehiclePlate,
      customerName: row.customerName,
      technicianId: row.order.technicianId,
      technicianName: row.technicianName ?? null,
      status: row.order.status,
      problemDescription: row.order.problemDescription,
      diagnosisNotes: row.order.diagnosisNotes,
      quoteTotal: Number(row.order.quoteTotal),
      quoteApproved: row.order.quoteApproved,
      photos: row.order.photos,
      createdAt: row.order.createdAt.toISOString(),
      updatedAt: row.order.updatedAt.toISOString(),
      closedAt: row.order.closedAt ? row.order.closedAt.toISOString() : null,
      parts: assignedParts.map((p) => ({
        id: p.id,
        partId: p.partId,
        sku: p.sku,
        name: p.name,
        quantity: p.quantity,
        unitPriceSnapshot: Number(p.unitPriceSnapshot),
      })),
      history: history.map((h) => ({
        id: h.id,
        previousStatus: h.previousStatus,
        newStatus: h.newStatus,
        changedBy: h.changedBy,
        notes: h.notes,
        changedAt: h.changedAt.toISOString(),
      })),
    };
  }

  public async findOrderEmailContext(id: string): Promise<OrderEmailContext | null> {
    const [row] = await this.db
      .select({
        orderId: workOrders.id,
        orderCode: workOrders.code,
        quoteTotal: workOrders.quoteTotal,
        diagnosisNotes: workOrders.diagnosisNotes,
        vehiclePlate: vehicles.plate,
        customerEmail: customers.email,
        customerName: customers.fullName,
        customerUserId: customers.userId,
      })
      .from(workOrders)
      .innerJoin(vehicles, eq(workOrders.vehicleId, vehicles.id))
      .innerJoin(customers, eq(vehicles.customerId, customers.id))
      .where(eq(workOrders.id, id));

    if (!row) return null;
    return {
      orderId: row.orderId,
      orderCode: row.orderCode,
      customerEmail: row.customerEmail,
      customerName: row.customerName,
      vehiclePlate: row.vehiclePlate,
      quoteTotal: Number(row.quoteTotal),
      diagnosisNotes: row.diagnosisNotes,
      customerUserId: row.customerUserId,
    };
  }

  public async findOrderTrackingByCode(code: string): Promise<WorkOrderTracking | null> {
    const normalized = code.trim().toUpperCase();
    const compact = normalized.replace(/[^A-Z0-9]/g, '');

    const [row] = await this.db
      .select({
        id: workOrders.id,
        code: workOrders.code,
        plate: vehicles.plate,
        status: workOrders.status,
        quoteTotal: workOrders.quoteTotal,
        quoteApproved: workOrders.quoteApproved,
        updatedAt: workOrders.updatedAt,
      })
      .from(workOrders)
      .innerJoin(vehicles, eq(workOrders.vehicleId, vehicles.id))
      .where(
        or(
          eq(workOrders.code, normalized),
          eq(vehicles.plate, normalized),
          sql`REPLACE(UPPER(${vehicles.plate}), '-', '') = ${compact}`,
        ),
      )
      .orderBy(desc(workOrders.createdAt))
      .limit(1);

    if (!row) return null;

    const history = await this.db
      .select({
        newStatus: orderStatusHistory.newStatus,
        changedAt: orderStatusHistory.changedAt,
      })
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, row.id))
      .orderBy(asc(orderStatusHistory.changedAt));

    return {
      code: row.code,
      plate: row.plate,
      status: row.status,
      quoteTotal: Number(row.quoteTotal),
      quoteApproved: row.quoteApproved,
      updatedAt: row.updatedAt.toISOString(),
      history: history.map((h) => ({
        newStatus: h.newStatus,
        changedAt: h.changedAt.toISOString(),
      })),
    };
  }

  public async createOrder(input: {
    code: string;
    vehicleId: string;
    technicianId: string | null;
    problemDescription: string;
    actorId: string;
    initialNotes?: string;
  }): Promise<WorkOrderDetail> {
    const createdId = await this.db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(workOrders)
        .values({
          code: input.code,
          vehicleId: input.vehicleId,
          technicianId: input.technicianId,
          status: 'RECEPCION',
          problemDescription: input.problemDescription,
          quoteTotal: '0.00',
          quoteApproved: false,
        })
        .returning({ id: workOrders.id });

      if (!inserted) throw new Error('No se pudo crear la orden de trabajo');

      await tx.insert(orderStatusHistory).values({
        orderId: inserted.id,
        previousStatus: null,
        newStatus: 'RECEPCION',
        changedBy: input.actorId,
        notes: input.initialNotes ?? 'Creación de orden',
      });

      return inserted.id;
    });

    const detail = await this.findOrderDetailById(createdId);
    if (!detail) throw new Error('No se pudo cargar la orden recién creada');
    return detail;
  }

  public async assignTechnician(
    orderId: string,
    technicianId: string,
  ): Promise<WorkOrderDetail | null> {
    const [updated] = await this.db
      .update(workOrders)
      .set({ technicianId, updatedAt: new Date() })
      .where(eq(workOrders.id, orderId))
      .returning({ id: workOrders.id });

    if (!updated) return null;
    return this.findOrderDetailById(orderId);
  }

  public async saveDiagnosisAndMoveToPendingApproval(params: {
    orderId: string;
    diagnosisNotes: string;
    quoteTotal: number;
    actorId: string;
  }): Promise<WorkOrderDetail> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(workOrders)
        .set({
          diagnosisNotes: params.diagnosisNotes,
          quoteTotal: params.quoteTotal.toFixed(2),
          status: 'PENDIENTE_APROBACION',
          updatedAt: new Date(),
        })
        .where(eq(workOrders.id, params.orderId));

      await tx.insert(orderStatusHistory).values({
        orderId: params.orderId,
        previousStatus: 'DIAGNOSTICO',
        newStatus: 'PENDIENTE_APROBACION',
        changedBy: params.actorId,
        notes: `Cotización emitida por S/ ${params.quoteTotal.toFixed(2)}`,
      });
    });

    const detail = await this.findOrderDetailById(params.orderId);
    if (!detail) throw new Error('Orden no encontrada tras guardar diagnóstico');
    return detail;
  }

  public async approveAndMoveToInRepair(params: {
    orderId: string;
    actorId: string;
    notes?: string;
    allocatedParts: readonly {
      partId: string;
      quantity: number;
      unitPriceSnapshot: number;
    }[];
  }): Promise<WorkOrderDetail> {
    await this.db.transaction(async (tx) => {
      const [updatedOrder] = await tx
        .update(workOrders)
        .set({
          quoteApproved: true,
          status: 'EN_REPARACION',
          updatedAt: new Date(),
        })
        .where(
          and(eq(workOrders.id, params.orderId), eq(workOrders.status, 'PENDIENTE_APROBACION')),
        )
        .returning({ id: workOrders.id });

      if (!updatedOrder) {
        throw Errors.conflict(
          '/errors/order-already-approved',
          'Order Already Processed',
          'La orden ya fue aprobada o cambió de estado concurrentemente',
        );
      }

      for (const p of params.allocatedParts) {
        await tx
          .insert(orderParts)
          .values({
            orderId: params.orderId,
            partId: p.partId,
            quantity: p.quantity,
            unitPriceSnapshot: p.unitPriceSnapshot.toFixed(2),
          })
          .onConflictDoUpdate({
            target: [orderParts.orderId, orderParts.partId],
            set: {
              quantity: sql`${orderParts.quantity} + ${p.quantity}`,
            },
          });
      }

      await tx.insert(orderStatusHistory).values({
        orderId: params.orderId,
        previousStatus: 'PENDIENTE_APROBACION',
        newStatus: 'EN_REPARACION',
        changedBy: params.actorId,
        notes: params.notes ?? 'Cotización aprobada',
      });
    });

    const detail = await this.findOrderDetailById(params.orderId);
    if (!detail) throw new Error('Orden no encontrada tras aprobación');
    return detail;
  }

  public async addPartToOrder(params: {
    orderId: string;
    partId: string;
    quantity: number;
    unitPriceSnapshot: number;
    newQuoteTotal: number;
  }): Promise<WorkOrderDetail> {
    await this.db.transaction(async (tx) => {
      await tx
        .insert(orderParts)
        .values({
          orderId: params.orderId,
          partId: params.partId,
          quantity: params.quantity,
          unitPriceSnapshot: params.unitPriceSnapshot.toFixed(2),
        })
        .onConflictDoUpdate({
          target: [orderParts.orderId, orderParts.partId],
          set: {
            quantity: sql`${orderParts.quantity} + ${params.quantity}`,
          },
        });

      await tx
        .update(workOrders)
        .set({
          quoteTotal: params.newQuoteTotal.toFixed(2),
          updatedAt: new Date(),
        })
        .where(eq(workOrders.id, params.orderId));
    });

    const detail = await this.findOrderDetailById(params.orderId);
    if (!detail) throw new Error('Orden no encontrada tras agregar repuesto');
    return detail;
  }

  public async transitionStatus(params: {
    orderId: string;
    previousStatus: WorkOrderStatus;
    newStatus: WorkOrderStatus;
    actorId: string;
    notes?: string;
    closeOrder: boolean;
  }): Promise<WorkOrderDetail> {
    await this.db.transaction(async (tx) => {
      const now = new Date();
      await tx
        .update(workOrders)
        .set({
          status: params.newStatus,
          updatedAt: now,
          ...(params.closeOrder ? { closedAt: now } : {}),
        })
        .where(eq(workOrders.id, params.orderId));

      await tx.insert(orderStatusHistory).values({
        orderId: params.orderId,
        previousStatus: params.previousStatus,
        newStatus: params.newStatus,
        changedBy: params.actorId,
        notes: params.notes ?? null,
      });
    });

    const detail = await this.findOrderDetailById(params.orderId);
    if (!detail) throw new Error('Orden no encontrada tras transición');
    return detail;
  }

  public async attachPhoto(orderId: string, key: string): Promise<WorkOrderDetail | null> {
    const [existing] = await this.db
      .select({ photos: workOrders.photos })
      .from(workOrders)
      .where(eq(workOrders.id, orderId));
    if (!existing) return null;

    const updatedPhotos = Array.from(new Set([...existing.photos, key]));
    await this.db
      .update(workOrders)
      .set({ photos: updatedPhotos, updatedAt: new Date() })
      .where(eq(workOrders.id, orderId));

    return this.findOrderDetailById(orderId);
  }
}
