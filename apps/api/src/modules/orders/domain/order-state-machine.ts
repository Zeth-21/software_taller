import type { UserRole, WorkOrderStatus } from '@sgit/contracts';
import { Errors } from '../../../shared/errors/problem-details.js';

const ALLOWED_TRANSITIONS: Record<WorkOrderStatus, readonly WorkOrderStatus[]> = {
  RECEPCION: ['DIAGNOSTICO', 'CANCELADA_SIN_REPARACION'],
  DIAGNOSTICO: ['PENDIENTE_APROBACION', 'CANCELADA_SIN_REPARACION'],
  PENDIENTE_APROBACION: ['EN_REPARACION', 'CANCELADA_SIN_REPARACION'],
  EN_REPARACION: ['LISTO_PARA_ENTREGA'],
  LISTO_PARA_ENTREGA: ['ENTREGADO'],
  ENTREGADO: [],
  CANCELADA_SIN_REPARACION: [],
};

const TRANSITION_ROLES: Record<string, readonly UserRole[]> = {
  'RECEPCION->DIAGNOSTICO': ['ADMIN', 'RECEPCION', 'TECNICO'],
  'RECEPCION->CANCELADA_SIN_REPARACION': ['ADMIN', 'RECEPCION'],
  'DIAGNOSTICO->PENDIENTE_APROBACION': ['ADMIN', 'RECEPCION', 'TECNICO'],
  'DIAGNOSTICO->CANCELADA_SIN_REPARACION': ['ADMIN', 'RECEPCION'],
  'PENDIENTE_APROBACION->EN_REPARACION': ['ADMIN', 'RECEPCION', 'CLIENTE'],
  'PENDIENTE_APROBACION->CANCELADA_SIN_REPARACION': ['ADMIN', 'RECEPCION', 'CLIENTE'],
  'EN_REPARACION->LISTO_PARA_ENTREGA': ['ADMIN', 'TECNICO'],
  'LISTO_PARA_ENTREGA->ENTREGADO': ['ADMIN', 'RECEPCION'],
};

export function isTerminalStatus(status: WorkOrderStatus): boolean {
  return status === 'ENTREGADO' || status === 'CANCELADA_SIN_REPARACION';
}

export function canTransitionStatus(from: WorkOrderStatus, to: WorkOrderStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function assertValidOrderTransition(params: {
  from: WorkOrderStatus;
  to: WorkOrderStatus;
  actorRole: UserRole;
  technicianId: string | null;
  quoteApproved: boolean;
  diagnosisNotes: string | null;
  notes?: string;
}): void {
  if (!canTransitionStatus(params.from, params.to)) {
    throw Errors.unprocessable(
      '/errors/invalid-state-transition',
      'Invalid State Transition',
      `Transición no permitida de ${params.from} a ${params.to}`,
    );
  }

  const key = `${params.from}->${params.to}`;
  const allowedRoles = TRANSITION_ROLES[key] ?? [];
  if (!allowedRoles.includes(params.actorRole)) {
    throw Errors.forbidden(
      `El rol ${params.actorRole} no puede ejecutar la transición ${params.from} → ${params.to}`,
    );
  }

  if (params.to === 'DIAGNOSTICO' && !params.technicianId) {
    throw Errors.unprocessable(
      '/errors/technician-required',
      'Technician Required',
      'Debe asignar un técnico responsable antes de pasar la orden a DIAGNOSTICO',
    );
  }

  if (params.to === 'PENDIENTE_APROBACION' && (!params.diagnosisNotes || params.diagnosisNotes.trim().length < 5)) {
    throw Errors.unprocessable(
      '/errors/diagnosis-required',
      'Diagnosis Required',
      'Debe registrar el diagnóstico antes de pasar a PENDIENTE_APROBACION',
    );
  }

  if (params.to === 'EN_REPARACION' && !params.quoteApproved) {
    throw Errors.unprocessable(
      '/errors/quote-not-approved',
      'Quote Not Approved',
      'El cliente debe aprobar la cotización antes de iniciar la reparación',
    );
  }

  if (
    params.to === 'CANCELADA_SIN_REPARACION' &&
    params.from !== 'PENDIENTE_APROBACION' &&
    (!params.notes || params.notes.trim().length < 3)
  ) {
    throw Errors.badRequest('Debe indicar un motivo (notes) al cancelar la orden');
  }
}
