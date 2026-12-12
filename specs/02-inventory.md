# Especificación SDD — Módulo 02: Inventario de Repuestos (`inventory`)

## 1. Propósito y Alcance
Controlar el catálogo de repuestos automotrices, sus existencias en tiempo real, el historial auditable de movimientos (`IN` / `OUT`), el descuento atómico libre de condiciones de carrera bajo alta concurrencia y la generación asíncrona de alertas de stock mínimo.

---

## 2. Reglas de Negocio Críticas

1. **Unicidad de SKU:** `parts.sku` se normaliza en mayúsculas (`TRIM` + `UPPER`) y posee restricción `UNIQUE`. Duplicados retornan `409 Conflict`.
2. **Invariantes de Stock y Precios:**
   - `stock_current >= 0`, `stock_min >= 0`, `unit_price >= 0`.
   - Toda cantidad de movimiento (`quantity`) debe ser entero estrictamente positivo (`> 0`).
3. **Descuento Atómico Obligatorio (Cero Race Conditions):**
   - Al reservar/consumir stock para una orden o salida manual, el repositorio **DEBE** ejecutar exactamente una sentencia SQL atómica:
     ```sql
     UPDATE parts
     SET stock_current = stock_current - $1,
         updated_at = NOW()
     WHERE id = $2
       AND stock_current >= $1
     RETURNING id, sku, name, stock_current, stock_min, unit_price;
     ```
   - Si la sentencia retorna **0 filas**:
     - Se verifica si el repuesto existe: si no existe → `404 Not Found`; si existe → `409 Conflict` (`/errors/insufficient-stock`).
   - Si la sentencia retorna **1 fila**:
     - Se inserta el registro en `inventory_movements` (`type = 'OUT'`, `order_id`, `quantity`, `reason`, `created_by`).
     - Si `stock_current <= stock_min`, se encola de forma **asíncrona** un evento `LOW_STOCK_ALERT` en Cloudflare Queues hacia el administrador.
4. **Reposición / Ingreso de Stock (`IN`):**
   - Solo roles `ADMIN` y `RECEPCION` pueden registrar ingresos (`POST /api/v1/inventory/parts/:id/movements` con `type: 'IN'`).
   - Incrementa atómicamente `stock_current = stock_current + $1` y registra el movimiento `IN`.
5. **Eliminación segura:**
   - No se permite eliminar físicamente un repuesto si posee movimientos históricos o está referenciado en `order_parts` (retorna `409 Conflict` `/errors/part-in-use`).

---

## 3. Puertos y Límites Hexagonales

- **Puertos de Entrada:**
  - `CreatePartUseCase`, `UpdatePartUseCase`, `ListPartsUseCase`, `GetPartDetailUseCase`, `RegisterInventoryMovementUseCase`, `ListPartMovementsUseCase`.
  - **Puerto expuesto a `orders`:** `InventoryStockPort.reservePartsForOrder(orderId, items[], actorId)` (ejecutado en orden determinístico por `partId ASC` dentro de transacción para prevenir *deadlocks* entre órdenes concurrentes que solicitan los mismos repuestos).
- **Puertos de Salida:**
  - `InventoryRepositoryPort` (acceso exclusivo a `parts` e `inventory_movements`).
  - `NotificationQueuePort` (evento `LOW_STOCK_ALERT`).
  - `InventoryCachePort` (Upstash Redis).

---

## 4. Estrategia de Caché (Upstash Redis)

| Clave Redis | TTL | Invalidada cuando... |
| :--- | :--- | :--- |
| `inventory:parts:list:{queryHash}` | 30s | Se crea, edita o mueve stock de cualquier repuesto. |
| `inventory:part:{partId}` | 30s | Se edita o cambia el stock de ese repuesto. |

---

## 5. Casos Borde y Errores (RFC 7807)

| Caso Borde | HTTP Status | `type` (RFC 7807) |
| :--- | :--- | :--- |
| Dos o más órdenes compiten simultáneamente por la última unidad | `409 Conflict` (perdedor) | `/errors/insufficient-stock` |
| SKU duplicado en creación o edición | `409 Conflict` | `/errors/duplicate-sku` |
| Cantidad `<= 0` o no entera | `400 Bad Request` | `/errors/validation-error` |
| Repuesto inexistente | `404 Not Found` | `/errors/not-found` |
| Intento de reservar múltiples repuestos con orden distinto (riesgo deadlock) | Mitigado | Ordenamiento previo por `partId ASC` antes de los `UPDATE`. |

---

## 6. Criterios de Aceptación
- [ ] Prueba de integración concurrente: 20 solicitudes paralelas intentando descontar 1 unidad de un repuesto con `stock_current = 5` producen exactamente **5 éxitos (`200/201`)** y **15 rechazos (`409 Conflict`)**, dejando `stock_current = 0` y exactamente 5 filas `OUT` en `inventory_movements`.
- [ ] Cuando un descuento deja `stock_current <= stock_min`, se encola el evento `LOW_STOCK_ALERT` sin bloquear la API.
- [ ] Los precios registrados en órdenes (`unit_price_snapshot`) no se alteran si luego cambia `parts.unit_price`.
