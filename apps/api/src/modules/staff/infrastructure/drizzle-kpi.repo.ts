import type { OperationalKpis, WorkOrderStatus } from '@sgit/contracts';
import { and, type Database, desc, eq, gte, inArray, inventoryMovements, lte, parts, sql, users, workOrders } from '@sgit/db';
import type { KpiRepositoryPort } from '../application/ports.js';

const ALL_STATUSES: readonly WorkOrderStatus[] = [
  'RECEPCION',
  'DIAGNOSTICO',
  'PENDIENTE_APROBACION',
  'EN_REPARACION',
  'LISTO_PARA_ENTREGA',
  'ENTREGADO',
  'CANCELADA_SIN_REPARACION',
];

export class DrizzleKpiRepository implements KpiRepositoryPort {
  constructor(private readonly readDb: Database) {}

  public async getOperationalKpis(from: string, to: string): Promise<OperationalKpis> {
    const fromDate = new Date(`${from}T00:00:00.000Z`);
    const toDate = new Date(`${to}T23:59:59.999Z`);

    const statusRows = await this.readDb
      .select({
        status: workOrders.status,
        count: sql<number>`count(*)::int`,
      })
      .from(workOrders)
      .where(and(gte(workOrders.createdAt, fromDate), lte(workOrders.createdAt, toDate)))
      .groupBy(workOrders.status);

    const ordersByStatus = Object.fromEntries(
      ALL_STATUSES.map((s) => [s, 0]),
    ) as Record<WorkOrderStatus, number>;
    for (const row of statusRows) {
      ordersByStatus[row.status] = row.count;
    }

    const [summaryRow] = await this.readDb
      .select({
        totalOrders: sql<number>`count(*)::int`,
        deliveredOrders: sql<number>`count(*) FILTER (WHERE ${workOrders.status} = 'ENTREGADO')::int`,
        cancelledOrders: sql<number>`count(*) FILTER (WHERE ${workOrders.status} = 'CANCELADA_SIN_REPARACION')::int`,
        avgRepairHours: sql<number>`COALESCE(AVG(EXTRACT(EPOCH FROM (${workOrders.closedAt} - ${workOrders.createdAt})) / 3600.0) FILTER (WHERE ${workOrders.status} = 'ENTREGADO' AND ${workOrders.closedAt} IS NOT NULL), 0)::float8`,
        approvedRevenue: sql<number>`COALESCE(SUM(${workOrders.quoteTotal}) FILTER (WHERE ${workOrders.quoteApproved} = true), 0)::float8`,
      })
      .from(workOrders)
      .where(and(gte(workOrders.createdAt, fromDate), lte(workOrders.createdAt, toDate)));

    const [lowStockRow] = await this.readDb
      .select({ count: sql<number>`count(*)::int` })
      .from(parts)
      .where(sql`${parts.stockCurrent} <= ${parts.stockMin}`);

    const topPartsRows = await this.readDb
      .select({
        partId: parts.id,
        sku: parts.sku,
        name: parts.name,
        totalOut: sql<number>`COALESCE(SUM(${inventoryMovements.quantity}), 0)::int`,
      })
      .from(inventoryMovements)
      .innerJoin(parts, eq(inventoryMovements.partId, parts.id))
      .where(
        and(
          eq(inventoryMovements.type, 'OUT'),
          gte(inventoryMovements.createdAt, fromDate),
          lte(inventoryMovements.createdAt, toDate),
        ),
      )
      .groupBy(parts.id, parts.sku, parts.name)
      .orderBy(desc(sql`SUM(${inventoryMovements.quantity})`))
      .limit(10);

    const techs = await this.readDb
      .select({ id: users.id, fullName: users.fullName })
      .from(users)
      .where(eq(users.role, 'TECNICO'));

    const deliveredByTech = await this.readDb
      .select({
        technicianId: workOrders.technicianId,
        deliveredCount: sql<number>`count(*)::int`,
        avgRepairHours: sql<number>`COALESCE(AVG(EXTRACT(EPOCH FROM (${workOrders.closedAt} - ${workOrders.createdAt})) / 3600.0), 0)::float8`,
      })
      .from(workOrders)
      .where(
        and(
          eq(workOrders.status, 'ENTREGADO'),
          gte(workOrders.createdAt, fromDate),
          lte(workOrders.createdAt, toDate),
        ),
      )
      .groupBy(workOrders.technicianId);

    const activeByTech = await this.readDb
      .select({
        technicianId: workOrders.technicianId,
        activeCount: sql<number>`count(*)::int`,
      })
      .from(workOrders)
      .where(inArray(workOrders.status, ['RECEPCION', 'DIAGNOSTICO', 'EN_REPARACION']))
      .groupBy(workOrders.technicianId);

    const deliveredMap = new Map(deliveredByTech.map((r) => [r.technicianId, r]));
    const activeMap = new Map(activeByTech.map((r) => [r.technicianId, r.activeCount]));

    return {
      period: { from, to },
      ordersByStatus,
      summary: {
        totalOrders: summaryRow?.totalOrders ?? 0,
        deliveredOrders: summaryRow?.deliveredOrders ?? 0,
        cancelledOrders: summaryRow?.cancelledOrders ?? 0,
        avgRepairHours: Number((summaryRow?.avgRepairHours ?? 0).toFixed(2)),
        approvedRevenue: Number((summaryRow?.approvedRevenue ?? 0).toFixed(2)),
      },
      lowStockCount: lowStockRow?.count ?? 0,
      topConsumedParts: topPartsRows,
      technicianProductivity: techs.map((t) => {
        const d = deliveredMap.get(t.id);
        return {
          technicianId: t.id,
          fullName: t.fullName,
          deliveredCount: d?.deliveredCount ?? 0,
          activeCount: activeMap.get(t.id) ?? 0,
          avgRepairHours: Number((d?.avgRepairHours ?? 0).toFixed(2)),
        };
      }),
    };
  }
}
