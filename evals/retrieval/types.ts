import { z } from "zod";
import { EvalConfigSchema, EvalDataCategories, EvalDatasetSchema } from "../types";

export const RetrieverEvalConfigSchema = EvalConfigSchema.extend({
  similarityThreshold: z.number().min(0).max(1),
  minRecall: z.number().min(0).max(1),
  limit: z.number().int().positive().optional(),
});
export type RetrieverEvalConfig = z.infer<typeof RetrieverEvalConfigSchema>;

const RetrieverEvalPredictionSchema = z.object({
  nodeType: z.string().describe("Canonical n8n node type expected in the retrieved chunks."),
  operation: z.string().describe("Operation identifier expected for this node's retrieved chunk.").optional(),
});

export type RetrieverEvalPrediction = z.infer<typeof RetrieverEvalPredictionSchema>

export const RetrieverEvalTargetSchema = z.object({
  expected: z.array(RetrieverEvalPredictionSchema),
  category: EvalDataCategories,
});
export type RetrieverEvalTarget = z.infer<typeof RetrieverEvalTargetSchema>;

export const RetrieverTestCaseInputSchema = z.object({
  predictedNodes: z.array(z.string().describe("An n8n node display name, such as Google Sheets.")),
  intent: z.string().describe("Workflow intent text used with the predicted nodes to search node documentation."),
});
export type RetrieverTestCaseInput = z.infer<typeof RetrieverTestCaseInputSchema>;

export const RetrieverTestCaseSchema = z.object({
  input: RetrieverTestCaseInputSchema,
  target: RetrieverEvalTargetSchema,
});
export type RetrieverTestCase = z.infer<typeof RetrieverTestCaseSchema>;

export const RetrieverEvalDatasetSchema = EvalDatasetSchema.extend({
  config: RetrieverEvalConfigSchema,
  data: z.array(RetrieverTestCaseSchema),
});
export type RetrieverEvalDataset = z.infer<typeof RetrieverEvalDatasetSchema>;