import {z} from 'zod'

export const EvalDataCategories = z.enum(["golden", "secondary", "negative"])

export const ActionClassifierOutputSchema = z.enum(['CREATE_NEW', 'UPDATE_EXISTING', 'NOT_ALLOWED'])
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
  functionId: z.string().optional()
})
export type ClassifyActionOptions = z.infer<typeof ActionClassifierOptions>

export const ActionClassifierEvalDataSchema = z.object({
  prompt: z.string("The last user message"),
  messageHistory: z.array(ActionClassifierHstoryMessageSchema),
  options: ActionClassifierOptions
})
export type ActionClassifierEvalData = z.infer<typeof ActionClassifierEvalDataSchema>

export const ActionClassifierEvalTargetSchema = z.object({
  expectedAction: ActionClassifierOutputSchema,
  category: EvalDataCategories
})
export type ActionClassifierEvalTarget = z.infer<typeof ActionClassifierEvalTargetSchema>