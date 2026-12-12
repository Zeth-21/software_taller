# SGIT "AutoServicio Total"

**Sistema de Gestión Integral para Taller Mecánico** construido bajo **Spec-Driven Development (SDD)**, **Monolito Modular con Arquitectura Hexagonal (Ports & Adapters)** y desplegable en **Cloudflare Edge** (`Pages`, `Workers`, `Hyperdrive`, `R2`, `Queues`) + **Neon PostgreSQL** + **Upstash Redis** + **Resend**, diseñado para escalar a **5,000–10,000 usuarios concurrentes** (`p(95) < 3,000 ms`, error `< 1%`).

---

## Estructura del Monorepo

```text
├── .github/workflows/       # CI (ci.yml) y CD (cd.yml)
├── docs/                    # Diagramas C4 (Mermaid), ERD y guía de despliegue Cloudflare
├── specs/                   # SDD: openapi.yaml + 01-orders.md, 02-inventory.md, 03-roadside.md, 04-staff.md
├── packages/
│   ├── contracts/           # Esquemas Zod y tipos compartidos (Front/Back)
│   └── db/                  # Esquema Drizzle ORM, migraciones SQL versionadas y seeds
├── apps/
│   ├── api/                 # Backend Hono + Cloudflare Workers (Hexagonal + Consumer Queue)
│   └── web/                 # Frontend React + Vite + Tailwind + shadcn/ui + PWA instalable
├── tests/
│   ├── e2e/                 # Pruebas End-to-End con Playwright
│   └── load/                # Scripts Grafana k6 (smoke, load, stress 5k, spike 10k)
└── docker-compose.yml       # PostgreSQL 16 + Redis 7 + Upstash HTTP Proxy local
```

## Inicio Rápido Local

```bash
# 1. Instalar dependencias
pnpm install

# 2. Levantar PostgreSQL y Redis locales (o configurar DATABASE_URL de Neon en .env)
cp .env.example .env
pnpm docker:up

# 3. Aplicar migraciones SQL y datos demo
pnpm db:migrate
pnpm db:seed

# 4. Ejecutar verificación completa
pnpm lint
pnpm typecheck
pnpm test
pnpm build

# 5. Levantar API y Frontend PWA
pnpm --filter @sgit/api dev    # http://localhost:8787 (Swagger UI en /docs)
pnpm --filter @sgit/web dev    # http://localhost:5173
```

## Credenciales Demo (Seed)
- **Admin:** `admin@autoservicio.pe` / `Taller2026!`
- **Recepción:** `recepcion@autoservicio.pe` / `Taller2026!`
- **Técnico:** `tecnico1@autoservicio.pe` / `Taller2026!`
- **Cliente:** `cliente@demo.pe` / `Taller2026!`
