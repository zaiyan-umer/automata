import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { ActionClassifierHistoryMessageType, ClassifierEvalDatasetSchema } from "@/lib/types";
import dataset from "./data.json" with { type: "json" };

const { config, data } = ClassifierEvalDatasetSchema.parse(dataset);
const { model, temperature, threshold, enableTelemetry } = config;

async function main() {
  const { classifyAction } = await import("@/services/pipeline/classifier");
  let correct = 0;
  let total = 0;
  let errors = 0;

  for (const item of data) {
    const history = item.messageHistory.map(m => ({
      role: m.role as "user" | "assistant",
      content: m.content,
      workflowId: m.workflowId
    }) as ActionClassifierHistoryMessageType);

    let output: string;
    try {
      output = await classifyAction(
        item.prompt,
        history,
        { model, temperature, enableTelemetry }
      );
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : String(err)
      console.log(`💥 ERROR: ${errMsg}`);
      output = errMsg;
      errors++;
    }
    
    const expected = item.target.expectedAction;
    const pass = output === expected;
    
    if (pass) correct++;
    total++;
    
    console.log(`${pass ? "✅" : "❌"} ${item.prompt.slice(0, 50)} → ${output} (expected: ${expected})`);
  }

  const accuracy = correct / total;
  console.log(`\nAccuracy: ${(accuracy * 100).toFixed(1)}% (${correct}/${total})`);
  if (errors > 0) console.log(`Errors: ${errors}`);
  
  if (accuracy < threshold) {
    console.log(`FAIL: below ${(threshold * 100).toFixed(0)}% threshold`);
    process.exit(1);
  }
}

main().catch(e => { console.error(e); process.exit(1); });