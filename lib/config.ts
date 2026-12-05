import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url().optional(),
  GOOGLE_GENERATIVE_AI_API_KEY: z.string().min(1).optional(),
  LMNR_PROJECT_API_KEY: z.string().min(1).optional(),
  N8N_URL: z.string().url().optional(),
  N8N_API_KEY: z.string().min(1).optional(),
  JWT_SECRET: z.string().min(32).optional(),
  TEXT_EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
  GENERAL_MODEL: z.string().default("gemini-3.1-flash-lite-preview"),
  WORKFLOW_MODEL: z.string().default("gemini-3.5-flash"),
  CRITIC_MODEL: z.string().default("gemini-2.5-flash"),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.warn('[Config] Environment validation failed:', parsed.error.flatten().fieldErrors);
}

const fallbackEnv = {
  DATABASE_URL: undefined,
  GOOGLE_GENERATIVE_AI_API_KEY: undefined,
  LMNR_PROJECT_API_KEY: undefined,
  N8N_URL: undefined,
  N8N_API_KEY: undefined,
  JWT_SECRET: undefined,
  TEXT_EMBEDDING_MODEL: "gemini-embedding-001",
  GENERAL_MODEL: "gemini-3.1-flash-lite-preview",
  WORKFLOW_MODEL: "gemini-3.5-flash",
  CRITIC_MODEL: "gemini-2.5-flash",
  NODE_ENV: "development" as const,
};

export const env = (parsed.data ?? fallbackEnv) as z.infer<typeof envSchema> & {
  TEXT_EMBEDDING_MODEL: string;
  GENERAL_MODEL: string;
  WORKFLOW_MODEL: string;
  CRITIC_MODEL: string;
  NODE_ENV: "development" | "production" | "test";
};

export const MODEL_DEFAULTS = {
  EMBEDDING: env.TEXT_EMBEDDING_MODEL,
  GENERAL: env.GENERAL_MODEL,
  WORKFLOW: env.WORKFLOW_MODEL,
  CRITIC: env.CRITIC_MODEL,
} as const;

const REQUIRED_VARS = [
  'DATABASE_URL',
  'GOOGLE_GENERATIVE_AI_API_KEY',
  'N8N_URL',
  'N8N_API_KEY',
  'JWT_SECRET',
] as const;

export function validateRequiredEnv(): void {
  const missing = REQUIRED_VARS.filter(key => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }
}