import type {
  CreateInventoryMovementRequest,
  CreatePartRequest,
  InventoryMovement,
  ListPartsQuery,
  OrderPartAllocation,
  Part,
  UpdatePartRequest,
} from '@sgit/contracts';
import type { CachePort } from '../../../shared/cache/redis-cache.js';
import { Errors } from '../../../shared/errors/problem-details.js';
import { logJson } from '../../../shared/logging/logger.js';
import type { NotificationQueuePort } from '../../../shared/queue/notification-queue.js';
import { normalizePartAllocations, shouldTriggerLowStockAlert } from '../domain/stock-policy.js';
import type {
  InventoryRepositoryPort,
  InventoryStockPort,
  ReservedPartResult,
} from './ports.js';

export class InventoryService implements InventoryStockPort {
  constructor(
    private readonly repo: InventoryRepositoryPort,
    private readonly cache: CachePort,
    private readonly queue: NotificationQueuePort,
  ) {}

  public async listParts(query: ListPartsQuery): Promise<Part[]> {
    const cacheKey = `inventory:parts:list:${query.q ?? ''}:${String(query.lowStockOnly ?? false)}`;
    const cached = await this.cache.get<Part[]>(cacheKey);
    if (cached) return cached;

    const data = await this.repo.listParts(query);
    await this.cache.set(cacheKey, data, 30);
    return data;
  }

  public async getPart(id: string): Promise<Part> {
    const cacheKey = `inventory:part:${id}`;
    const cached = await this.cache.get<Part>(cacheKey);
    if (cached) return cached;

    const part = await this.repo.findPartById(id);
    if (!part) throw Errors.notFound('Repuesto');
    await this.cache.set(cacheKey, part, 30);
    return part;
  }

  public async createPart(input: CreatePartRequest): Promise<Part> {
    const existing = await this.repo.findPartBySku(input.sku);
    if (existing) {
      throw Errors.conflict(
        '/errors/duplicate-sku',
        'Duplicate SKU',
        `Ya existe un repuesto con SKU ${input.sku}`,
      );
    }
    const created = await this.repo.createPart(input);
    await this.cache.delByPrefix('inventory:parts:list:');
    return created;
  }

  public async updatePart(id: string, patch: UpdatePartRequest): Promise<Part> {
    const updated = await this.repo.updatePart(id, patch);
    if (!updated) throw Errors.notFound('Repuesto');
    await this.cache.del(`inventory:part:${id}`);
    await this.cache.delByPrefix('inventory:parts:list:');
    return updated;
  }

  public async deletePart(id: string): Promise<void> {
    const result = await this.repo.deletePart(id);
    if (result === 'not_found') throw Errors.notFound('Repuesto');
    if (result === 'in_use') {
      throw Errors.conflict(
        '/errors/part-in-use',
        'Part In Use',
        'No se puede eliminar un repuesto con movimientos históricos o asignado a órdenes',
      );
    }
    await this.cache.del(`inventory:part:${id}`);
    await this.cache.delByPrefix('inventory:parts:list:');
    logJson('info', 'inventory_part_deleted', { partId: id });
  }

  public async listMovements(partId: string): Promise<InventoryMovement[]> {
    const part = await this.repo.findPartById(partId);
    if (!part) throw Errors.notFound('Repuesto');
    return this.repo.listMovements(partId);
  }

  public async registerMovement(
    partId: string,
    input: CreateInventoryMovementRequest,
    actorId: string,
  ): Promise<{ part: Part; movement: InventoryMovement }> {
    const result = await this.repo.applyMovementAtomic({
      partId,
      type: input.type,
      quantity: input.quantity,
      reason: input.reason,
      createdBy: actorId,
      orderId: input.orderId ?? null,
    });

    await this.cache.del(`inventory:part:${partId}`);
    await this.cache.delByPrefix('inventory:parts:list:');

    if (
      input.type === 'OUT' &&
      shouldTriggerLowStockAlert(result.part.stockCurrent, result.part.stockMin)
    ) {
      await this.queue.enqueue({
        type: 'LOW_STOCK_ALERT',
        partId: result.part.id,
        sku: result.part.sku,
        partName: result.part.name,
        stockCurrent: result.part.stockCurrent,
        stockMin: result.part.stockMin,
        occurredAt: new Date().toISOString(),
      });
    }

    return result;
  }

  public async reservePartsForOrder(
    orderId: string,
    items: readonly OrderPartAllocation[],
    actorId: string,
  ): Promise<ReservedPartResult[]> {
    if (items.length === 0) return [];
    const normalized = normalizePartAllocations(items);
    const reserved = await this.repo.reservePartsBatchAtomic({
      orderId,
      items: normalized,
      actorId,
    });

    await this.cache.delByPrefix('inventory:parts:list:');
    for (const r of reserved) {
      await this.cache.del(`inventory:part:${r.partId}`);
      if (shouldTriggerLowStockAlert(r.stockCurrent, r.stockMin)) {
        await this.queue.enqueue({
          type: 'LOW_STOCK_ALERT',
          partId: r.partId,
          sku: r.sku,
          partName: r.name,
          stockCurrent: r.stockCurrent,
          stockMin: r.stockMin,
          occurredAt: new Date().toISOString(),
        });
      }
    }

    return reserved;
  }

  public async releasePartsForOrder(
    orderId: string,
    items: readonly OrderPartAllocation[],
    actorId: string,
    reason: string,
  ): Promise<void> {
    if (items.length === 0) return;
    const normalized = normalizePartAllocations(items);
    for (const item of normalized) {
      await this.repo.applyMovementAtomic({
        partId: item.partId,
        type: 'IN',
        quantity: item.quantity,
        reason,
        createdBy: actorId,
        orderId,
      });
      await this.cache.del(`inventory:part:${item.partId}`);
    }
    await this.cache.delByPrefix('inventory:parts:list:');
    logJson('warn', 'inventory_parts_compensated', {
      orderId,
      count: normalized.length,
      reason,
    });
  }
}
