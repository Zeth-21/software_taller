import type {
  CreateUserRequest,
  KpiQuery,
  ListUsersQuery,
  LoginRequest,
  LoginResponse,
  OperationalKpis,
  RegisterClientRequest,
  UpdateUserRequest,
  User,
} from '@sgit/contracts';
import type { CachePort } from '../../../shared/cache/redis-cache.js';
import { Errors } from '../../../shared/errors/problem-details.js';
import { logJson } from '../../../shared/logging/logger.js';
import { JwtService } from '../domain/jwt-service.js';
import { hashPassword, verifyPassword } from '../domain/password-hasher.js';
import type { KpiRepositoryPort, StaffRepositoryPort } from './ports.js';

function defaultDateRange(query: KpiQuery): { from: string; to: string } {
  const now = new Date();
  const to = query.to ?? now.toISOString().slice(0, 10);
  const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const from = query.from ?? thirtyDaysAgo.toISOString().slice(0, 10);

  if (from > to) {
    throw Errors.badRequest('La fecha "from" no puede ser posterior a "to"');
  }
  return { from, to };
}

export class StaffService {
  private readonly jwtService: JwtService;

  constructor(
    private readonly staffRepo: StaffRepositoryPort,
    private readonly kpiRepo: KpiRepositoryPort,
    private readonly cache: CachePort,
    jwtSecret: string,
  ) {
    this.jwtService = new JwtService(jwtSecret);
  }

  public async login(input: LoginRequest): Promise<LoginResponse> {
    const stored = await this.staffRepo.findByEmail(input.email);
    if (!stored || !stored.isActive) {
      logJson('warn', 'auth_login_failed', {
        email: input.email,
        reason: !stored ? 'user_not_found' : 'user_inactive',
      });
      throw Errors.invalidCredentials();
    }

    const passwordOk = await verifyPassword(input.password, stored.passwordHash);
    if (!passwordOk) {
      logJson('warn', 'auth_login_failed', {
        email: input.email,
        userId: stored.id,
        reason: 'invalid_password',
      });
      throw Errors.invalidCredentials();
    }

    const { token, expiresIn } = await this.jwtService.sign({
      id: stored.id,
      email: stored.email,
      role: stored.role,
      fullName: stored.fullName,
    });

    const user: User = {
      id: stored.id,
      email: stored.email,
      fullName: stored.fullName,
      role: stored.role,
      isActive: stored.isActive,
      createdAt: stored.createdAt,
    };

    return {
      accessToken: token,
      tokenType: 'Bearer',
      expiresIn,
      user,
    };
  }

  public async registerClient(input: RegisterClientRequest): Promise<LoginResponse> {
    const existing = await this.staffRepo.findByEmail(input.email);
    if (existing) {
      throw Errors.conflict(
        '/errors/duplicate-email',
        'Duplicate Email',
        `Ya existe una cuenta registrada con el correo ${input.email}`,
      );
    }

    const passwordHash = await hashPassword(input.password);
    const created = await this.staffRepo.registerClientUser({
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      documentNumber: input.documentNumber,
      phone: input.phone,
    });

    const { token, expiresIn } = await this.jwtService.sign({
      id: created.id,
      email: created.email,
      role: created.role,
      fullName: created.fullName,
    });

    return {
      accessToken: token,
      tokenType: 'Bearer',
      expiresIn,
      user: created,
    };
  }

  public async getProfile(userId: string): Promise<User> {
    const user = await this.staffRepo.findById(userId);
    if (!user) {
      throw Errors.notFound('Usuario');
    }
    return user;
  }

  public async listUsers(query: ListUsersQuery): Promise<User[]> {
    return this.staffRepo.listUsers(query);
  }

  public async createUser(input: CreateUserRequest): Promise<User> {
    const existing = await this.staffRepo.findByEmail(input.email);
    if (existing) {
      throw Errors.conflict(
        '/errors/duplicate-email',
        'Duplicate Email',
        `Ya existe un usuario registrado con el correo ${input.email}`,
      );
    }
    const passwordHash = await hashPassword(input.password);
    const created = await this.staffRepo.createUser({
      email: input.email,
      passwordHash,
      fullName: input.fullName,
      role: input.role,
    });
    logJson('info', 'staff_user_created', {
      userId: created.id,
      role: created.role,
    });
    return created;
  }

  public async updateUser(id: string, patch: UpdateUserRequest): Promise<User> {
    const updated = await this.staffRepo.updateUser(id, patch);
    if (!updated) {
      throw Errors.notFound('Usuario');
    }
    if (patch.isActive === false) {
      await this.cache.set(`auth:revoked:${id}`, '1', 28_800);
    } else if (patch.isActive === true) {
      await this.cache.del(`auth:revoked:${id}`);
    }
    logJson('info', 'staff_user_updated', {
      userId: id,
      role: updated.role,
      isActive: updated.isActive,
    });
    return updated;
  }

  public async getOperationalKpis(query: KpiQuery): Promise<OperationalKpis> {
    const { from, to } = defaultDateRange(query);
    const cacheKey = `reports:kpis:${from}:${to}`;

    const cached = await this.cache.get<OperationalKpis>(cacheKey);
    if (cached) {
      return cached;
    }

    const kpis = await this.kpiRepo.getOperationalKpis(from, to);
    await this.cache.set(cacheKey, kpis, 60);
    return kpis;
  }
}
