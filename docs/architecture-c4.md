# Arquitectura del Sistema — SGIT "AutoServicio Total"

## 1. Visión General y Principios Arquitectónicos

El **Sistema de Gestión Integral del Taller (SGIT) "AutoServicio Total"** adopta un **Monolito Modular con Arquitectura Hexagonal (Ports & Adapters)** desplegado en el Edge de **Cloudflare**, complementado con **Procesamiento Asíncrono por Colas** y una capa de caché **Cache-Aside** para soportar de **5,000 a 10,000 usuarios concurrentes** con `p(95) < 3,000 ms` y tasa de error `< 1%`.

### Principios Clave
1. **Aislamiento modular estricto:** Los 4 módulos (`orders`, `inventory`, `roadside`, `staff`) poseen capas independientes (`domain`, `application`, `infrastructure`). Ningún módulo accede directamente a las tablas SQL de otro; toda interacción inter-módulo ocurre a través de **Puertos (interfaces de aplicación)** definidos explícitamente.
2. **Stateless en el Edge:** La API en Cloudflare Workers no mantiene sesiones en memoria. La autenticación usa **JWT (HS256/RS256 con Web Crypto API)** y el estado compartido reside en PostgreSQL (Neon) y Redis (Upstash).
3. **Consistencia fuerte donde importa, eventual donde escala:**
   - El descuento de inventario y la transición de estados críticos usan **SQL atómico y transacciones** en el nodo Primary de PostgreSQL.
   - Las lecturas masivas (tablero Kanban, catálogo de repuestos, consulta de orden por cliente, dashboard KPIs) usan **Upstash Redis (TTL 30–60s)** y **Read Replica** de Neon.
   - El envío de correos (Resend) y alertas de stock mínimo se desacoplan mediante **Cloudflare Queues**.

---

## 2. Diagrama C4 — Nivel 1: Contexto del Sistema

```mermaid
flowchart TB
    Admin["Administrador\n(Gestión de personal, inventario, KPIs)"]
    Recepcion["Recepcionista\n(Registro de clientes, órdenes, auxilio)"]
    Tecnico["Técnico Mecánico\n(PWA móvil: diagnóstico, fotos, reparación, auxilio)"]
    Cliente["Cliente\n(Seguimiento de orden, aprobación de cotización, auxilio vial)"]

    SGIT["SGIT AutoServicio Total\n(Plataforma Web / PWA + API Edge)"]

    Resend["Resend API\n(Correo transaccional y alertas)"]
    Maps["Google Maps / OpenStreetMap\n(Geolocalización y mapas de auxilio vial)"]

    Admin -->|"Gestiona catálogo, usuarios y reportes (HTTPS)"| SGIT
    Recepcion -->|"Opera tablero Kanban y recepciones (HTTPS)"| SGIT
    Tecnico -->|"Actualiza diagnósticos, fotos y traslados (PWA/HTTPS)"| SGIT
    Cliente -->|"Consulta estado, aprueba cotización, solicita auxilio (HTTPS)"| SGIT

    SGIT -->|"Envía notificaciones y alertas de stock"| Resend
    SGIT -->|"Renderiza mapas y rutas de auxilio"| Maps
```

---

## 3. Diagrama C4 — Nivel 2: Contenedores (Cloudflare Edge + Servicios Gestionados)

```mermaid
flowchart TB
    Users["Usuarios (Web / PWA Mobile)"]

    subgraph CF["Cloudflare Edge (DNS + CDN + WAF)"]
        Pages["Cloudflare Pages\n(app.tudominio.com)\nReact + Vite + Tailwind + shadcn/ui + PWA"]
        API["Cloudflare Worker — API REST\n(api.tudominio.com)\nHono + Zod-OpenAPI (Monolito Modular)"]
        Queue["Cloudflare Queues\n(sgit-notifications-queue)\n+ DLQ"]
        Consumer["Cloudflare Worker — Consumer\n(Procesamiento asíncrono de eventos)"]
        R2["Cloudflare R2\n(assets.tudominio.com)\nFotos de vehículos y diagnósticos"]
        Hyperdrive["Cloudflare Hyperdrive\n(Connection Pooling Edge)"]
    end

    subgraph Data["Capa de Datos y Caché"]
        Redis["Upstash Redis (HTTP REST)\nCache-Aside (TTL 30–60s) + Rate Limiting"]
        PGPrimary["Neon PostgreSQL (Primary)\nEscrituras transaccionales y SQL atómico"]
        PGReplica["Neon PostgreSQL (Read Replica)\nLecturas pesadas y KPIs"]
    end

    Resend["Resend API\n(Emails)"]

    Users -->|"HTTPS"| Pages
    Users -->|"HTTPS / JSON (JWT)"| API
    Users -->|"PUT/GET URL Firmada"| R2

    API -->|"Lectura/Invalidación caché"| Redis
    API -->|"Escrituras / Transacciones"| Hyperdrive
    Hyperdrive -->|"Pool multiplexado"| PGPrimary
    API -->|"Lecturas analíticas (KPIs)"| PGReplica
    API -->|"Genera URLs firmadas (S3 API)"| R2
    API -->|"Encola eventos (no bloqueante)"| Queue

    Queue -->|"Entrega por lotes (batch)"| Consumer
    Consumer -->|"Envía correos con reintentos"| Resend
```

