import { eq } from 'drizzle-orm';
import { createDbClient } from './client.js';
import {
  customers,
  inventoryMovements,
  orderStatusHistory,
  parts,
  roadsideRequests,
  users,
  vehicles,
  workOrders,
} from './schema.js';

/**
 * PBKDF2-HMAC-SHA256 usando Web Crypto API (idéntico al hash usado en Cloudflare Workers).
 */
async function hashPassword(password: string): Promise<string> {
  const iterations = 100_000;
  const saltBytes = crypto.getRandomValues(new Uint8Array(16));
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  );
  const derivedBits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: saltBytes, iterations, hash: 'SHA-256' },
    keyMaterial,
    256,
  );

  const toHex = (buf: Uint8Array): string =>
    Array.from(buf)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');

  return `pbkdf2_sha256$${iterations}$${toHex(saltBytes)}$${toHex(new Uint8Array(derivedBits))}`;
}

async function seed(): Promise<void> {
  const connectionString =
    process.env.DATABASE_URL ??
    'postgresql://sgit:sgit_dev_password@localhost:5432/sgit_autoservicio';

  const handle = createDbClient(connectionString, { max: 1, prepare: false });
  const { db } = handle;

  try {
    console.log('[db:seed] Iniciando seed idempotente para SGIT AutoServicio Total...');

    const seedUsers = [
      {
        email: 'admin@autoservicio.pe',
        fullName: 'Roberto Atao (PIGI)',
        role: 'ADMIN' as const,
        password: 'PigiAdmin2026!',
      },
      {
        email: 'recepcion@autoservicio.pe',
        fullName: 'Lucía Paredes (Recepción)',
        role: 'RECEPCION' as const,
        password: 'RecepCarFix2026!',
      },
      {
        email: 'tecnico1@autoservicio.pe',
        fullName: 'Ángel Rojas (Técnico)',
        role: 'TECNICO' as const,
        password: 'AngelTech2026!',
      },
      {
        email: 'tecnico2@autoservicio.pe',
        fullName: 'Yordi Atao (Técnico)',
        role: 'TECNICO' as const,
        password: 'YordiTech2026!',
      },
      {
        email: 'cliente@demo.pe',
        fullName: 'Ana Rojas (Cliente Demo)',
        role: 'CLIENTE' as const,
        password: 'ClienteDemo2026!',
      },
    ];

    for (const u of seedUsers) {
      const passwordHash = await hashPassword(u.password);
      await db
        .insert(users)
        .values({
          email: u.email,
          passwordHash,
          fullName: u.fullName,
          role: u.role,
          isActive: true,
        })
        .onConflictDoUpdate({
          target: users.email,
          set: {
            fullName: u.fullName,
            passwordHash,
          },
        });
    }

    const [adminUser] = await db.select().from(users).where(eq(users.email, 'admin@autoservicio.pe'));
    const [tech1] = await db.select().from(users).where(eq(users.email, 'tecnico1@autoservicio.pe'));
    const [clientUser] = await db.select().from(users).where(eq(users.email, 'cliente@demo.pe'));

    if (!adminUser || !tech1 || !clientUser) {
      throw new Error('No se pudieron recuperar los usuarios base del seed');
    }

    await db
      .insert(customers)
      .values({
        userId: clientUser.id,
        fullName: 'Ana Rojas',
        phone: '+51 987654321',
        email: 'cliente@demo.pe',
        documentNumber: '45678912',
      })
      .onConflictDoNothing({ target: customers.documentNumber });

    const [customer] = await db
      .select()
      .from(customers)
      .where(eq(customers.documentNumber, '45678912'));

    if (!customer) {
      throw new Error('No se pudo recuperar el cliente demo');
    }

    await db
      .insert(vehicles)
      .values([
        {
          customerId: customer.id,
          plate: 'ABC-123',
          brand: 'Toyota',
          model: 'Corolla',
          year: 2021,
        },
        {
          customerId: customer.id,
          plate: 'XYZ-789',
          brand: 'Hyundai',
          model: 'Tucson',
          year: 2023,
        },
      ])
      .onConflictDoNothing({ target: vehicles.plate });

    const [vehicle1] = await db.select().from(vehicles).where(eq(vehicles.plate, 'ABC-123'));
    const [vehicle2] = await db.select().from(vehicles).where(eq(vehicles.plate, 'XYZ-789'));

    const seedParts = [
      {
        sku: 'FLT-ACE-001',
        name: 'Filtro de Aceite Sintético',
        brand: 'Bosch',
        stockCurrent: 35,
        stockMin: 10,
        unitPrice: '45.00',
        supplier: 'Autopartes Perú SAC',
      },
      {
        sku: 'PST-FRN-002',
        name: 'Juego de Pastillas de Freno Delanteras',
        brand: 'Brembo',
        stockCurrent: 12,
        stockMin: 5,
        unitPrice: '180.00',
        supplier: 'Importadora Frenos Lima',
      },
      {
        sku: 'BAT-12V-003',
        name: 'Batería 12V 65Ah Libre Mantenimiento',
        brand: 'Etna',
        stockCurrent: 4,
        stockMin: 5,
        unitPrice: '320.00',
        supplier: 'Distribuidora Etna',
      },
      {
        sku: 'ACE-5W30-004',
        name: 'Aceite de Motor 5W-30 Full Synthetic (Galón)',
        brand: 'Mobil 1',
        stockCurrent: 50,
        stockMin: 15,
        unitPrice: '135.00',
        supplier: 'Lubricantes Andinos',
      },
    ];

    for (const p of seedParts) {
      const inserted = await db
        .insert(parts)
        .values(p)
        .onConflictDoNothing({ target: parts.sku })
        .returning({ id: parts.id });

      if (inserted[0]) {
        await db.insert(inventoryMovements).values({
          partId: inserted[0].id,
          type: 'IN',
          quantity: p.stockCurrent,
          reason: 'Stock inicial de inventario (seed)',
          createdBy: adminUser.id,
        });
      }
    }

    if (vehicle1) {
      const insertedOrder = await db
        .insert(workOrders)
        .values({
          code: 'OT-2026-000001',
          vehicleId: vehicle1.id,
          technicianId: tech1.id,
          status: 'DIAGNOSTICO',
          problemDescription: 'Ruido metálico al frenar y vibración en volante a 80 km/h',
          quoteTotal: '0.00',
          quoteApproved: false,
        })
        .onConflictDoNothing({ target: workOrders.code })
        .returning({ id: workOrders.id });

      if (insertedOrder[0]) {
        await db.insert(orderStatusHistory).values([
          {
            orderId: insertedOrder[0].id,
            previousStatus: null,
            newStatus: 'RECEPCION',
            changedBy: adminUser.id,
            notes: 'Recepción inicial en taller',
          },
          {
            orderId: insertedOrder[0].id,
            previousStatus: 'RECEPCION',
            newStatus: 'DIAGNOSTICO',
            changedBy: tech1.id,
            notes: 'Vehículo en elevador para inspección de frenos',
          },
        ]);
      }
    }

    if (vehicle2) {
      const existingRoadside = await db
        .select()
        .from(roadsideRequests)
        .where(eq(roadsideRequests.vehicleId, vehicle2.id));

      if (existingRoadside.length === 0) {
        await db.insert(roadsideRequests).values({
          customerId: customer.id,
          vehicleId: vehicle2.id,
          lat: -12.046374,
          lng: -77.042793,
          addressRef: 'Av. Javier Prado Este cuadra 24, San Borja, Lima',
          status: 'SOLICITADO',
        });
      }
    }

    console.log('[db:seed] Seed completado. Usuarios y contraseñas individuales actualizados.');
  } finally {
    await handle.close();
  }
}

seed().catch((err: unknown) => {
  console.error('[db:seed] Error durante seed:', err);
  process.exit(1);
});
