import type {
  CreatePartRequest,
  InventoryMovement,
  ListPartsQuery,
  MovementType,
  OrderPartAllocation,
  Part,
  UpdatePartRequest,
} from '@sgit/contracts';
import { and, asc, type Database, desc, eq, ilike, inventoryMovements, or, orderParts, parts, sql } from '@sgit/db';
import { Errors } from '../../../shared/errors/problem-details.js';
import type { InventoryRepositoryPort, ReservedPartResult } from '../application/ports.js';

function mapPart(row: typeof parts.$inferSelect): Part {
  return {
    id: row.id,
    sku: row.sku,
    name: row.name,
    brand: row.brand,
    stockCurrent: row.stockCurrent,
    stockMin: row.stockMin,
    unitPrice: Number(row.unitPrice),
    supplier: row.supplier,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function mapMovement(row: typeof inventoryMovements.$inferSelect): InventoryMovement {
  return {
    id: row.id,
    partId: row.partId,
    orderId: row.orderId,
    type: row.type,
    quantity: row.quantity,
    reason: row.reason,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
  };
}

export class DrizzleInventoryRepository implements InventoryRepositoryPort {
  constructor(private readonly db: Database) {}

  public async listParts(query: ListPartsQuery): Promise<Part[]> {
    const conditions = [];
    if (query.q) {
      const pattern = `%${query.q}%`;
      conditions.push(
        or(ilike(parts.sku, pattern), ilike(parts.name, pattern), ilike(parts.brand, pattern)),
      );
    }
    if (query.lowStockOnly) {
      conditions.push(sql`${parts.stockCurrent} <= ${parts.stockMin}`);
    }

    const rows =
      conditions.length > 0
        ? await this.db
            .select()
            .from(parts)
            .where(and(...conditions))
            .orderBy(asc(parts.name))
            .limit(200)
        : await this.db.select().from(parts).orderBy(asc(parts.name)).limit(200);

    return rows.map(mapPart);
  }

  public async findPartById(id: string): Promise<Part | null> {
    const [row] = await this.db.select().from(parts).where(eq(parts.id, id));
    return row ? mapPart(row) : null;
  }

  public async findPartBySku(sku: string): Promise<Part | null> {
    const [row] = await this.db.select().from(parts).where(eq(parts.sku, sku.toUpperCase()));
    return row ? mapPart(row) : null;
  }

  public async createPart(input: CreatePartRequest): Promise<Part> {
    const [row] = await this.db
      .insert(parts)
      .values({
        sku: input.sku.toUpperCase(),
        name: input.name,
        brand: input.brand,
        stockCurrent: input.stockCurrent,
        stockMin: input.stockMin,
        unitPrice: input.unitPrice.toFixed(2),
        supplier: input.supplier,
      })
      .returning();

    if (!row) throw new Error('No se pudo crear el repuesto');
    return mapPart(row);
  }

  public async updatePart(id: string, patch: UpdatePartRequest): Promise<Part | null> {
    const [row] = await this.db
      .update(parts)
      .set({
        ...(patch.name !== undefined ? { name: patch.name } : {}),
        ...(patch.brand !== undefined ? { brand: patch.brand } : {}),
        ...(patch.stockMin !== undefined ? { stockMin: patch.stockMin } : {}),
        ...(patch.unitPrice !== undefined ? { unitPrice: patch.unitPrice.toFixed(2) } : {}),
        ...(patch.supplier !== undefined ? { supplier: patch.supplier } : {}),
        updatedAt: new Date(),
      })
      .where(eq(parts.id, id))
      .returning();

    return row ? mapPart(row) : null;
  }

  public async deletePart(id: string): Promise<'deleted' | 'not_found' | 'in_use'> {
    const [existing] = await this.db.select({ id: parts.id }).from(parts).where(eq(parts.id, id));
    if (!existing) return 'not_found';

    const [mov] = await this.db
      .select({ id: inventoryMovements.id })
      .from(inventoryMovements)
      .where(eq(inventoryMovements.partId, id))
      .limit(1);
    const [op] = await this.db
      .select({ id: orderParts.id })
      .from(orderParts)
      .where(eq(orderParts.partId, id))
      .limit(1);

    if (mov || op) return 'in_use';

    await this.db.delete(parts).where(eq(parts.id, id));
    return 'deleted';
  }

  public async listMovements(partId: string): Promise<InventoryMovement[]> {
    const rows = await this.db
      .select()
      .from(inventoryMovements)
      .where(eq(inventoryMovements.partId, partId))
      .orderBy(desc(inventoryMovements.createdAt))
      .limit(200);
    return rows.map(mapMovement);
  }

  /**
   * Descuento o ingreso atómico de inventario (cero race conditions).
   * Para OUT ejecuta exactamente:
   * UPDATE parts SET stock_current = stock_current - $1 WHERE id = $2 AND stock_current >= $1 RETURNING ...
   */
  public async applyMovementAtomic(params: {
    partId: string;
    type: MovementType;
    quantity: number;
    reason: string;
    createdBy: string;
    orderId?: string | null;
  }): Promise<{ part: Part; movement: InventoryMovement }> {
    return this.db.transaction(async (tx) => {
      let updatedPart: typeof parts.$inferSelect | undefined;

      if (params.type === 'OUT') {
        const [row] = await tx
          .update(parts)
          .set({
            stockCurrent: sql`${parts.stockCurrent} - ${params.quantity}`,
            updatedAt: new Date(),
          })
          .where(and(eq(parts.id, params.partId), sql`${parts.stockCurrent} >= ${params.quantity}`))
          .returning();

        if (!row) {
          const [exists] = await tx
            .select({ sku: parts.sku })
            .from(parts)
            .where(eq(parts.id, params.partId));
          if (!exists) throw Errors.notFound('Repuesto');
          throw Errors.insufficientStock(exists.sku, params.quantity);
        }
        updatedPart = row;
      } else {
        const [row] = await tx
          .update(parts)
          .set({
            stockCurrent: sql`${parts.stockCurrent} + ${params.quantity}`,
            updatedAt: new Date(),
          })
          .where(eq(parts.id, params.partId))
          .returning();

        if (!row) throw Errors.notFound('Repuesto');
        updatedPart = row;
      }

      const [movement] = await tx
        .insert(inventoryMovements)
        .values({
          partId: params.partId,
          orderId: params.orderId ?? null,
          type: params.type,
          quantity: params.quantity,
          reason: params.reason,
          createdBy: params.createdBy,
        })
        .returning();

      if (!movement) throw new Error('No se pudo registrar el movimiento de inventario');

      return {
        part: mapPart(updatedPart),
        movement: mapMovement(movement),
      };
    });
  }

  /**
   * Descuenta atómicamente un lote de repuestos para una orden dentro de una única transacción.
   * Si cualquiera no tiene stock suficiente, toda la transacción hace rollback y lanza 409 Conflict.
   */
  public async reservePartsBatchAtomic(params: {
    orderId: string;
    items: readonly OrderPartAllocation[];
    actorId: string;
  }): Promise<ReservedPartResult[]> {
    return this.db.transaction(async (tx) => {
      const results: ReservedPartResult[] = [];

      for (const item of params.items) {
        const [updated] = await tx
          .update(parts)
          .set({
            stockCurrent: sql`${parts.stockCurrent} - ${item.quantity}`,
            updatedAt: new Date(),
          })
          .where(and(eq(parts.id, item.partId), sql`${parts.stockCurrent} >= ${item.quantity}`))
          .returning();

        if (!updated) {
          const [exists] = await tx
            .select({ sku: parts.sku })
            .from(parts)
            .where(eq(parts.id, item.partId));
          if (!exists) throw Errors.notFound(`Repuesto ${item.partId}`);
          throw Errors.insufficientStock(exists.sku, item.quantity);
        }

        await tx.insert(inventoryMovements).values({
          partId: item.partId,
          orderId: params.orderId,
          type: 'OUT',
          quantity: item.quantity,
          reason: `Consumo asignado a Orden de Trabajo ${params.orderId}`,
          createdBy: params.actorId,
        });

        results.push({
          partId: updated.id,
          sku: updated.sku,
          name: updated.name,
          quantity: item.quantity,
          unitPriceSnapshot: Number(updated.unitPrice),
          stockCurrent: updated.stockCurrent,
          stockMin: updated.stockMin,
        });
      }

      return results;
    });
  }
}
