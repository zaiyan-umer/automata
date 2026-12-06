import {z} from 'zod'

export const ActionClassifierActionSchema = z.enum([
  'CREATE_NEW',
  'UPDATE_EXISTING',
  'NEED_CLARIFICATION',
  'NOT_ALLOWED'
])
export type ActionClassifierActionType = z.infer<typeof ActionClassifierActionSchema>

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


export const IntentParserOptions = z.object({
  model: z.string().optional(),
  temperature: z.number().optional(),
  functionId: z.string().optional(),
  enableTelemetry: z.boolean().optional(),
})
export type IntentParserOptionsType = z.infer<typeof IntentParserOptions>

export const IntentParserActionTypeSchema = z.enum(["CREATE_NEW", "UPDATE_EXISTING"]);
export type IntentParserActionType = z.infer<typeof IntentParserActionTypeSchema>

export const IntentParserOutputSchema = z.object({
  intent: z.string().describe("Faithful restatement of ALL actions, services, conditions, and triggers explicitly mentioned by the user. Never compress or omit."),
  predictedNodes: z.array(z.string()).describe("An array of standard n8n node names required for this workflow."),
  suggestedName: z.string().describe("A short, descriptive name for the workflow based on the intent.")
})


export const RetrieverOptions = z.object({
  model: z.string().optional(),
  functionId: z.string().optional(),
  enableTelemetry: z.boolean().optional(),
  limit: z.number().int().positive().optional(),
  similarityThreshold: z.number().min(0).max(1).optional(),
})
export type RetrieverOptionsType = z.infer<typeof RetrieverOptions>