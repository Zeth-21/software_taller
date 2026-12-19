import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  doublePrecision,
  index,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

// ============================================================
// PostgreSQL ENUMs
// ============================================================

export const userRoleEnum = pgEnum('user_role', ['ADMIN', 'RECEPCION', 'TECNICO', 'CLIENTE']);

export const workOrderStatusEnum = pgEnum('work_order_status', [
  'RECEPCION',
  'DIAGNOSTICO',
  'PENDIENTE_APROBACION',
  'EN_REPARACION',
  'LISTO_PARA_ENTREGA',
  'ENTREGADO',
  'CANCELADA_SIN_REPARACION',
]);

export const movementTypeEnum = pgEnum('movement_type', ['IN', 'OUT']);

export const roadsideStatusEnum = pgEnum('roadside_status', [
  'SOLICITADO',
  'ASIGNADO',
  'EN_CAMINO',
  'TRASLADADO_A_TALLER',
]);

// ============================================================
// 1. users (Módulo: staff)
// ============================================================
export const users = pgTable(
  'users',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    email: varchar('email', { length: 255 }).notNull(),
    passwordHash: text('password_hash').notNull(),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    role: userRoleEnum('role').notNull(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idx_users_email').on(table.email),
    index('idx_users_role_active').on(table.role, table.isActive),
  ],
);

// ============================================================
// 2. customers (Módulo: orders)
// ============================================================
export const customers = pgTable(
  'customers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    fullName: varchar('full_name', { length: 120 }).notNull(),
    phone: varchar('phone', { length: 30 }).notNull(),
    email: varchar('email', { length: 255 }).notNull(),
    documentNumber: varchar('document_number', { length: 30 }).notNull(),
  },
  (table) => [
    uniqueIndex('idx_customers_document').on(table.documentNumber),
    uniqueIndex('idx_customers_user_id').on(table.userId),
    index('idx_customers_email').on(table.email),
  ],
);

// ============================================================
// 3. vehicles (Módulo: orders)
// ============================================================
export const vehicles = pgTable(
  'vehicles',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    plate: varchar('plate', { length: 20 }).notNull(),
    brand: varchar('brand', { length: 60 }).notNull(),
    model: varchar('model', { length: 60 }).notNull(),
    year: integer('year').notNull(),
  },
  (table) => [
    uniqueIndex('idx_vehicles_plate').on(table.plate),
    index('idx_vehicles_customer').on(table.customerId),
    check('chk_vehicles_year', sql`${table.year} BETWEEN 1950 AND 2100`),
  ],
);

// ============================================================
// 4. work_orders (Módulo: orders)
// ============================================================
export const workOrders = pgTable(
  'work_orders',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 32 }).notNull(),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'restrict' }),
    technicianId: uuid('technician_id').references(() => users.id, { onDelete: 'set null' }),
    status: workOrderStatusEnum('status').notNull().default('RECEPCION'),
    problemDescription: text('problem_description').notNull(),
    diagnosisNotes: text('diagnosis_notes'),
    quoteTotal: numeric('quote_total', { precision: 12, scale: 2 }).notNull().default('0.00'),
    quoteApproved: boolean('quote_approved').notNull().default(false),
    photos: jsonb('photos').$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
    closedAt: timestamp('closed_at', { withTimezone: true }),
  },
  (table) => [
    uniqueIndex('idx_work_orders_code').on(table.code),
    index('idx_work_orders_status_tech').on(table.status, table.technicianId),
    index('idx_work_orders_vehicle_created').on(table.vehicleId, table.createdAt),
    index('idx_work_orders_created_closed').on(table.createdAt, table.closedAt),
    check('chk_work_orders_quote_total', sql`${table.quoteTotal} >= 0`),
  ],
);

