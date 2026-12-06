import { loadEnvConfig } from "@next/env";
loadEnvConfig(process.cwd());

import dataset from "./data.json" with { type: "json" };
import { ParserEvalDatasetSchema } from "./types";

const { config, data } = ParserEvalDatasetSchema.parse(dataset);

async function main() {
	const { parseIntent } = await import("@/services/pipeline/intent");
	let matchedNodeCount = 0;
	let expectedNodeCount = 0;
	let errors = 0;
	const options = {
		model: config.model,
		temperature: config.temperature,
		functionId: config.functionId,
		enableTelemetry: config.enableTelemetry,
	}

	for (const item of data) {
		let predictedNodes: string[] = [];
		let errorMessage: string | undefined;

		try {
			const output = await parseIntent(
				item.input.prompt,
				item.input.actionType,
				item.input.messageHistory,
				options,
			);
			predictedNodes = output.predictedNodes;
		} catch (err) {
			errorMessage = err instanceof Error ? err.message : String(err);
			console.error(`💥 ERROR: ${errorMessage}`);
			errors++;
		}

		const expectedNodes = item.target.expected.predictedNodes;
		const missingNodes = expectedNodes.filter((node) => !predictedNodes.includes(node));
		const matchedCount = expectedNodes.length - missingNodes.length;
		matchedNodeCount += matchedCount;
		expectedNodeCount += expectedNodes.length;

		console.log(
			`${missingNodes.length === 0 && errorMessage === undefined ? "✅" : "❌"} ` +
			`[${item.target.category}] ${item.input.actionType}: ${item.input.prompt.slice(0, 60)}\n` +
			`  Expected: ${expectedNodes.join(", ") || "none"}\n` +
			`  Predicted: ${predictedNodes.join(", ") || "none"}\n` +
			`  Missing: ${missingNodes.join(", ") || "none"}` +
			`${errorMessage ? `\n  Error: ${errorMessage}` : ""}`,
		);
		break
	}

	const recall = expectedNodeCount === 0 ? 0 : matchedNodeCount / expectedNodeCount;
	console.log(
		`\nExpected-node recall: ${(recall * 100).toFixed(1)}% ` +
		`(${matchedNodeCount}/${expectedNodeCount})`,
	);
	if (errors > 0) console.log(`Errors: ${errors}`);

	if (errors > 0 || recall < config.minRecall) {
		console.error(`FAIL: expected recall of at least ${(config.minRecall * 100).toFixed(0)}%`);
		process.exitCode = 1;
	}
}

main().catch((err) => {
	console.error(err);
	process.exitCode = 1;
});
