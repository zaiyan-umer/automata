import { google } from "@ai-sdk/google";
import { getTracer } from '@lmnr-ai/lmnr';
import { generateText, ModelMessage, Output } from "ai";
import { INTENT_PARSER_PROMPT_CREATE, INTENT_PARSER_PROMPT_UPDATE } from "@/lib/prompts";
import { ActionClassifierHistoryMessageType, IntentParserOptionsType, IntentParserOutputSchema, IntentParserActionType } from "@/lib/types";
import { initializeLaminar } from "@/lib/observability";
import { MODEL_DEFAULTS } from '@/lib/config';

initializeLaminar();

export async function parseIntent(
  userQuery: string,
  actionType: IntentParserActionType,
  history: ActionClassifierHistoryMessageType[] = [],
  options: IntentParserOptionsType = {}
) {
  const {
    model = MODEL_DEFAULTS.GENERAL,
    temperature,
    functionId = "intent_parser",
    enableTelemetry = true,
  } = options;

  const result = await generateText({
    model: google(model),
    system: actionType === 'UPDATE_EXISTING'
      ? INTENT_PARSER_PROMPT_UPDATE
      : INTENT_PARSER_PROMPT_CREATE,

    temperature,
    messages: [
      ...history.map(m => ({ role: m.role, content: m.content }) as ModelMessage),
      { role: "user", content: userQuery }
    ],

    output: Output.object({
      name: "intent_parser",
      schema: IntentParserOutputSchema,
      description: "Parse a workflow request into its intent, required nodes, and suggested name.",
    }),
    experimental_telemetry: {
      isEnabled: enableTelemetry,
      functionId,
      tracer: getTracer()
    }
  });

  if (result.output === undefined) {
    throw new Error("Intent parser returned no structured output");
  }

  return result.output;
}