// ============================================================
// 5. parts (Módulo: inventory)
// ============================================================
export const parts = pgTable(
  'parts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sku: varchar('sku', { length: 64 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    brand: varchar('brand', { length: 80 }).notNull(),
    stockCurrent: integer('stock_current').notNull().default(0),
    stockMin: integer('stock_min').notNull().default(0),
    unitPrice: numeric('unit_price', { precision: 12, scale: 2 }).notNull().default('0.00'),
    supplier: varchar('supplier', { length: 120 }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idx_parts_sku').on(table.sku),
    index('idx_parts_low_stock')
      .on(table.stockCurrent)
      .where(sql`${table.stockCurrent} <= ${table.stockMin}`),
    check('chk_parts_stock_current', sql`${table.stockCurrent} >= 0`),
    check('chk_parts_stock_min', sql`${table.stockMin} >= 0`),
    check('chk_parts_unit_price', sql`${table.unitPrice} >= 0`),
  ],
);

// ============================================================
// 6. order_parts (Módulo: orders)
// ============================================================
export const orderParts = pgTable(
  'order_parts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => workOrders.id, { onDelete: 'cascade' }),
    partId: uuid('part_id')
      .notNull()
      .references(() => parts.id, { onDelete: 'restrict' }),
    quantity: integer('quantity').notNull(),
    unitPriceSnapshot: numeric('unit_price_snapshot', { precision: 12, scale: 2 }).notNull(),
  },
  (table) => [
    uniqueIndex('idx_order_parts_order_part').on(table.orderId, table.partId),
    check('chk_order_parts_quantity', sql`${table.quantity} > 0`),
    check('chk_order_parts_price', sql`${table.unitPriceSnapshot} >= 0`),
  ],
);

// ============================================================
// 7. inventory_movements (Módulo: inventory)
// ============================================================
export const inventoryMovements = pgTable(
  'inventory_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    partId: uuid('part_id')
      .notNull()
      .references(() => parts.id, { onDelete: 'restrict' }),
    orderId: uuid('order_id').references(() => workOrders.id, { onDelete: 'set null' }),
    type: movementTypeEnum('type').notNull(),
    quantity: integer('quantity').notNull(),
    reason: text('reason').notNull(),
    createdBy: uuid('created_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_inv_mov_part_created').on(table.partId, table.createdAt),
    index('idx_inv_mov_order').on(table.orderId),
    check('chk_inv_mov_quantity', sql`${table.quantity} > 0`),
  ],
);

// ============================================================
// 8. roadside_requests (Módulo: roadside)
// ============================================================
export const roadsideRequests = pgTable(
  'roadside_requests',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    customerId: uuid('customer_id')
      .notNull()
      .references(() => customers.id, { onDelete: 'restrict' }),
    vehicleId: uuid('vehicle_id')
      .notNull()
      .references(() => vehicles.id, { onDelete: 'restrict' }),
    technicianId: uuid('technician_id').references(() => users.id, { onDelete: 'set null' }),
    lat: doublePrecision('lat').notNull(),
    lng: doublePrecision('lng').notNull(),
    addressRef: text('address_ref').notNull(),
    status: roadsideStatusEnum('status').notNull().default('SOLICITADO'),
    workOrderId: uuid('work_order_id').references(() => workOrders.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_roadside_status_created').on(table.status, table.createdAt),
    index('idx_roadside_tech_status').on(table.technicianId, table.status),
    index('idx_roadside_customer_created').on(table.customerId, table.createdAt),
    uniqueIndex('idx_roadside_work_order').on(table.workOrderId),
    check('chk_roadside_lat', sql`${table.lat} BETWEEN -90 AND 90`),
    check('chk_roadside_lng', sql`${table.lng} BETWEEN -180 AND 180`),
  ],
);

// ============================================================
// 9. order_status_history (Módulo: orders)
// ============================================================
export const orderStatusHistory = pgTable(
  'order_status_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    orderId: uuid('order_id')
      .notNull()
      .references(() => workOrders.id, { onDelete: 'cascade' }),
    previousStatus: workOrderStatusEnum('previous_status'),
    newStatus: workOrderStatusEnum('new_status').notNull(),
    changedBy: uuid('changed_by')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    notes: text('notes'),
    changedAt: timestamp('changed_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_order_history_order_changed').on(table.orderId, table.changedAt)],
);
