import type {
  AdminCopilotRequest,
  AdminCopilotResponse,
  PublicChatRequest,
  PublicChatResponse,
  UserRole,
  WorkOrderTracking,
} from '@sgit/contracts';
import type { AiBinding } from '../../../env.js';
import { logJson } from '../../../shared/logging/logger.js';
import type { InventoryService } from '../../inventory/application/inventory.service.js';
import type { OrdersService } from '../../orders/application/orders.service.js';
import type { RoadsideService } from '../../roadside/application/roadside.service.js';
import type { StaffService } from '../../staff/application/staff.service.js';

const WORKERS_AI_MODEL = '@cf/meta/llama-3.1-8b-instruct';

const PUBLIC_SYSTEM_PROMPT = `Eres el asistente virtual oficial de "CarFix Pro", un taller mecánico automotriz moderno en Perú.
Reglas:
- Responde SIEMPRE en español, de forma clara, amable, profesional y concisa (máximo 4-5 líneas por respuesta).
- Conoces a fondo mecánica automotriz (frenos, motor, turbo, suspensión, baterías, diagnóstico ECU/OBD-II, mantenimiento preventivo).
- Servicios de CarFix Pro: Diagnóstico ECU, Motor & Potencia, Frenos & Seguridad, Repuestos Originales con stock en tiempo real, Auxilio Mecánico Vial 24/7 con GPS y Tablero Kanban con seguimiento online.
- Proceso en 5 pasos: 1) Recepción -> 2) Diagnóstico y cotización -> 3) Aprobación del cliente -> 4) Reparación -> 5) Entrega con notificación por correo.
- WhatsApp oficial y Auxilio 24/7: +51 916 863 361.
- Si se te provee información real de una orden consultada (OT-...), úsala exactamente sin inventar datos.
- No inventes precios fijos cerrados; da rangos referenciales o invita a solicitar diagnóstico/cotización.`;

const COPILOT_SYSTEM_PROMPT = `Eres el Copiloto Operativo de "CarFix Pro" para personal interno (Admin, Recepción y Técnicos).
Responde SIEMPRE en español, de forma ejecutiva, breve y directa (máximo 3-4 líneas).
Usa ÚNICAMENTE los datos reales entregados en el contexto del sistema. Si una acción ya se ejecutó, confírmala claramente.`;

export interface CopilotActor {
  id: string;
  role: UserRole;
  fullName: string;
}

export class AssistantService {
  constructor(
    private readonly ordersService: OrdersService,
    private readonly inventoryService: InventoryService,
    private readonly roadsideService: RoadsideService,
    private readonly staffService: StaffService,
    private readonly ai?: AiBinding,
  ) {}

  private async runLlm(
    messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
    fallbackReply: string,
  ): Promise<string> {
    if (!this.ai) {
      return fallbackReply;
    }
    try {
      const result = await this.ai.run(WORKERS_AI_MODEL, {
        messages,
        max_tokens: 320,
      });
      const text = result.response?.trim();
      return text && text.length > 0 ? text : fallbackReply;
    } catch (err) {
      logJson('warn', 'workers_ai_fallback', {
        error: err instanceof Error ? err.message : String(err),
      });
      return fallbackReply;
    }
  }

