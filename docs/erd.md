# Modelo de Datos (ERD) — SGIT "AutoServicio Total"

Base de datos relacional: **PostgreSQL 16 (Neon)** gestionada con **Drizzle ORM** y migraciones SQL versionadas en `/packages/db`.

---

## 1. Diagrama Entidad-Relación (Mermaid)

```mermaid
erDiagram
    users ||--o| customers : "has_profile"
    users ||--o{ work_orders : "assigned_technician"
    users ||--o{ roadside_requests : "assigned_technician"
    users ||--o{ inventory_movements : "created_by"
    users ||--o{ order_status_history : "changed_by"

    customers ||--o{ vehicles : "owns"
    customers ||--o{ roadside_requests : "requests"

    vehicles ||--o{ work_orders : "serviced_in"
    vehicles ||--o{ roadside_requests : "involved_in"

    work_orders ||--o{ order_parts : "consumes"
    work_orders ||--o{ inventory_movements : "triggers"
    work_orders ||--o{ order_status_history : "tracks"
    work_orders ||--o| roadside_requests : "originated_from"

    parts ||--o{ order_parts : "allocated_to"
    parts ||--o{ inventory_movements : "logged_in"

    users {
        uuid id PK
        varchar email UK
        text password_hash
        varchar full_name
        user_role role "ADMIN | RECEPCION | TECNICO | CLIENTE"
        boolean is_active
        timestamptz created_at
    }

    customers {
        uuid id PK
        uuid user_id FK "nullable, UK"
        varchar full_name
        varchar phone
        varchar email
        varchar document_number UK
    }

    vehicles {
        uuid id PK
        uuid customer_id FK
        varchar plate UK
        varchar brand
        varchar model
        integer year
    }

    work_orders {
        uuid id PK
        varchar code UK "ej: OT-2026-00001"
        uuid vehicle_id FK
        uuid technician_id FK "nullable"
        work_order_status status
        text problem_description
        text diagnosis_notes "nullable"
        numeric quote_total "numeric(12,2)"
        boolean quote_approved
        jsonb photos "array de keys R2"
        timestamptz created_at
        timestamptz updated_at
        timestamptz closed_at "nullable"
    }

    parts {
        uuid id PK
        varchar sku UK
        varchar name
        varchar brand
        integer stock_current "CHECK >= 0"
        integer stock_min "CHECK >= 0"
        numeric unit_price "numeric(12,2)"
        varchar supplier
        timestamptz updated_at
    }

    order_parts {
        uuid id PK
        uuid order_id FK
        uuid part_id FK
        integer quantity "CHECK > 0"
        numeric unit_price_snapshot "numeric(12,2)"
    }

    inventory_movements {
        uuid id PK
        uuid part_id FK
        uuid order_id FK "nullable"
        movement_type type "IN | OUT"
        integer quantity "CHECK > 0"
        text reason
        uuid created_by FK
        timestamptz created_at
    }

    roadside_requests {
        uuid id PK
        uuid customer_id FK
        uuid vehicle_id FK
        uuid technician_id FK "nullable"
        double lat
        double lng
        text address_ref
        roadside_status status "SOLICITADO | ASIGNADO | EN_CAMINO | TRASLADADO_A_TALLER"
        uuid work_order_id FK "nullable, UK"
        timestamptz created_at
    }

    order_status_history {
        uuid id PK
        uuid order_id FK
        work_order_status previous_status "nullable"
        work_order_status new_status
        uuid changed_by FK
        text notes "nullable"
        timestamptz changed_at
    }
```

---

## 2. Tipos Enumerados (PostgreSQL ENUMs)

- `user_role`: `'ADMIN'`, `'RECEPCION'`, `'TECNICO'`, `'CLIENTE'`
- `work_order_status`:
  - `'RECEPCION'`
  - `'DIAGNOSTICO'`
  - `'PENDIENTE_APROBACION'`
  - `'EN_REPARACION'`
  - `'LISTO_PARA_ENTREGA'`
  - `'ENTREGADO'`
  - `'CANCELADA_SIN_REPARACION'`
- `movement_type`: `'IN'`, `'OUT'`
- `roadside_status`:
  - `'SOLICITADO'`
  - `'ASIGNADO'`
  - `'EN_CAMINO'`
  - `'TRASLADADO_A_TALLER'`

---

## 3. Estrategia de Índices para Alta Concurrencia

| Tabla | Índice | Columnas | Justificación de Rendimiento |
| :--- | :--- | :--- | :--- |
| `users` | `idx_users_email` (UNIQUE) | `(email)` | Login rápido y verificación de unicidad. |
| `users` | `idx_users_role_active` | `(role, is_active)` | Búsqueda de técnicos activos disponibles para asignación. |
| `customers` | `idx_customers_document` (UNIQUE) | `(document_number)` | Búsqueda rápida en recepción por DNI/RUC. |
| `vehicles` | `idx_vehicles_plate` (UNIQUE) | `(plate)` | Lookup instantáneo por placa en recepción y auxilio. |
| `vehicles` | `idx_vehicles_customer` | `(customer_id)` | Listado de vehículos de un cliente. |
| `work_orders` | `idx_work_orders_status_tech` | `(status, technician_id)` | Tablero Kanban filtrado por estado y técnico; cálculo de carga activa. |
| `work_orders` | `idx_work_orders_code` (UNIQUE) | `(code)` | Consulta pública/cliente por código de orden (`OT-...`). |
| `work_orders` | `idx_work_orders_vehicle_created` | `(vehicle_id, created_at DESC)` | Historial de servicios de un vehículo. |
| `work_orders` | `idx_work_orders_created_closed` | `(created_at, closed_at)` | Reportes KPI de volumen y tiempo promedio de reparación. |
| `parts` | `idx_parts_sku` (UNIQUE) | `(sku)` | Lookup único y prevención de duplicados. |
| `parts` | `idx_parts_low_stock` (Partial) | `(stock_current)` WHERE `stock_current <= stock_min` | Detección instantánea de repuestos en alerta mínima. |
| `order_parts` | `idx_order_parts_order_part` (UNIQUE) | `(order_id, part_id)` | Evita filas duplicadas del mismo repuesto en una orden y acelera joins. |
| `inventory_movements` | `idx_inv_mov_part_created` | `(part_id, created_at DESC)` | Kardex/historial paginado por repuesto. |
| `inventory_movements` | `idx_inv_mov_order` | `(order_id)` | Trazabilidad de movimientos generados por una orden. |
| `roadside_requests` | `idx_roadside_status_created` | `(status, created_at DESC)` | Cola de emergencias activas en tiempo real. |
| `roadside_requests` | `idx_roadside_tech_status` | `(technician_id, status)` | Solicitudes asignadas a un técnico en campo. |
| `order_status_history` | `idx_order_history_order_changed` | `(order_id, changed_at ASC)` | Línea de tiempo auditable de cada orden. |

---

## 4. Restricciones de Integridad (CHECK & Constraints)

- `parts.stock_current >= 0` y `parts.stock_min >= 0` y `parts.unit_price >= 0`
- `order_parts.quantity > 0` y `order_parts.unit_price_snapshot >= 0`
- `inventory_movements.quantity > 0`
- `work_orders.quote_total >= 0`
- `vehicles.year BETWEEN 1950 AND 2100`
- `roadside_requests.lat BETWEEN -90 AND 90` y `roadside_requests.lng BETWEEN -180 AND 180`
- `roadside_requests.work_order_id` es `UNIQUE` (una solicitud de auxilio genera como máximo una orden de trabajo).
