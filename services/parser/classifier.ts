import { ACTION_CLASSIFIER_PROMPT } from "@/utils/prompts";
import { ActionClassifierHistoryMessageType, ActionClassifierOutputSchema, ActionClassifierOutputType, ClassifyActionOptions } from "@/utils/types";
import { google } from "@ai-sdk/google";
import { Laminar, getTracer } from '@lmnr-ai/lmnr';
import { generateObject } from "ai";
import { z } from "zod";

Laminar.initialize({
  projectApiKey: process.env.LMNR_PROJECT_API_KEY
})

export async function classifyAction(message: string, history: ActionClassifierHistoryMessageType[], options: ClassifyActionOptions = {})
: Promise<ActionClassifierOutputType> {

  const {
    model = process.env.GENERAL_MODEL || "gemini-3.1-flash-lite-preview",
    temperature = 0.2,
    functionId = 'action_classifier',
  } = options;

  const messagesArray = history.map(msg => ({
    role: msg.role as 'user' | 'assistant',
    content: msg.content
  }));
  messagesArray.push({ role: 'user', content: message });

  if (!message?.trim()) return "NOT_ALLOWED";

  const { object } = await generateObject({
    model: google(model || process.env.GENERAL_MODEL || "gemini-3.1-flash-lite-preview"),
    system: ACTION_CLASSIFIER_PROMPT,
    temperature,
    messages: messagesArray,
    schema: z.object({
      actionType: ActionClassifierOutputSchema.describe("Whether to create a new workflow, update an existing one, or forbid the next step.")
    }),
    experimental_telemetry: {
      isEnabled: functionId === "action_classifier" ? true : false,
      functionId,
      tracer: getTracer()
    }
  });

  return object.actionType;
}
