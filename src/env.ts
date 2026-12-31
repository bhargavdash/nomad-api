import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  PORT: z.coerce.number().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),

  // Prisma database connection
  DATABASE_URL: z.string().min(1),

  // Optional — reserved for future server-side Supabase use (realtime/admin).
  // Place-image storage lives in nomad-agent (the single image writer); the
  // Node API only serves the stored URLs and does not resolve/upload images.
  SUPABASE_URL: z.string().url().optional(),
  SUPABASE_SECRET_KEY: z.string().min(1).optional(), // sb_secret_... (replaces legacy service_role JWT)

  // nomad-agent (Python FastAPI + LangGraph) integration
  // Base URL of the agent service. Local: http://localhost:8001.
  // Production: private GCP Cloud Run URL (*.run.app) of nomad-agent.
  AGENT_SERVICE_URL: z.string().url(),
  // Shared secret used to authenticate Node → Python calls via X-Internal-Secret.
  // Must byte-match nomad-agent/.env INTERNAL_AGENT_SECRET; mismatch → 401.
  INTERNAL_AGENT_SECRET: z.string().min(16),

  // Optional Cloud Tasks configuration (enabled in GCP Cloud Run production).
  // When CLOUD_TASKS_PROJECT and CLOUD_TASKS_QUEUE are unset (local dev),
  // dispatches fall back to direct HTTP POSTs to AGENT_SERVICE_URL.
  CLOUD_TASKS_PROJECT: z.string().min(1).optional(),
  CLOUD_TASKS_LOCATION: z.string().min(1).default('asia-northeast1'),
  CLOUD_TASKS_QUEUE: z.string().min(1).optional(),
  CLOUD_TASKS_SERVICE_ACCOUNT_EMAIL: z.string().email().optional(),

  // Comma-separated browser origins for CORS. React Native ignores CORS.
  CORS_ORIGINS: z.string().default('https://nomad-web-ten.vercel.app,http://localhost:3000'),
});

export const env = envSchema.parse(process.env);

export const corsOrigins: string[] = env.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
