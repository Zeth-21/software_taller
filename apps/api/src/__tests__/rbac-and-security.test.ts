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
