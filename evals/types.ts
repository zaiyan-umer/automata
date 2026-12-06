import { z } from "zod";

export const EvalDataCategories = z.enum(["golden", "secondary", "negative"]);
export type EvalDataCategory = z.infer<typeof EvalDataCategories>;

export const EvalConfigSchema = z.object({
  model: z.string(),
  temperature: z.number(),
  threshold: z.number(),
  functionId: z.string(),
  enableTelemetry: z.boolean(),
});
export type EvalConfig = z.infer<typeof EvalConfigSchema>;

export const EvalDatasetSchema = z.object({
  config: EvalConfigSchema,
  data: z.array(z.unknown()),
});