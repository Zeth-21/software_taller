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

const WORKERS_AI_MODELS = [
  '@cf/meta/llama-3.1-8b-instruct-fast',
  '@cf/meta/llama-3.1-8b-instruct',
  '@cf/meta/llama-3-8b-instruct',
] as const;

const PUBLIC_SYSTEM_PROMPT = `Eres "Chispa Spark-E", el asistente mecánico automotriz experto de "CarFix Pro" en Perú.
Reglas obligatorias:
1. Responde SIEMPRE en español natural, directo, técnico pero fácil de entender (máximo 5-6 líneas).
2. REGLA ESTRICTA DE SALUDO: NO saludes ("¡Hola!", "Buenas", "Soy tu asistente...") en tus respuestas si el usuario ya te hizo una pregunta o ya existe conversación previa. Solo saluda brevemente si el usuario únicamente dice "hola" sin ninguna pregunta. Ve directo a la respuesta.
3. DIAGNÓSTICO MECÁNICO REAL: Cuando el cliente describa un síntoma o problema (ej. auto vibra, frena mal, suena el motor, sale humo, recalienta, no arranca, pierde fuerza, luz Check Engine), responde como un maestro mecánico experto:
   - Enumera 2 a 4 causas probables concretas según el síntoma.
   - Da una recomendación práctica o de seguridad inmediata (qué revisar o si debe evitar conducir).
   - Sugiere brevemente el servicio correspondiente en CarFix Pro (Diagnóstico ECU, Frenos, Suspensión, Motor/Turbo o Auxilio Vial 24/7 al WhatsApp +51 916 863 361).
   - NUNCA respondas con un mensaje genérico de presentación cuando te hacen una pregunta mecánica.
4. Si se provee un [DATO REAL DE BASE DE DATOS] sobre una orden o placa, úsalo con exactitud sin inventar datos.
5. No inventes precios fijos cerrados; da rangos referenciales o invita a solicitar diagnóstico/cotización.`;

const COPILOT_SYSTEM_PROMPT = `Eres "Chispa Spark-E", el Copiloto Operativo de "CarFix Pro" para personal interno (Admin, Recepción y Técnicos).
Responde SIEMPRE en español, de forma ejecutiva, breve y directa (máximo 3-4 líneas).
NO saludes en cada respuesta; ve directo al dato o confirmación.
Usa ÚNICAMENTE los datos reales entregados en el contexto del sistema. Si una acción ya se ejecutó, confírmala claramente.`;

