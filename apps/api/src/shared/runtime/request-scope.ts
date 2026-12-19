import { AsyncLocalStorage } from 'node:async_hooks';
import type { InventoryRepositoryPort } from '../../modules/inventory/application/ports.js';
import type { OrderRepositoryPort } from '../../modules/orders/application/ports.js';
import type { RoadsideRepositoryPort } from '../../modules/roadside/application/ports.js';
import type {
  KpiRepositoryPort,
  StaffRepositoryPort,
  TechnicianAvailabilityPort,
} from '../../modules/staff/application/ports.js';
import type { NotificationQueuePort } from '../queue/notification-queue.js';

export interface RequestScope {
  staffRepo: StaffRepositoryPort & TechnicianAvailabilityPort;
  kpiRepo: KpiRepositoryPort;
  inventoryRepo: InventoryRepositoryPort;
  ordersRepo: OrderRepositoryPort;
  roadsideRepo: RoadsideRepositoryPort;
  queue: NotificationQueuePort;
  readinessCheck: () => Promise<{ db: boolean; cache: boolean }>;
}

const requestScopeStorage = new AsyncLocalStorage<RequestScope>();

export function runWithRequestScope<T>(scope: RequestScope, fn: () => Promise<T>): Promise<T> {
  return requestScopeStorage.run(scope, fn);
}

function getRequestScope(): RequestScope {
  const scope = requestScopeStorage.getStore();
  if (!scope) {
    throw new Error('RequestScope no inicializado para esta solicitud');
  }
  return scope;
}

export function getScopedReadinessCheck(): () => Promise<{ db: boolean; cache: boolean }> {
  return getRequestScope().readinessCheck;
}

/**
 * Crea un proxy tipado que delega cada llamada al adaptador del request actual.
 * Permite compilar `createApp()` y todos los routers `OpenAPIHono` UNA sola vez por isolate
 * en Cloudflare Workers (reduciendo >70% el CPU por request) sin compartir sockets entre requests.
 */
export function createScopedPortProxy<T extends object>(
  selector: (scope: RequestScope) => T,
): T {
  return new Proxy({} as T, {
    get(_target, prop) {
      const instance = selector(getRequestScope());
      const value = Reflect.get(instance, prop, instance);
      if (typeof value === 'function') {
        return (...args: unknown[]) => Reflect.apply(value, instance, args);
      }
      return value;
    },
  });
}
