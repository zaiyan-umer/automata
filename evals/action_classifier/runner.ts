import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { Laminar, observe } from "@lmnr-ai/lmnr";
import { ActionClassifierEvalData, ActionClassifierEvalTarget, ActionClassifierEvalTargetSchema } from "@/lib/types";
import dataset from "./data.json" with { type: "json" };
import { classifyAction } from "@/services/pipeline/classifier";
import { initializeLaminar } from "@/lib/observability";

initializeLaminar();

const executor = async (data: ActionClassifierEvalData) => {
  const { prompt, messageHistory, options } = data;
  return classifyAction(prompt, messageHistory, options);
};

const CLASSES = ["CREATE_NEW", "UPDATE_EXISTING", "NOT_ALLOWED"] as const;

function computePerClassMetrics(results: Array<{ output: string; target: ActionClassifierEvalTarget }>) {
  const stats: Record<string, { tp: number; fp: number; fn: number; support: number }> = {
    CREATE_NEW: { tp: 0, fp: 0, fn: 0, support: 0 },
    UPDATE_EXISTING: { tp: 0, fp: 0, fn: 0, support: 0 },
    NOT_ALLOWED: { tp: 0, fp: 0, fn: 0, support: 0 },
  };

  let correct = 0;
  let total = 0;

  for (const { output, target } of results) {
    if (target.category !== "golden" && target.category !== "secondary") continue;
    stats[target.expectedAction].support++;
    if (output === target.expectedAction) {
      stats[target.expectedAction].tp++;
      correct++;
    } else {
      stats[target.expectedAction].fn++;
      stats[output].fp++;
    }
    total++;
  }

  const metrics: Record<string, number> = {};
  for (const cls of CLASSES) {
    const { tp, fp, fn, support } = stats[cls];
    const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
    const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = precision + recall > 0 ? 2 * precision * recall / (precision + recall) : 0;
    metrics[`${cls}_precision`] = precision;
    metrics[`${cls}_recall`] = recall;
    metrics[`${cls}_f1`] = f1;
    metrics[`${cls}_support`] = support;
  }
  metrics.overall_accuracy = total > 0 ? correct / total : 0;
  metrics.total_support = total;

  return metrics;
}

async function runEvaluation() {
  console.log(`\n🚀 Running ${dataset.length} test cases with Laminar tracing...\n`);

  const results: Array<{ output: string; target: ActionClassifierEvalTarget }> = [];

  for (let i = 0; i < dataset.length; i++) {
    const item = dataset[i];
    const promptPreview = item.data.prompt.slice(0, 50);
    process.stdout.write(`  [${i + 1}/${dataset.length}] ${promptPreview.padEnd(52)} `);

    try {
      const output = await observe(
        { name: "action_classifier_eval", input: item.data },
        async () => executor(item.data as ActionClassifierEvalData)
      );
      results.push({ output, target: ActionClassifierEvalTargetSchema.parse(item.target) });
      const status = output === item.target.expectedAction ? "✅" : "❌";
      console.log(`${status} got: ${output}`);
    } catch (err) {
      console.log(`💥 ERROR: ${err instanceof Error ? err.message : String(err)}`);
      // Count as mismatch but don't crash metrics
      results.push({ output: "NOT_ALLOWED", target: ActionClassifierEvalTargetSchema.parse(item.target) });
    }

    if (i < dataset.length - 1) {
      await new Promise(r => setTimeout(r, 200));
    }
  }

  console.log("\n" + "=".repeat(60));
  const metrics = computePerClassMetrics(results);

  console.log("\n=== Local Metrics Summary ===");
  for (const cls of CLASSES) {
    console.log(`  ${cls}: precision=${metrics[`${cls}_precision`].toFixed(2)}, recall=${metrics[`${cls}_recall`].toFixed(2)}, f1=${metrics[`${cls}_f1`].toFixed(2)}, support=${metrics[`${cls}_support`]}`);
  }
  console.log(`  overall_accuracy: ${metrics.overall_accuracy.toFixed(2)} (${metrics.total_support} tests)`);

  console.log("\n✅ All traces sent to Laminar. Check dashboard for real-time results.");
}

runEvaluation().catch((err) => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});