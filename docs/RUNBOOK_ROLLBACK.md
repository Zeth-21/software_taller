# Runbook de Rollback Rápido (< 2 minutos) — CarFix Pro

Este procedimiento permite revertir un despliegue defectuoso en Cloudflare Workers (API y Web PWA) en menos de 60 segundos sin tiempo de inactividad.

## 1. Rollback del Backend API (`api.carfixpro.dev`)

```powershell
cd apps/api
npx wrangler deployments list
npx wrangler rollback --message "Rollback de emergencia"
```

Verificación inmediata:
```powershell
curl.exe -s https://api.carfixpro.dev/health
curl.exe -s https://api.carfixpro.dev/health/ready
```
Debe responder `HTTP 200` con `{"status":"ok","checks":{"db":true,"cache":true}}`.

## 2. Rollback del Frontend PWA (`carfixpro.dev`)

```powershell
cd apps/web
npx wrangler deployments list
npx wrangler rollback --message "Rollback de emergencia Web"
```

Verificación inmediata:
```powershell
curl.exe -I https://carfixpro.dev
```
Debe responder `HTTP 200` con las cabeceras `Content-Security-Policy`, `Strict-Transport-Security` y `X-Frame-Options: DENY`.

## 3. Rollback en Git (Código Fuente)

```powershell
git revert <commit-defectuoso> --no-edit
git push origin main
```
Esto disparará `cd.yml`, el cual ejecutará `pnpm typecheck` + `pnpm test` antes de desplegar la versión corregida.

## 4. Base de Datos (Neon PostgreSQL)
- Política: todas las migraciones son aditivas (*expand-and-contract*) para que la versión anterior del código siga funcionando tras un rollback.
- Si se requiere restauración puntual (*Point-in-Time Recovery*), crear un *branch* de recuperación en **Neon Console → Branches → Restore** y validar antes de promover.
