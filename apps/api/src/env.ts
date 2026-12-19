import type { NotificationQueueEvent } from '@sgit/contracts';

export interface HyperdriveBinding {
  connectionString: string;
}

export interface QueueBinding<T = unknown> {
  send(message: T): Promise<void>;
}

export interface AiRunResult {
  response?: string;
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
}

export interface AiBinding {
  run(
    model: string,
    inputs: {
      messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>;
      max_tokens?: number;
      stream?: boolean;
    },
  ): Promise<AiRunResult | string>;
}

export interface WorkerEnv {
  AI?: AiBinding;
  HYPERDRIVE?: HyperdriveBinding;
  HYPERDRIVE_READ?: HyperdriveBinding;
  NOTIFICATIONS_QUEUE?: QueueBinding<NotificationQueueEvent>;
  DATABASE_URL?: string;
  DATABASE_READ_REPLICA_URL?: string;
  UPSTASH_REDIS_REST_URL?: string;
  UPSTASH_REDIS_REST_TOKEN?: string;
  JWT_SECRET: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  ADMIN_ALERT_EMAIL?: string;
  R2_ACCOUNT_ID?: string;
  R2_ACCESS_KEY_ID?: string;
  R2_SECRET_ACCESS_KEY?: string;
  R2_BUCKET_NAME?: string;
  R2_PUBLIC_BASE_URL?: string;
  CORS_ORIGIN?: string;
  LOAD_TEST_KEY?: string;
  ENABLE_API_DOCS?: string;
}
