import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { ActionClassifierEvalData, ActionClassifierEvalTarget, ActionClassifierEvalTargetSchema } from "@/utils/types";
import dataset from "./data.json" with { type: "json" };
import { evaluate } from "@lmnr-ai/lmnr";
import { classifyAction } from "@/services/parser/classifier";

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
  const results: Array<{ output: string; target: ActionClassifierEvalTarget }> = [];

  for (const item of dataset) {
    const output = await executor(item.data as ActionClassifierEvalData);
    results.push({ output, target: ActionClassifierEvalTargetSchema.parse(item.target) });
  }

  const evaluatorResults = computePerClassMetrics(results);

  console.log("Running evaluation on Laminar...");
  console.log("Metrics computed:", Object.keys(evaluatorResults).join(", "));

  await evaluate({
    data: dataset as unknown as Array<{ data: ActionClassifierEvalData; target: ActionClassifierEvalTarget }>,
    executor,
    evaluators: {
      detailed_metrics: () => evaluatorResults,
      action_classified: (output, target) => {
        if (target?.category !== "golden") return 1;
        return output === target.expectedAction ? 1 : 0;
      },
    },
    config: {
      projectApiKey: process.env.LMNR_PROJECT_API_KEY,
    },
    groupName: "action-classifier-eval",
  });

  console.log("Evaluation complete. Check Laminar dashboard for results.");
}

runEvaluation().catch((err) => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});