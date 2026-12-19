import { NotificationQueueEventSchema, type NotificationQueueEvent } from '@sgit/contracts';
import type { WorkerEnv } from '../../env.js';
import { logJson } from '../logging/logger.js';

interface EmailPayload {
  from: string;
  to: string[];
  subject: string;
  html: string;
}

function buildEmailFromEvent(
  event: NotificationQueueEvent,
  from: string,
  adminEmail: string,
): EmailPayload {
  switch (event.type) {
    case 'ORDER_PENDING_APPROVAL':
      return {
        from,
        to: [event.customerEmail],
        subject: `[AutoServicio Total] Cotización lista para aprobación — Orden ${event.orderCode}`,
        html: `
          <h2>Hola ${event.customerName},</h2>
          <p>El diagnóstico de su vehículo placa <strong>${event.vehiclePlate}</strong> (Orden <strong>${event.orderCode}</strong>) está listo.</p>
          <p><strong>Diagnóstico:</strong> ${event.diagnosisNotes}</p>
          <p><strong>Total cotizado:</strong> S/ ${event.quoteTotal.toFixed(2)}</p>
          <p>Ingrese a la plataforma para aprobar la cotización e iniciar la reparación.</p>
        `,
      };

    case 'ORDER_READY_FOR_DELIVERY':
      return {
        from,
        to: [event.customerEmail],
        subject: `[AutoServicio Total] Su vehículo está listo para entrega — Orden ${event.orderCode}`,
        html: `
          <h2>Hola ${event.customerName},</h2>
          <p>Su vehículo placa <strong>${event.vehiclePlate}</strong> (Orden <strong>${event.orderCode}</strong>) ya está <strong>LISTO PARA ENTREGA</strong>.</p>
          <p><strong>Monto total:</strong> S/ ${event.quoteTotal.toFixed(2)}</p>
          <p>Puede acercarse al taller AutoServicio Total para recoger su unidad.</p>
        `,
      };

    case 'LOW_STOCK_ALERT':
      return {
        from,
        to: [adminEmail],
        subject: `[ALERTA STOCK MÍNIMO] Repuesto ${event.sku} — ${event.partName}`,
        html: `
          <h2>Alerta automática de inventario</h2>
          <p>El repuesto <strong>${event.partName}</strong> (SKU: <code>${event.sku}</code>) ha alcanzado o bajado del stock mínimo.</p>
          <ul>
            <li>Stock actual: <strong>${event.stockCurrent}</strong></li>
            <li>Stock mínimo configurado: <strong>${event.stockMin}</strong></li>
          </ul>
          <p>Gestione la reposición con el proveedor a la brevedad.</p>
        `,
      };
  }
}

export async function processNotificationEvent(
  rawBody: unknown,
  env: WorkerEnv,
): Promise<void> {
  const parsed = NotificationQueueEventSchema.safeParse(rawBody);
  if (!parsed.success) {
    logJson('error', 'queue_invalid_payload', { issues: parsed.error.issues });
    return;
  }

  const from = env.EMAIL_FROM ?? 'no-reply@autoserviciototal.local';
  const adminEmail = env.ADMIN_ALERT_EMAIL ?? 'admin@autoserviciototal.local';
  const email = buildEmailFromEvent(parsed.data, from, adminEmail);

  if (!env.RESEND_API_KEY) {
    logJson('info', 'resend_dry_run_email', {
      eventType: parsed.data.type,
      to: email.to,
      subject: email.subject,
    });
    return;
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(email),
    signal: AbortSignal.timeout(8_000),
  });

  if (!response.ok) {
    const bodyText = await response.text();
    throw new Error(`Resend API error (${response.status}): ${bodyText}`);
  }

  logJson('info', 'resend_email_sent', {
    eventType: parsed.data.type,
    to: email.to,
  });
}
