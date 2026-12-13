import type { OperationalKpis, User, UserRole } from '@sgit/contracts';

export interface StoredUser extends User {
  passwordHash: string;
}

export interface StaffRepositoryPort {
  findByEmail(email: string): Promise<StoredUser | null>;
  findById(id: string): Promise<User | null>;
  listUsers(filter: { role?: UserRole; isActive?: boolean }): Promise<User[]>;
  createUser(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    role: UserRole;
  }): Promise<User>;
  registerClientUser(input: {
    email: string;
    passwordHash: string;
    fullName: string;
    documentNumber: string;
    phone: string;
  }): Promise<User>;
  updateUser(
    id: string,
    patch: { fullName?: string; role?: UserRole; isActive?: boolean },
  ): Promise<User | null>;
}

export interface KpiRepositoryPort {
  getOperationalKpis(from: string, to: string): Promise<OperationalKpis>;
}

export interface AvailableTechnician {
  id: string;
  fullName: string;
  activeRoadsideCount: number;
  activeOrderCount: number;
}

/**
 * Puerto inter-módulo expuesto por `staff` para que `roadside` y `orders`
 * consulten técnicos activos sin acceder a la tabla `users`.
 */
export interface TechnicianAvailabilityPort {
  getActiveTechniciansWithLoad(): Promise<AvailableTechnician[]>;
  isActiveTechnician(technicianId: string): Promise<boolean>;
}
