# Especificación SDD — Módulo 01: Órdenes de Trabajo (`orders`)

## 1. Propósito y Alcance
Gestionar el ciclo de vida completo de los vehículos ingresados al taller **AutoServicio Total** mediante un tablero Kanban trazable, incluyendo registro de cliente/vehículo, asignación de técnico, diagnóstico, cotización, aprobación del cliente, consumo atómico de repuestos, adjunto de fotos en R2 e historial auditable de transiciones.

---

## 2. Máquina de Estados (Reglas Invariantes)

```mermaid
stateDiagram-v2
    [*] --> RECEPCION
    RECEPCION --> DIAGNOSTICO
    RECEPCION --> CANCELADA_SIN_REPARACION
    DIAGNOSTICO --> PENDIENTE_APROBACION
    DIAGNOSTICO --> CANCELADA_SIN_REPARACION
    PENDIENTE_APROBACION --> EN_REPARACION : Cliente aprueba cotización
    PENDIENTE_APROBACION --> CANCELADA_SIN_REPARACION : Cliente rechaza
    EN_REPARACION --> LISTO_PARA_ENTREGA
    LISTO_PARA_ENTREGA --> ENTREGADO
    ENTREGADO --> [*]
    CANCELADA_SIN_REPARACION --> [*]
```

### Matriz de Transiciones Permitidas

| Estado Origen | Estados Destino Permitidos | Roles Autorizados | Reglas / Precondiciones |
| :--- | :--- | :--- | :--- |
| `RECEPCION` | `DIAGNOSTICO` | `ADMIN`, `RECEPCION`, `TECNICO` | Debe existir un `technician_id` asignado antes de pasar a diagnóstico. |
| `RECEPCION` | `CANCELADA_SIN_REPARACION` | `ADMIN`, `RECEPCION` | Requiere `notes` con motivo de cancelación. Registra `closed_at`. |
| `DIAGNOSTICO` | `PENDIENTE_APROBACION` | `ADMIN`, `RECEPCION`, `TECNICO` | Requiere `diagnosis_notes` no vacío y `quote_total >= 0`. Dispara notificación por email al cliente vía cola. |
| `DIAGNOSTICO` | `CANCELADA_SIN_REPARACION` | `ADMIN`, `RECEPCION` | Requiere `notes`. Registra `closed_at`. |
| `PENDIENTE_APROBACION` | `EN_REPARACION` | `ADMIN`, `RECEPCION`, `CLIENTE` (dueño) | **Regla crítica:** Solo tras aprobación explícita (`quote_approved = true`). Si la orden tiene repuestos planificados/solicitados, se descuentan atómicamente del inventario antes de confirmar el cambio. Si NO requiere repuestos, pasa directamente a `EN_REPARACION` (nunca salta a `ENTREGADO` ni a cierre). |
| `PENDIENTE_APROBACION` | `CANCELADA_SIN_REPARACION` | `ADMIN`, `RECEPCION`, `CLIENTE` (dueño) | El cliente rechaza la cotización. No descuenta repuestos. Registra `closed_at`. |
| `EN_REPARACION` | `LISTO_PARA_ENTREGA` | `ADMIN`, `TECNICO` | Dispara notificación por email al cliente vía cola. |
| `LISTO_PARA_ENTREGA` | `ENTREGADO` | `ADMIN`, `RECEPCION` | Registra `closed_at = NOW()`. Estado terminal. |

---

## 3. Reglas de Negocio Críticas

1. **Código único de orden:** Generado automáticamente en formato `OT-YYYY-XXXXXX` (ej. `OT-2026-000142`), indexado con restricción `UNIQUE`.
2. **Unicidad de placa y documento:**
   - `vehicles.plate` se normaliza en mayúsculas sin espacios (`ABC-123` → `ABC-123`) y es `UNIQUE`.
   - `customers.document_number` es `UNIQUE`.
3. **Aprobación obligatoria previa al descuento de repuestos:**
   - **Prohibido** descontar stock mientras `quote_approved = false` o en estados `RECEPCION` / `DIAGNOSTICO`.
   - Al aprobar la cotización (`POST /api/v1/orders/:id/approve`), el cliente (o recepción en su nombre) confirma la lista de repuestos (puede ser vacía `[]`).
   - Si la lista de repuestos NO está vacía: el módulo `orders` invoca al puerto `InventoryStockPort.reservePartsForOrder(orderId, items, actorId)` para descontar cada repuesto de forma **atómica**; si cualquiera falla por stock insuficiente, la transacción completa se revierte y retorna `409 Conflict` sin cambiar el estado de la orden.
   - Si la orden NO requiere repuestos: marca `quote_approved = true`, transiciona directamente a `EN_REPARACION` y registra el historial.
