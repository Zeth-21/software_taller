import type { ProblemDetails } from '@sgit/contracts';

export interface ValidationIssue {
  path: string;
  message: string;
}

export class AppError extends Error {
  public readonly type: string;
  public readonly title: string;
  public readonly status: number;
  public readonly detail?: string;
  public readonly errors?: ValidationIssue[];

  constructor(params: {
    type: string;
    title: string;
    status: number;
    detail?: string;
    errors?: ValidationIssue[];
  }) {
    super(params.detail ?? params.title);
    this.name = 'AppError';
    this.type = params.type;
    this.title = params.title;
    this.status = params.status;
    this.detail = params.detail;
    this.errors = params.errors;
  }

  public toProblemDetails(instance: string, requestId?: string): ProblemDetails {
    return {
      type: this.type,
      title: this.title,
      status: this.status,
      ...(this.detail !== undefined ? { detail: this.detail } : {}),
      instance,
      ...(requestId !== undefined ? { requestId } : {}),
      ...(this.errors !== undefined && this.errors.length > 0 ? { errors: this.errors } : {}),
    };
  }
}

export const Errors = {
  badRequest: (detail: string, errors?: ValidationIssue[]): AppError =>
    new AppError({
      type: '/errors/validation-error',
      title: 'Validation Error',
      status: 400,
      detail,
      errors,
    }),

  unauthorized: (detail = 'Credenciales o token de acceso inválido'): AppError =>
    new AppError({
      type: '/errors/unauthorized',
      title: 'Unauthorized',
      status: 401,
      detail,
    }),

  invalidCredentials: (): AppError =>
    new AppError({
      type: '/errors/invalid-credentials',
      title: 'Invalid Credentials',
      status: 401,
      detail: 'Email o contraseña incorrectos, o cuenta desactivada',
    }),

  forbidden: (detail = 'No cuenta con permisos para realizar esta acción'): AppError =>
    new AppError({
      type: '/errors/forbidden',
      title: 'Forbidden',
      status: 403,
      detail,
    }),

  notFound: (resource: string): AppError =>
    new AppError({
      type: '/errors/not-found',
      title: 'Resource Not Found',
      status: 404,
      detail: `${resource} no encontrado`,
    }),

  conflict: (type: string, title: string, detail: string): AppError =>
    new AppError({ type, title, status: 409, detail }),

  insufficientStock: (sku: string, requested: number): AppError =>
    new AppError({
      type: '/errors/insufficient-stock',
      title: 'Insufficient Stock',
      status: 409,
      detail: `Stock insuficiente para el repuesto ${sku} (solicitado: ${requested})`,
    }),

  unprocessable: (type: string, title: string, detail: string): AppError =>
    new AppError({ type, title, status: 422, detail }),
};
