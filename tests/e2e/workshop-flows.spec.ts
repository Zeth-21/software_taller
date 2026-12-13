import { expect, test } from '@playwright/test';

const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? 'admin@autoservicio.pe';
const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? 'Taller2026!';

test.describe('SGIT AutoServicio Total — Flujos Críticos E2E', () => {
  test('Flujo completo: Login → Crear Orden → Diagnóstico/Cotización → Aprobación + Repuesto → Listo → Entregado', async ({
    page,
  }) => {
    await page.goto('/');

    // 1. Abrir modal de Login y autenticar como Administrador / Recepción
    await page.getByRole('button', { name: /acceder al sistema/i }).click();
    await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
    await page.locator('button[type="submit"]').filter({ hasText: /iniciar sesión/i }).click();

    await expect(page.getByText('Tablero Kanban de Órdenes')).toBeVisible();

    // 2. Crear nueva orden
    await page.getByRole('button', { name: /nueva orden/i }).click();
    const vehicleSelect = page.locator('select').first();
    await expect(vehicleSelect.locator('option')).not.toHaveCount(1);
    const firstVehicleValue = await vehicleSelect.locator('option').nth(1).getAttribute('value');
    if (firstVehicleValue) {
      await vehicleSelect.selectOption(firstVehicleValue);
    }

    const techSelect = page.locator('select').nth(1);
    const firstTechValue = await techSelect.locator('option').nth(1).getAttribute('value');
    if (firstTechValue) {
      await techSelect.selectOption(firstTechValue);
    }

    const problemText = `Falla E2E frenos ${Date.now()}`;
    await page.getByPlaceholder(/describa la falla/i).fill(problemText);
    await page.getByRole('button', { name: /crear orden en recepcion/i }).click();
    await expect(page.getByText('Nueva Orden de Trabajo')).toBeHidden();

    // 3. Abrir detalle de la orden recién creada
    await page.getByText(problemText).click();
    await expect(page.getByText('Historial Auditable de Estados')).toBeVisible();

    // 4. Pasar a DIAGNOSTICO
    await page.getByRole('button', { name: /pasar a diagnóstico/i }).click();

    // 5. Registrar diagnóstico y cotización -> PENDIENTE_APROBACION
    await page.getByPlaceholder(/detalle del diagnóstico/i).fill('Cambio de pastillas delanteras');
    await page.getByPlaceholder(/monto cotizado/i).fill('250');
    await page.getByRole('button', { name: /enviar cotización/i }).click();

    // 6. Aprobar cotización con repuesto (descuento atómico) -> EN_REPARACION
    const partSelect = page.locator('select').first();
    const partCount = await partSelect.locator('option').count();
    if (partCount > 1) {
      const firstPartValue = await partSelect.locator('option').nth(1).getAttribute('value');
      if (firstPartValue) await partSelect.selectOption(firstPartValue);
    }
    await page.getByRole('button', { name: /aprobar e iniciar reparación/i }).click();

    // 7. Marcar LISTO PARA ENTREGA
    await page.getByRole('button', { name: /marcar listo para entrega/i }).click();

    // 8. Confirmar ENTREGA y cierre
    await page.getByRole('button', { name: /confirmar entrega y cerrar orden/i }).click();
    await expect(page.getByText('ENTREGADO').first()).toBeVisible();
  });

  test('Flujo de Auxilio Mecánico 24/7 → Asignación → En Camino → Conversión automática a Orden', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /acceder al sistema/i }).click();
    await page.locator('input[type="email"]').fill(ADMIN_EMAIL);
    await page.locator('input[type="password"]').fill(ADMIN_PASSWORD);
    await page.locator('button[type="submit"]').filter({ hasText: /iniciar sesión/i }).click();

    // Ir al módulo de Auxilio 24/7
    await page.getByRole('button', { name: /auxilio 24\/7/i }).first().click();
    await expect(page.getByText('Auxilio Mecánico Vial 24/7')).toBeVisible();

    // Crear nueva emergencia
    await page.getByRole('button', { name: /nueva emergencia/i }).click();
    const customerSelect = page.locator('select').first();
    const custVal = await customerSelect.locator('option').nth(1).getAttribute('value');
    if (custVal) await customerSelect.selectOption(custVal);

    const vehSelect = page.locator('select').nth(1);
    const vehVal = await vehSelect.locator('option').nth(1).getAttribute('value');
    if (vehVal) await vehSelect.selectOption(vehVal);

    const addressRef = `Av. Arequipa E2E ${Date.now()}`;
    await page.getByPlaceholder(/javier prado/i).fill(addressRef);
    await page.getByRole('button', { name: /enviar solicitud de auxilio/i }).click();

    await expect(page.getByText(addressRef)).toBeVisible();

    // Avanzar estados hasta conversión a Orden de Trabajo
    await page.getByRole('button', { name: /asignar técnico auto/i }).first().click();
    await expect(page.getByRole('button', { name: /marcar en camino/i }).first()).toBeVisible();
    await page.getByRole('button', { name: /marcar en camino/i }).first().click();
    await expect(
      page.getByRole('button', { name: /trasladado \(crear orden\)/i }).first(),
    ).toBeVisible();
    await page.getByRole('button', { name: /trasladado \(crear orden\)/i }).first().click();

    await expect(page.getByText(/creada automáticamente en RECEPCION/i)).toBeVisible();
    await expect(page.getByText(/orden vinculada generada/i).first()).toBeVisible();
  });
});