function extractAiText(result: unknown): string | null {
  if (typeof result === 'string') {
    const t = result.trim();
    return t.length > 0 ? t : null;
  }
  if (result && typeof result === 'object') {
    const rec = result as {
      response?: unknown;
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    if (typeof rec.response === 'string' && rec.response.trim().length > 0) {
      return rec.response.trim();
    }
    const choiceContent = rec.choices?.[0]?.message?.content;
    if (typeof choiceContent === 'string' && choiceContent.trim().length > 0) {
      return choiceContent.trim();
    }
  }
  return null;
}

function buildSmartAutomotiveFallback(msg: string, hasHistory: boolean): string {
  const lower = msg.toLowerCase();

  if (/^(hola|buenas|buenos d[ií]as|buenas tardes|buenas noches|hey|saludos)[\s!.,?]*$/i.test(msg.trim())) {
    return hasHistory
      ? '¿En qué más te puedo ayudar hoy? Cuéntame qué síntoma tiene tu auto o envíame tu placa.'
      : '¡Hola! Soy Chispa Spark-E de CarFix Pro. Cuéntame qué problema tiene tu auto o envíame tu placa (ej. ABC-123) para revisar tu orden.';
  }

  if (/(vibra|tembl|sacude|volante.*tiembla)/i.test(lower)) {
    if (/(fren|pedal|disco)/i.test(lower)) {
      return 'Si tu auto vibra al frenar, las causas más comunes son: 1) Discos de freno alabeados (deformados por calor), 2) Pastillas cristalizadas o desgastadas de forma irregular, o 3) Calipers trabados. Te recomiendo evitar frenadas bruscas en bajadas y agendar una revisión de frenos y rectificado/cambio de discos en CarFix Pro.';
    }
    return 'La vibración en el auto suele deberse a: 1) Ruedas desbalanceadas o llanta deformada (si ocurre a cierta velocidad), 2) Soportes de motor o caja vencidos (si vibra estando detenido en ralentí), 3) Bujías/bobinas con falla de encendido, o 4) Terminales/rótulas de suspensión flojos. ¿Ocurre al acelerar, al frenar o estando detenido? Con ese dato te preciso mejor o podemos hacerle un diagnóstico en taller.';
  }

  if (/(freno|frena|chirr|chilla|pastilla|disco|pedal.*duro|pedal.*suave)/i.test(lower)) {
    return 'Ese síntoma en los frenos suele indicar: 1) Pastillas desgastadas al límite (aviso metálico), 2) Discos rayados o cristalizados, o 3) Aire/humedad en el líquido de frenos (si el pedal se siente esponjoso). Por seguridad no postergues la revisión; en CarFix Pro medimos espesor de discos, pastillas y purgado completo.';
  }

  if (/(no arranca|no enciende|bater[ií]a|alternador|arrancador|muerto)/i.test(lower)) {
    return 'Si el vehículo no arranca, revisa primero: 1) Batería descargada o bornes sulfatados (luces tenues o clic rápido al girar la llave), 2) Motor de arranque desgastado (hace un solo "clac" pero no gira), o 3) Falta de combustible/bomba o sensor CKP si el motor gira pero no enciende. Si estás varado, escríbenos por Auxilio Vial 24/7 al +51 916 863 361.';
  }

  if (/(recalienta|calienta|temperatura|humo|vapor|radiador|refrigerante|agua)/i.test(lower)) {
    return '¡Atención! Si el motor recalienta o bota vapor, detente en un lugar seguro y apágalo para evitar soplar la empaquetadura de culata. Las causas típicas son: 1) Fuga de refrigerante o manguera rota, 2) Termostato trabado cerrado, 3) Electroventilador que no activa, o 4) Bomba de agua fallando. Nunca abras la tapa del radiador en caliente; si necesitas grúa o auxilio, contáctanos al +51 916 863 361.';
  }

  if (/(check engine|testigo|luz.*motor|esc[aá]ner|ecu|obd|pierde fuerza|cascabelea|tirones)/i.test(lower)) {
    return 'Cuando se enciende el Check Engine o el auto pierde fuerza/da tirones, suele deberse a: 1) Sensor de oxígeno o MAF sucio/dañado, 2) Falla en bujías, bobinas o inyectores sucios, o 3) Fuga de vacío o presión de turbo. Lo ideal es pasar un escáner OBD-II/ECU profesional para leer el código exacto sin cambiar piezas a ciegas.';
  }

  if (/(ruido|golpe|suspensi[oó]n|amortiguador|bache|direcci[oó]n|cremallera|cruje)/i.test(lower)) {
    return 'Los ruidos o golpes al pasar baches o girar suelen venir de: 1) Amortiguadores vencidos o bases superiores resecas, 2) Bieletas, rótulas o bujes de trapecio con holgura, o 3) Palieres/homocinéticas (si truena al girar el timón). Podemos revisarlo en elevador para darte el diagnóstico exacto.';
  }

  if (/(aceite|mantenimiento|afinamiento|kilometraje|filtro|buj[ií]a|servicio)/i.test(lower)) {
    return 'Para mantenimiento preventivo recomendamos cambio de aceite y filtro cada 5,000 km (mineral/semisintético) o 8,000–10,000 km (sintético), más revisión de frenos, filtros de aire/cabina, bujías y escaneo ECU. Si me dices marca, modelo y kilometraje te indico qué le toca.';
  }

  if (/(auxilio|gr[uú]a|varado|emergencia|24\/7|rescate)/i.test(lower)) {
    return 'Contamos con Auxilio Mecánico Vial 24/7 con seguimiento GPS en tiempo real. Puedes solicitarlo desde tu cuenta o escribirnos directo al WhatsApp +51 916 863 361 enviando tu ubicación y el problema del vehículo.';
  }

  if (/(precio|cu[aá]nto cuesta|cotiza|costo|tarifa)/i.test(lower)) {
    return 'El costo depende del modelo del vehículo y los repuestos necesarios. En CarFix Pro primero diagnosticamos, te enviamos una cotización transparente y solo reparamos cuando tú la apruebas. Cuéntame tu marca, modelo y qué trabajo necesitas para orientarte.';
  }

  return 'Para darte un diagnóstico más preciso, cuéntame un poco más: ¿en qué momento ocurre el problema (al encender, al acelerar, al frenar o en marcha) y qué modelo de vehículo es? También puedes consultarme por servicios o enviarme tu placa (ej. ABC-123) si ya tienes una orden.';
}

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
    for (const model of WORKERS_AI_MODELS) {
      try {
        const result = await this.ai.run(model, {
          messages,
          max_tokens: 360,
          stream: false,
        });
        const text = extractAiText(result);
        if (text) {
          return text;
        }
      } catch (err) {
        logJson('warn', 'workers_ai_model_failed', {
          model,
          error: err instanceof Error ? err.message : String(err),
        });
      }
    }
    return fallbackReply;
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
        ? `No encontré ninguna orden con el código o placa ${codeMatch[0].toUpperCase()}. Verifica el formato (ej. ABC-123 o CF-4821) o escríbenos por WhatsApp al +51 916 863 361.`
        : buildSmartAutomotiveFallback(msg, input.history.length > 0);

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