4. **Repuestos adicionales durante `EN_REPARACION`:**
   - Un `TECNICO` o `ADMIN` puede agregar repuestos adicionales mientras la orden está en `EN_REPARACION` (`POST /api/v1/orders/:id/parts`), lo cual ejecuta descuento atómico inmediato y actualiza `quote_total` (usando `unit_price_snapshot` del repuesto al momento de la asignación).
5. **Auditoría obligatoria (`order_status_history`):**
   - Toda creación (`previous_status = null`, `new_status = 'RECEPCION'`) y toda transición de estado inserta un registro inmutable en `order_status_history` dentro de la misma transacción SQL.
6. **Fotos en Cloudflare R2:**
   - El cliente solicita una URL firmada (`POST /api/v1/orders/:id/photos/presign`) enviando `contentType` (`image/jpeg`, `image/png`, `image/webp`) y `fileSizeBytes` (máx. 5 MB).
   - Tras subir a R2, registra el `key` en la orden (`POST /api/v1/orders/:id/photos`).
7. **Consulta por cliente:**
   - Un usuario con rol `CLIENTE` solo puede ver/aprobar órdenes cuyos vehículos pertenezcan a su `customer_id`.
   - Existe además un endpoint de seguimiento rápido por código (`GET /api/v1/orders/track/:code`) que devuelve estado sanitizado (sin datos sensibles de otros clientes), cacheado en Redis.

---

## 4. Puertos y Límites Hexagonales

- **Puertos de Entrada (Use Cases):**
  - `CreateCustomerAndVehicleUseCase`, `CreateWorkOrderUseCase`, `GetKanbanBoardUseCase`, `GetOrderDetailUseCase`, `TrackOrderByCodeUseCase`, `AssignTechnicianUseCase`, `SubmitDiagnosisQuoteUseCase`, `ApproveQuoteUseCase`, `AddOrderPartUseCase`, `TransitionOrderStatusUseCase`, `PresignOrderPhotoUseCase`.
- **Puertos de Salida (Outbound Ports):**
  - `OrderRepositoryPort` (acceso exclusivo a `customers`, `vehicles`, `work_orders`, `order_parts`, `order_status_history`).
  - `InventoryStockPort` (comunicación con módulo `inventory` para descuento atómico de stock).
  - `NotificationQueuePort` (encolado de eventos `ORDER_PENDING_APPROVAL`, `ORDER_READY_FOR_DELIVERY`).
  - `ObjectStoragePort` (generación de Presigned URLs en R2).
  - `OrderCachePort` (Upstash Redis Cache-Aside).

---

## 5. Estrategia de Caché (Upstash Redis)

| Clave Redis | TTL | Invalidada cuando... |
| :--- | :--- | :--- |
| `orders:kanban:{status\|all}:{techId\|all}:p{page}` | 30s | Se crea una orden, cambia estado, cambia técnico o se aprueba cotización. |
| `orders:detail:{orderId}` | 30s | Cualquier mutación sobre la orden, sus repuestos o fotos. |
| `orders:track:{code}` | 60s | Cambia el estado o cotización de la orden. |

---

## 6. Casos Borde y Errores (RFC 7807)

| Caso Borde | HTTP Status | `type` (RFC 7807) |
| :--- | :--- | :--- |
| Transición de estado inválida (ej. `RECEPCION` → `ENTREGADO`) | `422 Unprocessable Entity` | `/errors/invalid-state-transition` |
| Intento de pasar a `EN_REPARACION` sin `quote_approved = true` | `422 Unprocessable Entity` | `/errors/quote-not-approved` |
| Intento de pasar a `DIAGNOSTICO` sin técnico asignado | `422 Unprocessable Entity` | `/errors/technician-required` |
| Stock insuficiente al aprobar o agregar repuesto | `409 Conflict` | `/errors/insufficient-stock` |
| Placa de vehículo duplicada al crear vehículo | `409 Conflict` | `/errors/duplicate-plate` |
| Cliente intenta acceder/aprobar orden de otro cliente | `403 Forbidden` | `/errors/forbidden` |
| Archivo de foto excede 5 MB o MIME no permitido | `400 Bad Request` | `/errors/invalid-media` |

---

## 7. Criterios de Aceptación
- [ ] Una orden creada siempre inicia en `RECEPCION` con registro inicial en `order_status_history`.
- [ ] Ninguna transición fuera de la matriz es aceptada (validada en dominio con pruebas unitarias exhaustivas).
- [ ] Aprobar una orden con repuestos descuenta stock atómicamente; si falta stock, la orden permanece en `PENDIENTE_APROBACION` y devuelve `409`.
- [ ] Aprobar una orden sin repuestos pasa directamente a `EN_REPARACION` (nunca a `ENTREGADO`).
- [ ] Transicionar a `PENDIENTE_APROBACION` o `LISTO_PARA_ENTREGA` encola el mensaje de correo en Cloudflare Queues sin bloquear la respuesta HTTP.
