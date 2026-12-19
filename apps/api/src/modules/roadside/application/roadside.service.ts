import type {
  AssignRoadsideTechnicianRequest,
  CreateRoadsideRequest,
  ListRoadsideQuery,
  RoadsideRequest,
  UpdateRoadsideStatusRequest,
  UpdateRoadsideStatusResponse,
  UserRole,
} from '@sgit/contracts';
import { Errors } from '../../../shared/errors/problem-details.js';
import type { CreateWorkOrderPort } from '../../orders/application/ports.js';
import type { TechnicianAvailabilityPort } from '../../staff/application/ports.js';
import { assertValidRoadsideTransition } from '../domain/roadside-state-machine.js';
import type { RoadsideRepositoryPort } from './ports.js';

export interface RoadsideActor {
  id: string;
  role: UserRole;
}

export class RoadsideService {
  constructor(
    private readonly repo: RoadsideRepositoryPort,
    private readonly techAvailability: TechnicianAvailabilityPort,
    private readonly workOrderCreator: CreateWorkOrderPort,
  ) {}

  public async list(query: ListRoadsideQuery, actor: RoadsideActor): Promise<RoadsideRequest[]> {
    return this.repo.list({
      status: query.status,
      ...(actor.role === 'TECNICO' ? { technicianId: actor.id } : {}),
      ...(actor.role === 'CLIENTE' ? { customerUserId: actor.id } : {}),
    });
  }

  public async create(
    input: CreateRoadsideRequest,
    actor: RoadsideActor,
  ): Promise<RoadsideRequest> {
    if (actor.role === 'CLIENTE') {
      const owns = await this.repo.verifyCustomerOwnsVehicle(
        actor.id,
        input.customerId,
        input.vehicleId,
      );
      if (!owns) {
        throw Errors.forbidden('Solo puede solicitar auxilio mecánico para sus propios vehículos');
      }
    }
    return this.repo.create(input);
  }

  public async assignTechnician(
    id: string,
    input: AssignRoadsideTechnicianRequest,
  ): Promise<RoadsideRequest> {
    const existing = await this.repo.findById(id);
    if (!existing) throw Errors.notFound('Solicitud de auxilio mecánico');

    assertValidRoadsideTransition(existing.status, 'ASIGNADO');

    let selectedTechnicianId = input.technicianId;
    if (selectedTechnicianId) {
      const valid = await this.techAvailability.isActiveTechnician(selectedTechnicianId);
      if (!valid) {
        throw Errors.badRequest('El técnico especificado no existe o no está activo');
      }
    } else {
      const candidates = await this.techAvailability.getActiveTechniciansWithLoad();
      const best = candidates[0];
      if (!best) {
        throw Errors.conflict(
          '/errors/no-technician-available',
          'No Technician Available',
          'No hay técnicos activos disponibles para asignar el auxilio vial',
        );
      }
      selectedTechnicianId = best.id;
    }

    const updated = await this.repo.assignTechnician(id, selectedTechnicianId);
    if (!updated) throw Errors.notFound('Solicitud de auxilio mecánico');
    return updated;
  }

  public async updateStatus(
    id: string,
    input: UpdateRoadsideStatusRequest,
    actor: RoadsideActor,
  ): Promise<UpdateRoadsideStatusResponse> {
    const existing = await this.repo.findById(id);
    if (!existing) throw Errors.notFound('Solicitud de auxilio mecánico');

    if (actor.role === 'TECNICO' && existing.technicianId !== actor.id) {
      throw Errors.forbidden('Solo el técnico asignado puede actualizar este auxilio vial');
    }

    assertValidRoadsideTransition(existing.status, input.status);

    if (input.status === 'EN_CAMINO') {
      const updated = await this.repo.updateStatus({ id, status: 'EN_CAMINO' });
      if (!updated) throw Errors.notFound('Solicitud de auxilio mecánico');
      return { roadside: updated, workOrder: null };
    }

    // TRASLADADO_A_TALLER -> Conversión automática a Orden de Trabajo en RECEPCION
    const workOrder = await this.workOrderCreator.createOrderFromRoadside({
      vehicleId: existing.vehicleId,
      technicianId: existing.technicianId,
      problemDescription:
        input.problemDescription ??
        `Ingreso desde Auxilio Mecánico Vial (${existing.addressRef})`,
      actorId: actor.id,
    });

    const updated = await this.repo.updateStatus({
      id,
      status: 'TRASLADADO_A_TALLER',
      workOrderId: workOrder.id,
    });
    if (!updated) {
      throw Errors.conflict(
        '/errors/roadside-already-converted',
        'Roadside Already Converted',
        'Esta solicitud de auxilio ya fue convertida a orden de trabajo concurrentemente',
      );
    }

    return {
      roadside: updated,
      workOrder,
    };
  }
}
