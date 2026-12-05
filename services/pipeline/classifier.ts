import { ACTION_CLASSIFIER_PROMPT } from "@/lib/prompts";
import { ActionClassifierHistoryMessageType, ActionClassifierOutputSchema, ActionClassifierOutputType, ClassifyActionOptions } from "@/lib/types";
import { google } from "@ai-sdk/google";
import { getTracer } from '@lmnr-ai/lmnr';
import { generateText, Output } from "ai";
import { initializeLaminar } from "@/lib/observability";
import { MODEL_DEFAULTS } from '@/lib/config';

initializeLaminar();

export async function classifyAction(message: string, history: ActionClassifierHistoryMessageType[], options: ClassifyActionOptions = {})
: Promise<ActionClassifierOutputType> {

  const {
    model = MODEL_DEFAULTS.GENERAL,
    temperature = 0.2,
    functionId = 'action_classifier',
    enableTelemetry = true,
  } = options;

  const messagesArray = history.map(msg => ({
    role: msg.role as 'user' | 'assistant',
    content: msg.content
  }));
  messagesArray.push({ role: 'user', content: message });

  if (!message?.trim()) return "NOT_ALLOWED";

  const res  = await generateText({
    model: google(model || MODEL_DEFAULTS.GENERAL),
    system: ACTION_CLASSIFIER_PROMPT,
    temperature,
    messages: messagesArray,
    output: Output.choice({
      name: "action_classifier",
      options: ActionClassifierOutputSchema.options,
      description: "Whether to create a new workflow, update an existing one, or forbid the next step.",
    }),
    experimental_telemetry: {
      isEnabled: enableTelemetry,
      functionId,
      tracer: getTracer()
    }
  });

  if (res.output === undefined) {
    throw new Error("Classifier returned no structured output");
  }
  return res.output;
}