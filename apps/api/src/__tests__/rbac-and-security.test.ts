import { RegisterClientRequestSchema } from '@sgit/contracts';
import { describe, expect, it } from 'vitest';
import { JwtService } from '../modules/staff/domain/jwt-service.js';
import { hashPassword, verifyPassword } from '../modules/staff/domain/password-hasher.js';
import { hasAnyRole, RBAC } from '../modules/staff/domain/rbac.js';

describe('Password Hashing (PBKDF2-SHA256)', () => {
  it('genera hashes con salt único y verifica correctamente', async () => {
    const hash1 = await hashPassword('Taller2026!');
    const hash2 = await hashPassword('Taller2026!');

    expect(hash1).not.toBe(hash2);
    expect(hash1.startsWith('pbkdf2_sha256$100000$')).toBe(true);
    expect(await verifyPassword('Taller2026!', hash1)).toBe(true);
    expect(await verifyPassword('WrongPass!', hash1)).toBe(false);
  });
});

describe('JWT Service (HS256 Web Crypto)', () => {
  const jwt = new JwtService('super-secret-test-key-minimum-32-bytes-long');

  it('firma y verifica un token válido', async () => {
    const { token, expiresIn } = await jwt.sign({
      id: '11111111-1111-4111-8111-111111111111',
      email: 'admin@autoservicio.pe',
      role: 'ADMIN',
      fullName: 'Admin',
    });

    expect(expiresIn).toBe(28800);
    const payload = await jwt.verify(token);
    expect(payload?.email).toBe('admin@autoservicio.pe');
    expect(payload?.role).toBe('ADMIN');
  });

  it('rechaza tokens manipulados o expirados', async () => {
    const { token } = await jwt.sign(
      {
        id: '11111111-1111-4111-8111-111111111111',
        email: 'admin@autoservicio.pe',
        role: 'ADMIN',
        fullName: 'Admin',
      },
      -10,
    );
    expect(await jwt.verify(token)).toBeNull();

    const { token: valid } = await jwt.sign({
      id: '11111111-1111-4111-8111-111111111111',
      email: 'admin@autoservicio.pe',
      role: 'ADMIN',
      fullName: 'Admin',
    });
    expect(await jwt.verify(`${valid}tampered`)).toBeNull();
  });
});

describe('RBAC Policy', () => {
  it('valida correctamente la jerarquía de permisos', () => {
    expect(hasAnyRole('ADMIN', RBAC.ADMIN_ONLY)).toBe(true);
    expect(hasAnyRole('RECEPCION', RBAC.ADMIN_ONLY)).toBe(false);
    expect(hasAnyRole('TECNICO', RBAC.WORKSHOP_TEAM)).toBe(true);
    expect(hasAnyRole('CLIENTE', RBAC.WORKSHOP_TEAM)).toBe(false);
  });
});

describe('RegisterClientRequestSchema (Validación estricta DNI, Celular y Contraseña)', () => {
  const validPayload = {
    fullName: 'Juan Pérez',
    documentNumber: '45678912',
    phone: '916863361',
    email: 'juan.perez@correo.pe',
    password: 'Password2026!',
  };

  it('acepta un DNI de 8 dígitos, celular de 9 dígitos que inicia en 9 y contraseña segura', () => {
    expect(RegisterClientRequestSchema.safeParse(validPayload).success).toBe(true);
  });

  it('rechaza DNI distinto de 8 dígitos o con letras', () => {
    expect(
      RegisterClientRequestSchema.safeParse({ ...validPayload, documentNumber: '1234567' }).success,
    ).toBe(false);
    expect(
      RegisterClientRequestSchema.safeParse({ ...validPayload, documentNumber: '123456789' })
        .success,
    ).toBe(false);
    expect(
      RegisterClientRequestSchema.safeParse({ ...validPayload, documentNumber: '1234567A' })
        .success,
    ).toBe(false);
  });

  it('rechaza celular que no tenga 9 dígitos o no empiece con 9', () => {
    expect(
      RegisterClientRequestSchema.safeParse({ ...validPayload, phone: '816863361' }).success,
    ).toBe(false);
    expect(
      RegisterClientRequestSchema.safeParse({ ...validPayload, phone: '91686336' }).success,
    ).toBe(false);
    expect(
      RegisterClientRequestSchema.safeParse({ ...validPayload, phone: '9168633610' }).success,
    ).toBe(false);
  });

  it('rechaza contraseñas débiles sin mayúscula, minúscula, número o símbolo', () => {
    expect(
      RegisterClientRequestSchema.safeParse({ ...validPayload, password: 'password123!' }).success,
    ).toBe(false);
    expect(
      RegisterClientRequestSchema.safeParse({ ...validPayload, password: 'Password123' }).success,
    ).toBe(false);
    expect(
      RegisterClientRequestSchema.safeParse({ ...validPayload, password: 'Password!' }).success,
    ).toBe(false);
  });
});
