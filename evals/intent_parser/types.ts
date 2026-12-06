import { z } from "zod";
import { EvalConfigSchema, EvalDataCategories, EvalDatasetSchema } from "../types";
import { ActionClassifierHstoryMessageSchema, IntentParserActionTypeSchema } from "@/lib/types";

export const ParserEvalConfigSchema = EvalConfigSchema.extend({
  minRecall: z.number().min(0).max(1),
});
export type ParserEvalConfig = z.infer<typeof ParserEvalConfigSchema>;

const ParserEvalPredictionSchema = z.object({
  predictedNodes: z.array(z.string()),
  acceptableNodeAlternatives: z.array(z.array(z.string().min(1)).min(1)).optional(),
});

export type ParserEvalPrediction = z.infer<typeof ParserEvalPredictionSchema>

export const ParserEvalTargetSchema = z.object({
  expected: ParserEvalPredictionSchema,
  category: EvalDataCategories,
});
export type ParserEvalTarget = z.infer<typeof ParserEvalTargetSchema>;

export const ParserTestCaseInputSchema = z.object({
    prompt: z.string(),
    actionType: IntentParserActionTypeSchema,
    messageHistory: z.array(ActionClassifierHstoryMessageSchema),
});
export type ParserTestCaseInput = z.infer<typeof ParserTestCaseInputSchema>;

export const ParserTestCaseSchema = z.object({
  input: ParserTestCaseInputSchema,
  target: ParserEvalTargetSchema,
});
export type ParserTestCase = z.infer<typeof ParserTestCaseSchema>;

export const ParserEvalDatasetSchema = EvalDatasetSchema.extend({
  config: ParserEvalConfigSchema,
  data: z.array(ParserTestCaseSchema),
});
export type ParserEvalDataset = z.infer<typeof ParserEvalDatasetSchema>;