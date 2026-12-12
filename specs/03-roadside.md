# Especificación SDD — Módulo 03: Auxilio Mecánico 24/7 (`roadside`)

## 1. Propósito y Alcance
Atender emergencias viales 24/7 con geolocalización (`lat`, `lng`), asignación inteligente de técnicos disponibles según cercanía o menor carga activa, seguimiento en tiempo real del estado del traslado y conversión automática en una Orden de Trabajo en estado `RECEPCION` al llegar el vehículo al taller.

---

## 2. Máquina de Estados del Auxilio Vial

```mermaid
stateDiagram-v2
    [*] --> SOLICITADO
    SOLICITADO --> ASIGNADO : Asignación automática o manual de técnico
    ASIGNADO --> EN_CAMINO : Técnico confirma salida
    EN_CAMINO --> TRASLADADO_A_TALLER : Llegada al taller -> Crea Orden de Trabajo (RECEPCION)
    TRASLADADO_A_TALLER --> [*]
```

### Matriz de Transiciones

| Estado Origen | Estado Destino | Roles Autorizados | Efectos Secundarios |
| :--- | :--- | :--- | :--- |
| `SOLICITADO` | `ASIGNADO` | `ADMIN`, `RECEPCION` | Asigna `technician_id` (manual o automático por menor carga/cercanía). |
| `ASIGNADO` | `EN_CAMINO` | `ADMIN`, `TECNICO` (asignado) | Actualiza estado para seguimiento del cliente. |
| `EN_CAMINO` | `TRASLADADO_A_TALLER` | `ADMIN`, `RECEPCION`, `TECNICO` (asignado) | **Conversión atómica obligatoria:** invoca `CreateWorkOrderPort` para crear automáticamente una nueva Orden de Trabajo en estado `RECEPCION` con el mismo `vehicle_id` y `technician_id`, guardando `roadside_requests.work_order_id`. |

---

## 3. Reglas de Negocio Críticas

1. **Validación geográfica:** `lat` en `[-90, 90]`, `lng` en `[-180, 180]`, `address_ref` obligatorio (mín. 5 caracteres).
2. **Algoritmo de asignación automática de técnico:**
   - Si al asignar (`POST /api/v1/roadside/:id/assign`) no se envía `technicianId`, el sistema consulta al puerto `TechnicianAvailabilityPort` los técnicos con `role = 'TECNICO'` y `is_active = true`, ordenados por:
     1. Menor cantidad de emergencias activas (`ASIGNADO` / `EN_CAMINO`).
     2. Menor cantidad de órdenes activas (`RECEPCION`, `DIAGNOSTICO`, `EN_REPARACION`).
     3. (Opcional si se provee ubicación actual del técnico) menor distancia Haversine en km.
   - Si no existe ningún técnico activo, retorna `409 Conflict` (`/errors/no-technician-available`).
3. **Idempotencia en conversión a Orden de Trabajo:**
   - Una solicitud de auxilio genera **como máximo una** Orden de Trabajo (`roadside_requests.work_order_id` es `UNIQUE`).
   - Si la solicitud ya está en `TRASLADADO_A_TALLER`, reintentar la transición retorna `422 Unprocessable Entity` (`/errors/invalid-state-transition`).
4. **Visibilidad por rol:**
   - `CLIENTE`: solo puede crear solicitudes para sus propios vehículos y ver sus propias solicitudes.
   - `TECNICO`: ve las solicitudes asignadas a él (y puede pasarlas a `EN_CAMINO` / `TRASLADADO_A_TALLER`).
   - `ADMIN` y `RECEPCION`: ven y gestionan todas las solicitudes.
5. **Integración de Mapa en Frontend:**
   - Usa **Leaflet + OpenStreetMap** por defecto (sin costo de API key) con soporte configurable para **Google Maps** si `VITE_GOOGLE_MAPS_API_KEY` está definida.

---

## 4. Puertos y Límites Hexagonales

- **Puertos de Entrada:**
  - `CreateRoadsideRequestUseCase`, `ListRoadsideRequestsUseCase`, `GetRoadsideDetailUseCase`, `AssignRoadsideTechnicianUseCase`, `UpdateRoadsideStatusUseCase`.
- **Puertos de Salida:**
  - `RoadsideRepositoryPort` (acceso exclusivo a `roadside_requests`).
  - `CreateWorkOrderPort` (puerto hacia módulo `orders` para crear la orden al pasar a `TRASLADADO_A_TALLER`).
  - `TechnicianAvailabilityPort` (puerto hacia módulo `staff` para consultar técnicos activos y su carga).

---

## 5. Casos Borde y Errores (RFC 7807)

| Caso Borde | HTTP Status | `type` (RFC 7807) |
| :--- | :--- | :--- |
| Coordenadas fuera de rango (`lat > 90`, etc.) | `400 Bad Request` | `/errors/validation-error` |
| Vehículo no pertenece al cliente autenticado | `403 Forbidden` | `/errors/forbidden` |
| No hay técnicos activos para asignación automática | `409 Conflict` | `/errors/no-technician-available` |
| Salto de estado (ej. `SOLICITADO` → `TRASLADADO_A_TALLER`) | `422 Unprocessable Entity` | `/errors/invalid-state-transition` |
| Técnico no asignado intenta cambiar estado | `403 Forbidden` | `/errors/forbidden` |

---

## 6. Criterios de Aceptación
- [ ] Crear una solicitud de auxilio registra `lat`, `lng`, `address_ref` y estado inicial `SOLICITADO`.
- [ ] Asignar sin especificar técnico selecciona automáticamente al técnico activo con menor carga.
- [ ] Transicionar a `TRASLADADO_A_TALLER` crea automáticamente una `work_order` en estado `RECEPCION`, vincula `work_order_id` y la devuelve en la respuesta.
