export const PIPELINE_CONFIG = {
  MAX_RETRIES: 3,
  SIMILARITY_THRESHOLD: 0.60,
  RETRIEVAL_LIMIT: 3,
  INGESTION_BATCH_SIZE: 100,
} as const;

export const MODEL_DEFAULTS = {
  GENERAL: "gemini-3.1-flash-lite-preview",
  WORKFLOW: "gemini-3.5-flash",
  CRITIC: "gemini-2.5-flash",
  EMBEDDING: "gemini-embedding-001",
} as const;