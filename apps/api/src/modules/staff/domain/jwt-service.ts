import type { UserRole } from '@sgit/contracts';

export interface AuthTokenPayload {
  sub: string;
  email: string;
  role: UserRole;
  fullName: string;
  iat: number;
  exp: number;
}

function base64UrlEncode(input: Uint8Array): string {
  let binary = '';
  for (const byte of input) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlDecode(input: string): Uint8Array {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify'],
  );
}

export class JwtService {
  private readonly defaultTtlSeconds = 8 * 60 * 60; // 8h

  constructor(private readonly secret: string) {}

  public async sign(
    user: { id: string; email: string; role: UserRole; fullName: string },
    ttlSeconds = this.defaultTtlSeconds,
  ): Promise<{ token: string; expiresIn: number }> {
    const now = Math.floor(Date.now() / 1000);
    const header = { alg: 'HS256', typ: 'JWT' };
    const payload: AuthTokenPayload = {
      sub: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
      iat: now,
      exp: now + ttlSeconds,
    };

    const encodedHeader = base64UrlEncode(new TextEncoder().encode(JSON.stringify(header)));
    const encodedPayload = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
    const signingInput = `${encodedHeader}.${encodedPayload}`;

    const key = await importHmacKey(this.secret);
    const signature = await crypto.subtle.sign(
      'HMAC',
      key,
      new TextEncoder().encode(signingInput),
    );
    const encodedSig = base64UrlEncode(new Uint8Array(signature));

    return {
      token: `${signingInput}.${encodedSig}`,
      expiresIn: ttlSeconds,
    };
  }

  public async verify(token: string): Promise<AuthTokenPayload | null> {
    const segments = token.split('.');
    if (segments.length !== 3) return null;

    const [encodedHeader, encodedPayload, encodedSig] = segments;
    if (!encodedHeader || !encodedPayload || !encodedSig) return null;

    const signingInput = `${encodedHeader}.${encodedPayload}`;
    const key = await importHmacKey(this.secret);

    let sigBytes: Uint8Array;
    try {
      sigBytes = base64UrlDecode(encodedSig);
    } catch {
      return null;
    }

    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      sigBytes,
      new TextEncoder().encode(signingInput),
    );
    if (!valid) return null;

    try {
      const json = new TextDecoder().decode(base64UrlDecode(encodedPayload));
      const payload = JSON.parse(json) as AuthTokenPayload;
      const now = Math.floor(Date.now() / 1000);
      if (typeof payload.exp !== 'number' || payload.exp <= now) return null;
      if (!payload.sub || !payload.email || !payload.role) return null;
      return payload;
    } catch {
      return null;
    }
  }
}
