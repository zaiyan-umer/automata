import { z } from "zod";
import {
  ActionClassifierActionSchema,
  ActionClassifierHstoryMessageSchema,
} from "@/lib/types";
import { EvalConfigSchema, EvalDataCategories, EvalDatasetSchema } from "../types";

export const ClassifierEvalConfigSchema = EvalConfigSchema.extend({
  minAccuracy: z.number().min(0).max(1),
});
export type ClassifierEvalConfig = z.infer<typeof ClassifierEvalConfigSchema>;

export const ActionClassifierEvalTargetSchema = z.object({
  expectedAction: ActionClassifierActionSchema,
  category: EvalDataCategories,
});
export type ActionClassifierEvalTarget = z.infer<typeof ActionClassifierEvalTargetSchema>;

export const ClassifierTestCaseInputSchema = z.object({
  prompt: z.string(),
  messageHistory: z.array(ActionClassifierHstoryMessageSchema),
});
export type ClassifierTestCaseInput = z.infer<typeof ClassifierTestCaseInputSchema>;

export const ClassifierTestCaseSchema = z.object({
  input: ClassifierTestCaseInputSchema,
  target: ActionClassifierEvalTargetSchema,
});
export type ClassifierTestCase = z.infer<typeof ClassifierTestCaseSchema>;

export const ClassifierEvalDatasetSchema = EvalDatasetSchema.extend({
  config: ClassifierEvalConfigSchema,
  data: z.array(ClassifierTestCaseSchema),
});
export type ClassifierEvalDataset = z.infer<typeof ClassifierEvalDatasetSchema>;