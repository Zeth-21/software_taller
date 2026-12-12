import type { CreateRoadsideRequest, RoadsideRequest, RoadsideStatus } from '@sgit/contracts';

export interface RoadsideRepositoryPort {
  list(filter: {
    status?: RoadsideStatus;
    technicianId?: string;
    customerUserId?: string;
  }): Promise<RoadsideRequest[]>;
  findById(id: string): Promise<RoadsideRequest | null>;
  create(input: CreateRoadsideRequest): Promise<RoadsideRequest>;
  assignTechnician(id: string, technicianId: string): Promise<RoadsideRequest | null>;
  updateStatus(params: {
    id: string;
    status: RoadsideStatus;
    workOrderId?: string;
  }): Promise<RoadsideRequest | null>;
  verifyCustomerOwnsVehicle(userId: string, customerId: string, vehicleId: string): Promise<boolean>;
}
