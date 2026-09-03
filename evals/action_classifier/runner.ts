import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import { ActionClassifierEvalData, ActionClassifierEvalTarget } from "@/utils/types";
import dataset from "./data.json" with { type: "json" };
import { evaluate } from "@lmnr-ai/lmnr";
import { classifyAction } from "@/services/parser/classifier";
import { actionClassified, computeMetrics, formatMetrics, checkThresholds, EvalMetrics } from "./evaluators";
import thresholds from "./thresholds.json" with { type: "json" };
import fs from "fs";
import path from "path";

const executor = async (data: ActionClassifierEvalData) => {
  const { prompt, messageHistory, options } = data;
  return classifyAction(prompt, messageHistory, options);
};

const hasLmnrKey = Boolean(process.env.LMNR_PROJECT_API_KEY);
const isCI = process.argv.includes("--ci");

async function runEvaluation() {
  const results: Array<{ output: any; target: ActionClassifierEvalTarget }> = [];

  const localExecutor = async (data: ActionClassifierEvalData) => {
    const output = await executor(data);
    return output;
  };

  for (const item of dataset) {
    const output = await localExecutor(item.data as ActionClassifierEvalData);
    results.push({ output, target: item.target });
  }

  const metrics = computeMetrics(results);
  const report = formatMetrics(metrics);
  console.log(report);

  const thresholdCheck = checkThresholds(metrics, thresholds);
  if (!thresholdCheck.passed) {
    console.error("\n❌ THRESHOLD FAILURES:");
    for (const failure of thresholdCheck.failures) {
      console.error(`  - ${failure}`);
    }
  } else {
    console.log("\n✅ All thresholds passed");
  }

  if (!hasLmnrKey || isCI) {
    const resultsDir = path.join(process.cwd(), "evals", "action_classifier", "results");
    if (!fs.existsSync(resultsDir)) {
      fs.mkdirSync(resultsDir, { recursive: true });
    }
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const reportPath = path.join(resultsDir, `eval-report-${timestamp}.json`);
    fs.writeFileSync(reportPath, JSON.stringify({ metrics, thresholdCheck, timestamp }, null, 2));
    console.log(`\n📄 Local report written to: ${reportPath}`);
  }

  if (hasLmnrKey && !isCI) {
    await evaluate({
      data: dataset as unknown as Array<{ data: ActionClassifierEvalData; target: ActionClassifierEvalTarget }>,
      executor,
      evaluators: {
        actionClassified: (output, target) => {
          if (target?.category !== "golden") return 1;
          return actionClassified(output as any, target as any);
        },
      },
      config: {
        projectApiKey: process.env.LMNR_PROJECT_API_KEY,
      },
      groupName: "action-classifier-eval",
    });
  }

  if (!thresholdCheck.passed && isCI) {
    process.exit(1);
  }
}

runEvaluation().catch((err) => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});