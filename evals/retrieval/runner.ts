import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import dataset from "./data.json" with { type: "json" };
import { RetrieverEvalDatasetSchema } from "./types";
import type { RetrieverEvalPrediction } from "./types";
import type { RetrievedChunk } from "@/services/pipeline/retriever";
import type { RetrieverOptionsType } from "@/lib/types";

const { config, data } = RetrieverEvalDatasetSchema.parse(dataset);
const { model, similarityThreshold, minRecall, functionId, enableTelemetry, limit } = config;

const matchesExpected = (chunk: RetrievedChunk, expected: RetrieverEvalPrediction) =>
  chunk.nodeType === expected.nodeType &&
  (expected.operation === undefined || chunk.operation === expected.operation);

const formatNodeOperation = (nodeType: string, operation?: string | null) =>
  `${nodeType}${operation ? `:${operation}` : ""}`;

const formatRetrievedChunk = (chunk: RetrievedChunk) =>
  `${formatNodeOperation(chunk.nodeType, chunk.operation)} (similarity: ${chunk.similarity.toFixed(3)})`;

async function main() {
  const { retrieveContext } = await import("@/services/pipeline/retriever");
  let correct = 0;
  let total = 0;
  let errors = 0;
  let retrievedExpected = 0;
  const expectedTotal = data.reduce((count, item) => count + item.target.expected.length, 0);

  console.log(`Retriever settings: similarityThreshold=${similarityThreshold}, limit=${limit}\n`);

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
      (expected) => !output.some((chunk) => matchesExpected(chunk, expected))
    );
    const extra = output.filter(
      (chunk) => !item.target.expected.some((expected) => matchesExpected(chunk, expected))
    );
    const matchedCount = item.target.expected.length - missing.length;
    retrievedExpected += matchedCount;
    const pass = errorMessage === undefined && missing.length === 0;

    if (pass) correct++;
    total++;

    const expectedText = item.target.expected
      .map((expected) => formatNodeOperation(expected.nodeType, expected.operation))
      .join(", ") || "none";
    const retrievedText = output
      .map(formatRetrievedChunk)
      .join(", ") || "no chunks";
    const missingText = missing
      .map((expected) => formatNodeOperation(expected.nodeType, expected.operation))
      .join(", ") || "none";
    const extraText = extra
      .map(formatRetrievedChunk)
      .join(", ") || "none";

    console.log(
      `${pass ? "✅" : "❌"} ${item.input.intent.slice(0, 50)}\n` +
      `  Expected (${item.target.expected.length}): ${expectedText}\n` +
      `  Retrieved (${output.length}): ${retrievedText}\n` +
      `  Missing (${missing.length}): ${missingText}\n` +
      `  Extra (${extra.length}): ${extraText}` +
      `${errorMessage ? `\n  Error: ${errorMessage}` : ""}`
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