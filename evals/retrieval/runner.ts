import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import dataset from "./data.json" with { type: "json" };
import { RetrieverEvalDatasetSchema } from "./types";
import type { RetrieverEvalPrediction } from "./types";
import type { RetrievedChunk } from "@/services/pipeline/retriever";
import type { RetrieverOptionsType } from "@/lib/types";

const { config, data } = RetrieverEvalDatasetSchema.parse(dataset);
const { model, similarityThreshold, minRecall, functionId, enableTelemetry, limit } = config;

async function main() {
  const { retrieveContext } = await import("@/services/pipeline/retriever");
  let correct = 0;
  let total = 0;
  let errors = 0;
  let retrievedExpected = 0;
  const expectedTotal = data.reduce((count, item) => count + item.target.expected.length, 0);

  for (const item of data) {
    let output: RetrievedChunk[] = [];
    let errorMessage: string | undefined;

    const options: RetrieverOptionsType = {
      model,
      similarityThreshold,
      functionId,
      enableTelemetry,
      limit,
    };

    try {
      output = await retrieveContext(
        item.input.predictedNodes,
        item.input.intent,
        options
      );
    } catch (err) {
      errorMessage = err instanceof Error ? err.message : String(err);
      console.log(`💥 ERROR: ${errorMessage}`);
      errors++;
    }

    const missing = item.target.expected.filter(
      (expected: RetrieverEvalPrediction) => !output.some(
        (chunk) =>
          chunk.nodeType === expected.nodeType &&
          (expected.operation === undefined || chunk.operation === expected.operation)
      )
    );
    const matchedCount = item.target.expected.length - missing.length;
    retrievedExpected += matchedCount;
    const pass = errorMessage === undefined && missing.length === 0;

    if (pass) correct++;
    total++;

    const retrieved = output
      .map((chunk) => `${chunk.nodeType}${chunk.operation ? `:${chunk.operation}` : ""}`)
      .join(", ") || "no chunks";
    const missingText = missing
      .map((expected) => `${expected.nodeType}${expected.operation ? `:${expected.operation}` : ""}`)
      .join(", ");
    console.log(
      `${pass ? "✅" : "❌"} ${item.input.intent.slice(0, 50)} → ${retrieved}` +
      `${missingText ? ` (missing: ${missingText})` : ""}` +
      `${errorMessage ? `: ${errorMessage}` : ""}`
    );
  }

  const caseSuccessRate = total === 0 ? 0 : correct / total;
  const recall = expectedTotal === 0 ? 0 : retrievedExpected / expectedTotal;
  console.log(`\nCase success: ${(caseSuccessRate * 100).toFixed(1)}% (${correct}/${total})`);
  console.log(`Expected node-operation recall: ${(recall * 100).toFixed(1)}% (${retrievedExpected}/${expectedTotal})`);
  if (errors > 0) console.log(`Errors: ${errors}`);

  if (recall < minRecall) {
    console.log(`FAIL: below ${(minRecall * 100).toFixed(0)}% minimum recall`);
  }
  if (errors > 0 || recall < minRecall) {
    process.exit(1);
  }
}

main().catch(e => { console.error(e); process.exit(1); });