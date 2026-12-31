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

  // nomad-agent (Python FastAPI + LangGraph) integration — see FRONTEND_INTEGRATION_PLAN.md
  // Base URL of the agent service. Local: http://localhost:8001.
  // Production: Railway private-network hostname of nomad-agent (not the public
  // Cloudflare API domain). Keep the existing Railway value; do not point this
  // at https://api.coredeploy.site.
  AGENT_SERVICE_URL: z.string().url(),
  // Shared secret used to authenticate Node → Python calls. Must byte-match
  // nomad-agent/.env INTERNAL_AGENT_SECRET; mismatch results in 401 + failed trip.
  INTERNAL_AGENT_SECRET: z.string().min(16),

  // Comma-separated browser origins for CORS. React Native ignores CORS.
  // Default keeps the current Vercel frontend and local Next.js origin, and
  // allows a future https://nomad.coredeploy.site frontend without a code change.
  CORS_ORIGINS: z
    .string()
    .default(
      'https://nomad-web-ten.vercel.app,http://localhost:3000,https://nomad.coredeploy.site',
    ),
});

export const env = envSchema.parse(process.env);

export const corsOrigins: string[] = env.CORS_ORIGINS.split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
