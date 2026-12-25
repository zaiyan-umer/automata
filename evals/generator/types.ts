import { z } from "zod";
import { EvalConfigSchema, EvalDataCategories, EvalDatasetSchema } from "../types";

export const GeneratorEvalConfigSchema = EvalConfigSchema.extend({
  minAccuracy: z.number().min(0).max(1),
});
export type GeneratorEvalConfig = z.infer<typeof GeneratorEvalConfigSchema>;

const GeneratorRetrievedContextSchema = z.object({
  id: z.string(),
  nodeType: z.string(),
  displayName: z.string(),
  operation: z.string().nullable(),
  operationLabel: z.string().nullable(),
  docsUrl: z.string().nullable(),
  chunkText: z.string(),
  similarity: z.number(),
});

const GeneratorExpectedNodeSchema = z.object({
  nodeType: z.union([z.string(), z.array(z.string()).min(1)]),
  operation: z.string().optional(),
  field: z.union([z.string(), z.array(z.string()).min(1)]).optional(),
  aggregation: z.string().optional(),
  operator: z.string().optional(),
  value: z.union([z.string(), z.number(), z.boolean(), z.null()]).optional(),
  parameters: z.record(z.string(), z.unknown()).optional(),
  notification: z.object({
    textIncludes: z.array(z.string()).optional(),
  }).optional(),
});

const GeneratorExpectedRouteSchema = z.object({
  from: z.string(),
  output: z.number().int().nonnegative(),
  to: z.string(),
  reachable: z.boolean(),
});

const GeneratorExpectedWorkflowSchema = z.object({
  nodes: z.record(z.string(), GeneratorExpectedNodeSchema),
  routes: z.array(GeneratorExpectedRouteSchema),
});

export const GeneratorEvalTargetSchema = z.object({
  expectedWorkflow: GeneratorExpectedWorkflowSchema,
  category: EvalDataCategories,
});
export type GeneratorEvalTarget = z.infer<typeof GeneratorEvalTargetSchema>;

export const GeneratorTestCaseInputSchema = z.object({
  prompt: z.string(),
  intent: z.string(),
  predictedNodes: z.array(z.string()),
  retrievedContext: z.array(GeneratorRetrievedContextSchema),
});
export type GeneratorTestCaseInput = z.infer<typeof GeneratorTestCaseInputSchema>;

export const GeneratorTestCaseSchema = z.object({
  input: GeneratorTestCaseInputSchema,
  target: GeneratorEvalTargetSchema,
});
export type GeneratorTestCase = z.infer<typeof GeneratorTestCaseSchema>;

export const GeneratorEvalDatasetSchema = EvalDatasetSchema.extend({
  config: GeneratorEvalConfigSchema,
  data: z.array(GeneratorTestCaseSchema),
});
export type GeneratorEvalDataset = z.infer<typeof GeneratorEvalDatasetSchema>;
