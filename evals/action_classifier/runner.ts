import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { ActionClassifierHistoryMessageType, ActionClassifierOutputType } from "@/lib/types";
import { ClassifierEvalDatasetSchema } from "./types";
import dataset from "./data.json" with { type: "json" };

const { config, data } = ClassifierEvalDatasetSchema.parse(dataset);
const { model, temperature, minAccuracy, enableTelemetry } = config;

async function main() {
  const { classifyAction } = await import("@/services/pipeline/classifier");
  let correct = 0;
  let total = 0;
  let errors = 0;

  for (const item of data) {
    const history = item.input.messageHistory.map(m => ({
      role: m.role as "user" | "assistant",
      content: m.content,
      workflowId: m.workflowId
    }) as ActionClassifierHistoryMessageType);

    let output: ActionClassifierOutputType | undefined;
    let errorMessage: string | undefined;
    try {
      output = await classifyAction(
        item.input.prompt,
        history,
        { model, temperature, enableTelemetry }
      );
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err);
      console.log(`💥 ERROR: ${errorMessage}`);
      errors++;
    }
    
    const expected = item.target.expectedAction;
    const pass = output?.actionType === expected;
    
    if (pass) correct++;
    total++;
    
    console.log(`${pass ? "✅" : "❌"} ${item.input.prompt.slice(0, 50)} → ${output?.actionType ?? "ERROR"} (expected: ${expected}; reason: ${output?.reason ?? "unavailable"})${errorMessage ? `: ${errorMessage}` : ""}`);
  }

  const accuracy = correct / total;
  console.log(`\nAccuracy: ${(accuracy * 100).toFixed(1)}% (${correct}/${total})`);
  if (errors > 0) console.log(`Errors: ${errors}`);
  
  if (accuracy < minAccuracy) {
    console.log(`FAIL: below ${(minAccuracy * 100).toFixed(0)}% minimum accuracy`);
    process.exit(1);
  }
}

main().catch(e => { console.error(e); process.exit(1); });