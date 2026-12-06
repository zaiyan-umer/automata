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

export const RetrieverOptions = z.object({
  model: z.string().optional(),
  functionId: z.string().optional(),
  enableTelemetry: z.boolean().optional(),
  limit: z.number().int().positive().optional(),
  similarityThreshold: z.number().min(0).max(1).optional(),
})
export type RetrieverOptionsType = z.infer<typeof RetrieverOptions>