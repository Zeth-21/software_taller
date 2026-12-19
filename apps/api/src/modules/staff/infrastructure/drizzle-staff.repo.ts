import type { User, UserRole } from '@sgit/contracts';
import { and, asc, customers, type Database, eq, inArray, roadsideRequests, sql, users, workOrders } from '@sgit/db';
import { Errors } from '../../../shared/errors/problem-details.js';
import type {
  AvailableTechnician,
  StaffRepositoryPort,
  StoredUser,
  TechnicianAvailabilityPort,
} from '../application/ports.js';

function mapUser(
  row: Pick<
    typeof users.$inferSelect,
    'id' | 'email' | 'fullName' | 'role' | 'isActive' | 'createdAt'
  >,
): User {
  return {
    id: row.id,
    email: row.email,
    fullName: row.fullName,
    role: row.role,
    isActive: row.isActive,
    createdAt: row.createdAt.toISOString(),
  };
}

export class DrizzleStaffRepository implements StaffRepositoryPort, TechnicianAvailabilityPort {
  constructor(private readonly db: Database) {}

  public async findByEmail(email: string): Promise<StoredUser | null> {
    const [row] = await this.db.select().from(users).where(eq(users.email, email.toLowerCase()));
    if (!row) return null;
    return {
      ...mapUser(row),
      passwordHash: row.passwordHash,
    };
  }

  public async findById(id: string): Promise<User | null> {
    const [row] = await this.db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, id));
    return row ? mapUser(row) : null;
  }

  public async listUsers(filter: { role?: UserRole; isActive?: boolean }): Promise<User[]> {
    const conditions = [];
    if (filter.role !== undefined) conditions.push(eq(users.role, filter.role));
    if (filter.isActive !== undefined) conditions.push(eq(users.isActive, filter.isActive));

    const publicColumns = {
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
      isActive: users.isActive,
      createdAt: users.createdAt,
    };

    const rows =
      conditions.length > 0
        ? await this.db
            .select(publicColumns)
            .from(users)
            .where(and(...conditions))
            .orderBy(asc(users.fullName))
            .limit(200)
        : await this.db.select(publicColumns).from(users).orderBy(asc(users.fullName)).limit(200);

    return rows.map(mapUser);
  }

  public async createUser(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    role: UserRole;
  }): Promise<User> {
    const [row] = await this.db
      .insert(users)
      .values({
        email: input.email.toLowerCase(),
        passwordHash: input.passwordHash,
        fullName: input.fullName,
        role: input.role,
        isActive: true,
      })
      .returning();

    if (!row) {
      throw new Error('No se pudo insertar el usuario');
    }
    return mapUser(row);
  }

  public async registerClientUser(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    documentNumber: string;
    phone: string;
  }): Promise<User> {
    return this.db.transaction(async (tx) => {
      const [existingCustomer] = await tx
        .select()
        .from(customers)
        .where(eq(customers.documentNumber, input.documentNumber));

      if (existingCustomer && existingCustomer.userId !== null) {
        throw Errors.conflict(
          '/errors/duplicate-document',
          'Duplicate Document Number',
          `El documento ${input.documentNumber} ya está asociado a una cuenta activa`,
        );
      }

      const [newUser] = await tx
        .insert(users)
        .values({
          email: input.email.toLowerCase(),
          passwordHash: input.passwordHash,
          fullName: input.fullName,
          role: 'CLIENTE',
          isActive: true,
        })
        .returning();

      if (!newUser) {
        throw new Error('No se pudo crear la cuenta de cliente');
      }

      if (existingCustomer) {
        await tx
          .update(customers)
          .set({
            userId: newUser.id,
            fullName: input.fullName,
            phone: input.phone,
            email: input.email.toLowerCase(),
          })
          .where(eq(customers.id, existingCustomer.id));
      } else {
        await tx.insert(customers).values({
          userId: newUser.id,
          fullName: input.fullName,
          phone: input.phone,
          email: input.email.toLowerCase(),
          documentNumber: input.documentNumber,
        });
      }

      return mapUser(newUser);
    });
  }

  public async updateUser(
    id: string,
    patch: { fullName?: string; role?: UserRole; isActive?: boolean },
  ): Promise<User | null> {
    const [row] = await this.db.update(users).set(patch).where(eq(users.id, id)).returning();
    return row ? mapUser(row) : null;
  }

  public async isActiveTechnician(technicianId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: users.id })
      .from(users)
      .where(
        and(eq(users.id, technicianId), eq(users.role, 'TECNICO'), eq(users.isActive, true)),
      );
    return Boolean(row);
  }

  public async getActiveTechniciansWithLoad(): Promise<AvailableTechnician[]> {
    const techs = await this.db
      .select({ id: users.id, fullName: users.fullName })
      .from(users)
      .where(and(eq(users.role, 'TECNICO'), eq(users.isActive, true)));

    if (techs.length === 0) return [];

    const activeOrders = await this.db
      .select({
        technicianId: workOrders.technicianId,
        count: sql<number>`count(*)::int`,
      })
      .from(workOrders)
      .where(inArray(workOrders.status, ['RECEPCION', 'DIAGNOSTICO', 'EN_REPARACION']))
      .groupBy(workOrders.technicianId);

    const activeRoads = await this.db
      .select({
        technicianId: roadsideRequests.technicianId,
        count: sql<number>`count(*)::int`,
      })
      .from(roadsideRequests)
      .where(inArray(roadsideRequests.status, ['ASIGNADO', 'EN_CAMINO']))
      .groupBy(roadsideRequests.technicianId);

    const orderMap = new Map(activeOrders.map((r) => [r.technicianId, r.count]));
    const roadMap = new Map(activeRoads.map((r) => [r.technicianId, r.count]));

    return techs
      .map((t) => ({
        id: t.id,
        fullName: t.fullName,
        activeRoadsideCount: roadMap.get(t.id) ?? 0,
        activeOrderCount: orderMap.get(t.id) ?? 0,
      }))
      .sort(
        (a, b) =>
          a.activeRoadsideCount - b.activeRoadsideCount ||
          a.activeOrderCount - b.activeOrderCount,
      );
  }
}