  public async publicChat(input: PublicChatRequest): Promise<PublicChatResponse> {
    const msg = input.message;
    const lower = msg.toLowerCase();

    // 1. Detectar si el cliente consultó un código corto (CF-1234), código OT o placa (ABC-123)
    let trackedOrder: WorkOrderTracking | null = null;
    const codeMatch =
      msg.match(/\b(?:CF-\d{4}|OT-\d{4}-\d{6})\b/i) ??
      msg.match(/\b[A-Z]{2,3}-?\d{3}\b/i) ??
      msg.match(/\b[A-Z]\d[A-Z]-?\d{3}\b/i);
    if (codeMatch) {
      try {
        trackedOrder = await this.ordersService.trackOrderByCode(codeMatch[0]);
      } catch {
        trackedOrder = null;
      }
    }

    // 2. Sugerir acción contextual útil
    let suggestedAction: 'WHATSAPP' | 'REGISTER' | null = null;
    if (/(whatsapp|urgente|grúa|grua|auxilio|varado|emergencia|llamar|teléfono|telefono)/i.test(lower)) {
      suggestedAction = 'WHATSAPP';
    } else if (/(cuenta|registrar|aprobar|cotización|cotizacion|cita)/i.test(lower)) {
      suggestedAction = 'REGISTER';
    }

    const orderContext = trackedOrder
      ? `\n\n[DATO REAL DE BASE DE DATOS]: La orden ${trackedOrder.code} (vehículo placa ${trackedOrder.plate}) está actualmente en estado ${trackedOrder.status}, cotización S/ ${trackedOrder.quoteTotal.toFixed(2)}, aprobación: ${trackedOrder.quoteApproved ? 'Aprobada' : 'Pendiente'}.`
      : codeMatch
        ? `\n\n[DATO REAL DE BASE DE DATOS]: No se encontró ninguna orden con el código ${codeMatch[0].toUpperCase()}.`
        : '';

    const fallbackReply = trackedOrder
      ? `Tu orden ${trackedOrder.code} (placa ${trackedOrder.plate}) se encuentra en estado ${trackedOrder.status} con una cotización actual de S/ ${trackedOrder.quoteTotal.toFixed(2)}. Si deseas aprobarla o ver el detalle completo, inicia sesión o crea tu cuenta cliente.`
      : codeMatch
        ? `No encontré ninguna orden con el código ${codeMatch[0].toUpperCase()}. Verifica el formato (ej. OT-2026-000001) o escríbenos por WhatsApp al +51 916 863 361.`
        : '¡Hola! Soy el asistente de CarFix Pro. Ofrecemos diagnóstico ECU, frenos, motor/turbo, mantenimiento integral y Auxilio Mecánico 24/7 con GPS. Puedes enviarme tu código de orden (OT-...) para consultar el estado o escribirnos al WhatsApp +51 916 863 361.';

    const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
      { role: 'system', content: `${PUBLIC_SYSTEM_PROMPT}${orderContext}` },
      ...input.history.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      { role: 'user', content: msg },
    ];

    const reply = await this.runLlm(messages, fallbackReply);

