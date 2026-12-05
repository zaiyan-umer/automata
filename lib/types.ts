import {z} from 'zod'

export const EvalDataCategories = z.enum(["golden", "secondary", "negative"])

export const ActionClassifierActionSchema = z.enum([
  'CREATE_NEW',
  'UPDATE_EXISTING',
  'NEED_CLARIFICATION',
  'NOT_ALLOWED'
])

export const ActionClassifierOutputSchema = z.object({
  actionType: ActionClassifierActionSchema,
  reason: z.string()
    .min(1)
    .max(240)
    .describe("A concise user-facing explanation or clarifying question.")
})
export type ActionClassifierOutputType = z.infer<typeof ActionClassifierOutputSchema>


export const ActionClassifierHstoryMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string().describe("The message content"),
  workflowId: z.string("Optional Workflow").optional()
})
export type ActionClassifierHistoryMessageType = z.infer<typeof ActionClassifierHstoryMessageSchema>


export const ActionClassifierOptions = z.object({
  model: z.string().optional(),
  temperature: z.number().optional(),
  functionId: z.string().optional(),
  enableTelemetry: z.boolean().optional()
})
export type ClassifyActionOptions = z.infer<typeof ActionClassifierOptions>


export const ClassifierEvalConfigSchema = ActionClassifierOptions
  .extend({ threshold: z.number() })
  .required();
export type ClassifierEvalConfig = z.infer<typeof ClassifierEvalConfigSchema>


export const ActionClassifierEvalTargetSchema = z.object({
  expectedAction: ActionClassifierActionSchema,
  category: EvalDataCategories
})
export type ActionClassifierEvalTarget = z.infer<typeof ActionClassifierEvalTargetSchema>


export const ClassifierTestCaseSchema = z.object({
  prompt: z.string(),
  messageHistory: z.array(ActionClassifierHstoryMessageSchema),
  target: ActionClassifierEvalTargetSchema,
});
export type ClassifierTestCase = z.infer<typeof ClassifierTestCaseSchema>


export const ClassifierEvalDatasetSchema = z.object({
  config: ClassifierEvalConfigSchema,
  data: z.array(ClassifierTestCaseSchema),
});
export type ClassifierEvalDataset = z.infer<typeof ClassifierEvalDatasetSchema>