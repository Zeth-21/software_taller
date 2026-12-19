import type {
  CreatePartRequest,
  InventoryMovement,
  ListPartsQuery,
  MovementType,
  OrderPartAllocation,
  Part,
  UpdatePartRequest,
} from '@sgit/contracts';

export interface ReservedPartResult {
  partId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPriceSnapshot: number;
  stockCurrent: number;
  stockMin: number;
}

export interface InventoryRepositoryPort {
  listParts(query: ListPartsQuery): Promise<Part[]>;
  findPartById(id: string): Promise<Part | null>;
  findPartBySku(sku: string): Promise<Part | null>;
  createPart(input: CreatePartRequest): Promise<Part>;
  updatePart(id: string, patch: UpdatePartRequest): Promise<Part | null>;
  deletePart(id: string): Promise<'deleted' | 'not_found' | 'in_use'>;
  listMovements(partId: string): Promise<InventoryMovement[]>;
  applyMovementAtomic(params: {
    partId: string;
    type: MovementType;
    quantity: number;
    reason: string;
    createdBy: string;
    orderId?: string | null;
  }): Promise<{ part: Part; movement: InventoryMovement }>;
  reservePartsBatchAtomic(params: {
    orderId: string;
    items: readonly OrderPartAllocation[];
    actorId: string;
  }): Promise<ReservedPartResult[]>;
}

/**
 * Puerto inter-módulo expuesto por `inventory` para que `orders` descuente stock
 * atómicamente sin acceder jamás a las tablas `parts` ni `inventory_movements`.
 */
export interface InventoryStockPort {
  reservePartsForOrder(
    orderId: string,
    items: readonly OrderPartAllocation[],
    actorId: string,
  ): Promise<ReservedPartResult[]>;
  releasePartsForOrder(
    orderId: string,
    items: readonly OrderPartAllocation[],
    actorId: string,
    reason: string,
  ): Promise<void>;
}