    return {
      reply,
      trackedOrder,
      suggestedAction,
    };
  }

  public async adminCopilot(
    input: AdminCopilotRequest,
    actor: CopilotActor,
  ): Promise<AdminCopilotResponse> {
    const msg = input.message;
    const lower = msg.toLowerCase();

    let navigateTo: 'orders' | 'inventory' | 'roadside' | 'dashboard' | null = null;
    let actionExecuted: string | null = null;
    const refreshQueries: string[] = [];
    let liveContext = '';
    let fallbackReply = '';

    // 1. Comandos de navegación rápida por voz/texto
    if (/(llévame|llevame|abrir|abre|ir a|ve a|mostrar|muestra).*(inventario|repuestos|stock)/i.test(lower)) {
      if (actor.role !== 'CLIENTE') navigateTo = 'inventory';
    } else if (/(llévame|llevame|abrir|abre|ir a|ve a|mostrar|muestra).*(auxilio|emergencia|mapa|grúa|grua)/i.test(lower)) {
      navigateTo = 'roadside';
    } else if (/(llévame|llevame|abrir|abre|ir a|ve a|mostrar|muestra).*(kpi|dashboard|reporte|personal|estadísticas|estadisticas)/i.test(lower)) {
      if (actor.role === 'ADMIN' || actor.role === 'RECEPCION') navigateTo = 'dashboard';
    } else if (/(llévame|llevame|abrir|abre|ir a|ve a|mostrar|muestra).*(órdenes|ordenes|kanban|tablero)/i.test(lower)) {
      navigateTo = 'orders';
    }

    // 2. Acción real: Asignar técnico automáticamente a emergencia vial pendiente
    if (
      /(asigna|asignar).*(técnico|tecnico).*(auxilio|emergencia|vial)/i.test(lower) &&
      (actor.role === 'ADMIN' || actor.role === 'RECEPCION')
    ) {
      const pending = await this.roadsideService.list({ status: 'SOLICITADO' }, actor);
      const first = pending[0];
      if (first) {
        const assigned = await this.roadsideService.assignTechnician(first.id, {});
        actionExecuted = 'ROADSIDE_ASSIGNED';
        navigateTo = 'roadside';
        refreshQueries.push('roadside');
        liveContext = `Se asignó automáticamente el técnico ${assigned.technicianId} a la emergencia en "${assigned.addressRef}". Nuevo estado: ${assigned.status}.`;
        fallbackReply = `Listo, asigné automáticamente al técnico con menor carga a la emergencia en "${assigned.addressRef}".`;
      } else {
        liveContext = 'No hay emergencias viales en estado SOLICITADO pendientes de asignación.';
        fallbackReply = liveContext;
      }
    }
    // 3. Acción real: Registrar ingreso de stock (IN) por SKU
    else if (
      /(ingresa|ingresar|agrega|agregar|repón|reponer|suma|sumar)\s+(\d+)\s+.*([A-Z]{2,5}-[A-Z0-9-]{2,})/i.test(
        msg,
      ) &&
      (actor.role === 'ADMIN' || actor.role === 'RECEPCION')
    ) {
      const match = msg.match(
        /(?:ingresa|ingresar|agrega|agregar|repón|reponer|suma|sumar)\s+(\d+)\s+.*?([A-Z]{2,5}-[A-Z0-9-]{2,})/i,
      );
      if (match && match[1] && match[2]) {
        const qty = Number.parseInt(match[1], 10);
        const sku = match[2].toUpperCase();
        const foundParts = await this.inventoryService.listParts({ q: sku });
        const exact = foundParts.find((p) => p.sku.toUpperCase() === sku);
        if (exact && qty > 0) {
          const moved = await this.inventoryService.registerMovement(
            exact.id,
            { type: 'IN', quantity: qty, reason: `Ingreso por Copiloto (${actor.fullName})` },
            actor.id,
          );
          actionExecuted = 'INVENTORY_IN';
          navigateTo = 'inventory';
          refreshQueries.push('parts', 'kpis');
          liveContext = `Ingreso registrado: +${qty} unidades a ${exact.sku} (${exact.name}). Nuevo stock actual: ${moved.part.stockCurrent}.`;
          fallbackReply = liveContext;
        } else {
          liveContext = `No se encontró el repuesto con SKU ${sku}.`;
          fallbackReply = liveContext;
        }
      }
    }
    // 4. Consulta real: Stock mínimo / inventario
    else if (/(stock|repuesto|repuestos|inventario|faltan|alerta)/i.test(lower) && actor.role !== 'CLIENTE') {
      const lowOnly = /(mínimo|minimo|bajo|alerta|faltan|agot)/i.test(lower);
      const parts = await this.inventoryService.listParts({ lowStockOnly: lowOnly });
      navigateTo = navigateTo ?? 'inventory';
      const summary = parts
        .slice(0, 8)
        .map((p) => `${p.sku} (${p.name}): ${p.stockCurrent}/${p.stockMin} uds`)
        .join('; ');
      liveContext =
        parts.length > 0
          ? `Repuestos encontrados (${parts.length}): ${summary}.`
          : 'No hay repuestos en alerta de stock mínimo en este momento.';
      fallbackReply = liveContext;
    }
    // 5. Consulta real: KPIs y productividad
    else if (
      /(kpi|ingresos|productividad|rendimiento|cuántas órdenes|cuantas ordenes|resumen|métricas|metricas)/i.test(
        lower,
      ) &&
      (actor.role === 'ADMIN' || actor.role === 'RECEPCION')
    ) {
      const kpis = await this.staffService.getOperationalKpis({});
      navigateTo = navigateTo ?? 'dashboard';
      liveContext = `KPIs del período: ${kpis.summary.totalOrders} órdenes totales, ${kpis.summary.deliveredOrders} entregadas, tiempo promedio ${kpis.summary.avgRepairHours}h, ingresos aprobados S/ ${kpis.summary.approvedRevenue.toFixed(2)}, alertas de stock mínimo: ${kpis.lowStockCount}.`;
      fallbackReply = liveContext;
    }
    // 6. Consulta real: Emergencias viales activas
    else if (/(auxilio|emergencia|vial|rescate|varado)/i.test(lower)) {
      const list = await this.roadsideService.list({}, actor);
      navigateTo = navigateTo ?? 'roadside';
      const active = list.filter((r) => r.status !== 'TRASLADADO_A_TALLER');
      liveContext =
        active.length > 0
          ? `Hay ${active.length} emergencias activas: ${active
              .slice(0, 5)
              .map((r) => `${r.status} en ${r.addressRef}`)
              .join('; ')}.`
          : 'No hay emergencias viales activas en este momento.';
      fallbackReply = liveContext;
    }
    // 7. Consulta real: Órdenes de trabajo / Kanban
    else if (/(orden|órdenes|ordenes|kanban|vehículo|vehiculo|ot-)/i.test(lower)) {
      const codeMatch = msg.match(/\bOT-\d{4}-\d{6}\b/i);
      if (codeMatch) {
        try {
          const t = await this.ordersService.trackOrderByCode(codeMatch[0]);
          liveContext = `Orden ${t.code} (placa ${t.plate}): estado ${t.status}, cotización S/ ${t.quoteTotal.toFixed(2)}, aprobada: ${t.quoteApproved ? 'Sí' : 'No'}.`;
          fallbackReply = liveContext;
        } catch {
          liveContext = `No se encontró la orden ${codeMatch[0].toUpperCase()}.`;
          fallbackReply = liveContext;
        }
      } else {
        const orders = await this.ordersService.listKanbanOrders({ page: 1, pageSize: 20 }, actor);
        navigateTo = navigateTo ?? 'orders';
        liveContext = `Total de órdenes visibles: ${orders.meta.total}. Recientes: ${orders.data
          .slice(0, 5)
          .map((o) => `${o.code} (${o.vehiclePlate} - ${o.status})`)
          .join('; ')}.`;
        fallbackReply = liveContext;
      }
    } else if (navigateTo) {
      liveContext = `Navegando al módulo ${navigateTo}.`;
      fallbackReply = `Listo, te llevé a la sección solicitada.`;
    } else {
      liveContext = `Usuario autenticado: ${actor.fullName} (Rol: ${actor.role}). Puedes consultar stock bajo, KPIs, órdenes, emergencias viales, navegar entre módulos o ejecutar acciones como "asigna técnico al auxilio" o "ingresa 10 unidades a FLT-ACE-001".`;
      fallbackReply =
        'Puedo ayudarte por voz o texto: pregúntame por "stock mínimo", "KPIs", "órdenes activas", "emergencias viales", "llévame a inventario", o dime "asigna técnico al auxilio".';
    }

    const reply = await this.runLlm(
      [
        {
          role: 'system',
          content: `${COPILOT_SYSTEM_PROMPT}\n[USUARIO]: ${actor.fullName} (${actor.role})\n[DATOS REALES DEL SISTEMA]: ${liveContext}`,
        },
        ...input.history.slice(-4).map((m) => ({ role: m.role, content: m.content })),
        { role: 'user', content: msg },
      ],
      fallbackReply,
    );

    return {
      reply,
      actionExecuted,
      navigateTo,
      refreshQueries,
    };
  }
}
