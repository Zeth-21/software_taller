import type { CreateRoadsideRequest, RoadsideRequest, RoadsideStatus } from '@sgit/contracts';
import { and, customers, type Database, desc, eq, roadsideRequests, sql, vehicles } from '@sgit/db';
import type { RoadsideRepositoryPort } from '../application/ports.js';

function mapRoadside(row: typeof roadsideRequests.$inferSelect): RoadsideRequest {
  return {
    id: row.id,
    customerId: row.customerId,
    vehicleId: row.vehicleId,
    technicianId: row.technicianId,
    lat: row.lat,
    lng: row.lng,
    addressRef: row.addressRef,
    status: row.status,
    workOrderId: row.workOrderId,
    createdAt: row.createdAt.toISOString(),
  };
}

export class DrizzleRoadsideRepository implements RoadsideRepositoryPort {
  constructor(private readonly db: Database) {}

  public async list(filter: {
    status?: RoadsideStatus;
    technicianId?: string;
    customerUserId?: string;
  }): Promise<RoadsideRequest[]> {
    const conditions = [];
    if (filter.status) conditions.push(eq(roadsideRequests.status, filter.status));
    if (filter.technicianId) conditions.push(eq(roadsideRequests.technicianId, filter.technicianId));

    if (filter.customerUserId) {
      const rows = await this.db
        .select({ req: roadsideRequests })
        .from(roadsideRequests)
        .innerJoin(customers, eq(roadsideRequests.customerId, customers.id))
        .where(
          and(
            eq(customers.userId, filter.customerUserId),
            ...(conditions.length > 0 ? conditions : []),
          ),
        )
        .orderBy(desc(roadsideRequests.createdAt))
        .limit(200);
      return rows.map((r) => mapRoadside(r.req));
    }

    const rows =
      conditions.length > 0
        ? await this.db
            .select()
            .from(roadsideRequests)
            .where(and(...conditions))
            .orderBy(desc(roadsideRequests.createdAt))
            .limit(200)
        : await this.db
            .select()
            .from(roadsideRequests)
            .orderBy(desc(roadsideRequests.createdAt))
            .limit(200);

    return rows.map(mapRoadside);
  }

  public async findById(id: string): Promise<RoadsideRequest | null> {
    const [row] = await this.db
      .select()
      .from(roadsideRequests)
      .where(eq(roadsideRequests.id, id));
    return row ? mapRoadside(row) : null;
  }

  public async create(input: CreateRoadsideRequest): Promise<RoadsideRequest> {
    const [row] = await this.db
      .insert(roadsideRequests)
      .values({
        customerId: input.customerId,
        vehicleId: input.vehicleId,
        lat: input.lat,
        lng: input.lng,
        addressRef: input.addressRef,
        status: 'SOLICITADO',
      })
      .returning();
    if (!row) throw new Error('No se pudo crear la solicitud de auxilio');
    return mapRoadside(row);
  }

  public async assignTechnician(
    id: string,
    technicianId: string,
  ): Promise<RoadsideRequest | null> {
    const [row] = await this.db
      .update(roadsideRequests)
      .set({ technicianId, status: 'ASIGNADO' })
      .where(eq(roadsideRequests.id, id))
      .returning();
    return row ? mapRoadside(row) : null;
  }

  public async updateStatus(params: {
    id: string;
    status: RoadsideStatus;
    workOrderId?: string;
  }): Promise<RoadsideRequest | null> {
    const whereClause =
      params.status === 'TRASLADADO_A_TALLER'
        ? and(
            eq(roadsideRequests.id, params.id),
            eq(roadsideRequests.status, 'EN_CAMINO'),
            sql`${roadsideRequests.workOrderId} IS NULL`,
          )
        : eq(roadsideRequests.id, params.id);

    const [row] = await this.db
      .update(roadsideRequests)
      .set({
        status: params.status,
        ...(params.workOrderId !== undefined ? { workOrderId: params.workOrderId } : {}),
      })
      .where(whereClause)
      .returning();
    return row ? mapRoadside(row) : null;
  }

  public async verifyCustomerOwnsVehicle(
    userId: string,
    customerId: string,
    vehicleId: string,
  ): Promise<boolean> {
    const [row] = await this.db
      .select({ id: vehicles.id })
      .from(vehicles)
      .innerJoin(customers, eq(vehicles.customerId, customers.id))
      .where(
        and(
          eq(vehicles.id, vehicleId),
          eq(customers.id, customerId),
          eq(customers.userId, userId),
        ),
      );
    return Boolean(row);
  }
}