---

## 4. Diagrama C4 — Nivel 3: Componentes (Monolito Modular Hexagonal en `apps/api`)

```mermaid
flowchart LR
    subgraph HTTP["Capa de Entrada (Hono + @hono/zod-openapi)"]
        Router["OpenAPI Router + Middlewares\n(CORS, RequestId, JSON Logger, JWT Auth, RBAC, Error RFC7807)"]
    end

    subgraph Orders["Módulo: orders"]
        OApp["Application\n(Use Cases: CreateOrder, TransitionStatus,\nCreateQuote, ApproveQuote, AddPart, PresignPhoto)"]
        ODom["Domain\n(OrderStateMachine, QuoteCalculator, Entities)"]
        OInf["Infrastructure\n(DrizzleOrderRepo, RedisOrderCache, R2StorageAdapter)"]
    end

    subgraph Inventory["Módulo: inventory"]
        IApp["Application\n(Use Cases: CrudPart, ReserveStockAtomic,\nRestockPart, ListMovements)"]
        IDom["Domain\n(PartEntity, StockPolicy)"]
        IInf["Infrastructure\n(DrizzleInventoryRepo, RedisInventoryCache)"]
    end

    subgraph Roadside["Módulo: roadside"]
        RApp["Application\n(Use Cases: RequestRoadside, AssignTechnician,\nUpdateRoadsideStatus, ConvertToWorkOrder)"]
        RDom["Domain\n(RoadsideStateMachine, GeoDistanceCalculator)"]
        RInf["Infrastructure\n(DrizzleRoadsideRepo)"]
    end

    subgraph Staff["Módulo: staff"]
        SApp["Application\n(Use Cases: AuthLogin, ManageUsers,\nGetOperationalKpis, GetAvailableTechnicians)"]
        SDom["Domain\n(RbacPolicy, PasswordHasher, JwtService)"]
        SInf["Infrastructure\n(DrizzleStaffRepo, DrizzleKpiRepo, RedisKpiCache)"]
    end

    subgraph Shared["Shared Kernel & Outbound Ports"]
        Bus["NotificationQueuePort\n(Cloudflare Queue Producer)"]
    end

    Router --> OApp
    Router --> IApp
    Router --> RApp
    Router --> SApp

    OApp --> ODom
    OApp --> OInf
    OApp -->|"Port: InventoryStockPort"| IApp
    OApp -->|"Port: NotificationQueuePort"| Bus

    IApp --> IDom
    IApp --> IInf
    IApp -->|"Port: NotificationQueuePort"| Bus

    RApp --> RDom
    RApp --> RInf
    RApp -->|"Port: CreateWorkOrderPort"| OApp
    RApp -->|"Port: TechnicianAvailabilityPort"| SApp

    SApp --> SDom
    SApp --> SInf
```

---

## 5. Estrategia de Alta Concurrencia (5,000 – 10,000 VUs)

| Desafío | Mecanismo Implementado | Garantía |
| :--- | :--- | :--- |
| **Agotamiento de conexiones PostgreSQL** | Cloudflare Hyperdrive + Neon PgBouncer (`max_connections` multiplexado en el Edge). | Miles de Workers concurrentes comparten un pool reducido sin `too many clients`. |
| **Sobrecarga de lecturas repetitivas** | Upstash Redis **Cache-Aside** (TTL 30s Kanban/Repuestos, 60s KPIs y consulta cliente) + invalidación explícita al mutar. | >85% cache hit ratio en lecturas bajo carga pico; `p(95) < 3,000 ms`. |
| **Race conditions en inventario** | `UPDATE parts SET stock_current = stock_current - $1 WHERE id = $2 AND stock_current >= $1 RETURNING stock_current, stock_min`. | Cero stock negativo bajo concurrencia extrema; exceso retorna `409 Conflict`. |
| **Bloqueo de API por correos externos** | Cloudflare Queues (productor asíncrono + consumidor con reintentos exponenciales y DLQ). | La latencia de Resend jamás impacta el tiempo de respuesta de la API. |
| **Consultas pesadas de KPIs** | Neon Read Replica + caché Redis 60s + índices compuestos en `work_orders` e `inventory_movements`. | Los reportes no compiten por I/O con las transacciones operativas. |
| **Carga de imágenes pesadas** | Subida directa cliente → Cloudflare R2 mediante **Presigned PUT URLs** (validación de MIME y tamaño <= 5 MB). | El Worker nunca transfiere binarios de imagen en memoria. |
