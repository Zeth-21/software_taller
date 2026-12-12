import type { PresignPhotoResponse } from '@sgit/contracts';

export interface ObjectStoragePort {
  createPresignedUploadUrl(params: {
    orderId: string;
    contentType: 'image/jpeg' | 'image/png' | 'image/webp';
    fileSizeBytes: number;
  }): Promise<PresignPhotoResponse>;
}

const MIME_TO_EXT: Record<'image/jpeg' | 'image/png' | 'image/webp', string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

async function sha256Hex(input: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(hash))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function hmacSha256(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const rawKey = key instanceof Uint8Array ? key : new Uint8Array(key);
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    rawKey,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(data));
}

async function hmacSha256Hex(key: ArrayBuffer, data: string): Promise<string> {
  const sig = await hmacSha256(key, data);
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Generador de URLs firmadas AWS SigV4 para Cloudflare R2 usando Web Crypto API
 * (sin dependencias Node pesadas, 100% nativo en Cloudflare Workers).
 */
export class CloudflareR2Presigner implements ObjectStoragePort {
  private readonly expiresInSeconds = 300;

  constructor(
    private readonly config: {
      accountId?: string;
      accessKeyId?: string;
      secretAccessKey?: string;
      bucketName: string;
      publicBaseUrl: string;
    },
  ) {}

  public async createPresignedUploadUrl(params: {
    orderId: string;
    contentType: 'image/jpeg' | 'image/png' | 'image/webp';
    fileSizeBytes: number;
  }): Promise<PresignPhotoResponse> {
    const ext = MIME_TO_EXT[params.contentType];
    const key = `orders/${params.orderId}/${crypto.randomUUID()}.${ext}`;
    const publicUrl = `${this.config.publicBaseUrl.replace(/\/$/, '')}/${key}`;

    if (
      !this.config.accountId ||
      !this.config.accessKeyId ||
      !this.config.secretAccessKey
    ) {
      return {
        uploadUrl: `${publicUrl}?mock-presigned=true&expires=${this.expiresInSeconds}`,
        key,
        publicUrl,
        expiresInSeconds: this.expiresInSeconds,
      };
    }

    const host = `${this.config.accountId}.r2.cloudflarestorage.com`;
    const region = 'auto';
    const service = 's3';
    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
    const dateStamp = amzDate.slice(0, 8);
    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
    const credential = `${this.config.accessKeyId}/${credentialScope}`;

    const canonicalUri = `/${this.config.bucketName}/${key}`;
    const queryParams = new URLSearchParams({
      'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
      'X-Amz-Credential': credential,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': String(this.expiresInSeconds),
      'X-Amz-SignedHeaders': 'content-type;host',
    });
    queryParams.sort();

    const canonicalQueryString = queryParams.toString();
    const canonicalHeaders = `content-type:${params.contentType}\nhost:${host}\n`;
    const signedHeaders = 'content-type;host';
    const canonicalRequest = [
      'PUT',
      canonicalUri,
      canonicalQueryString,
      canonicalHeaders,
      signedHeaders,
      'UNSIGNED-PAYLOAD',
    ].join('\n');

    const stringToSign = [
      'AWS4-HMAC-SHA256',
      amzDate,
      credentialScope,
      await sha256Hex(canonicalRequest),
    ].join('\n');

    const kDate = await hmacSha256(new TextEncoder().encode(`AWS4${this.config.secretAccessKey}`), dateStamp);
    const kRegion = await hmacSha256(kDate, region);
    const kService = await hmacSha256(kRegion, service);
    const kSigning = await hmacSha256(kService, 'aws4_request');
    const signature = await hmacSha256Hex(kSigning, stringToSign);

    const uploadUrl = `https://${host}${canonicalUri}?${canonicalQueryString}&X-Amz-Signature=${signature}`;

    return {
      uploadUrl,
      key,
      publicUrl,
      expiresInSeconds: this.expiresInSeconds,
    };
  }
}
