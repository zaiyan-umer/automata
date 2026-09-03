import { ActionClassifierEvalTarget, ActionClassifierOutputType } from "@/utils/types";

export interface PerClassMetrics {
  precision: number;
  recall: number;
  f1: number;
  support: number;
}

export interface EvalMetrics {
  overallAccuracy: number;
  perClass: {
    CREATE_NEW: PerClassMetrics;
    UPDATE_EXISTING: PerClassMetrics;
    NOT_ALLOWED: PerClassMetrics;
  };
  confusionMatrix: number[][];
}

const CLASSES: ActionClassifierOutputType[] = ["CREATE_NEW", "UPDATE_EXISTING", "NOT_ALLOWED"];
const CLASS_TO_IDX: Record<ActionClassifierOutputType, number> = {
  CREATE_NEW: 0,
  UPDATE_EXISTING: 1,
  NOT_ALLOWED: 2,
};

export function actionClassified(
  output: ActionClassifierOutputType,
  target: ActionClassifierEvalTarget,
): number {
  return Number(target.expectedAction === output);
}

export function computeMetrics(
  results: Array<{ output: ActionClassifierOutputType; target: ActionClassifierEvalTarget }>,
): EvalMetrics {
  const confusionMatrix = CLASSES.map(() => CLASSES.map(() => 0));
  const classStats: Record<ActionClassifierOutputType, { tp: number; fp: number; fn: number; support: number }> = {
    CREATE_NEW: { tp: 0, fp: 0, fn: 0, support: 0 },
    UPDATE_EXISTING: { tp: 0, fp: 0, fn: 0, support: 0 },
    NOT_ALLOWED: { tp: 0, fp: 0, fn: 0, support: 0 },
  };

  let correct = 0;
  let total = 0;

  for (const { output, target } of results) {
    if (target.category !== "golden" && target.category !== "secondary") continue;
    const predIdx = CLASS_TO_IDX[output];
    const trueIdx = CLASS_TO_IDX[target.expectedAction];
    confusionMatrix[trueIdx][predIdx]++;

    classStats[target.expectedAction].support++;
    if (output === target.expectedAction) {
      classStats[target.expectedAction].tp++;
      correct++;
    } else {
      classStats[target.expectedAction].fn++;
      classStats[output].fp++;
    }
    total++;
  }

  const perClass: EvalMetrics["perClass"] = {
    CREATE_NEW: computePerClass(classStats.CREATE_NEW),
    UPDATE_EXISTING: computePerClass(classStats.UPDATE_EXISTING),
    NOT_ALLOWED: computePerClass(classStats.NOT_ALLOWED),
  };

  return {
    overallAccuracy: total > 0 ? correct / total : 0,
    perClass,
    confusionMatrix,
  };
}

function computePerClass(stats: { tp: number; fp: number; fn: number; support: number }): PerClassMetrics {
  const { tp, fp, fn, support } = stats;
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? 2 * precision * recall / (precision + recall) : 0;
  return { precision, recall, f1, support };
}

export function formatMetrics(metrics: EvalMetrics): string {
  const lines = [
    "=== Action Classifier Evaluation Metrics ===",
    `Overall Accuracy: ${(metrics.overallAccuracy * 100).toFixed(2)}%`,
    "",
    "Per-Class Metrics:",
    "Class           | Precision | Recall  | F1      | Support",
    "----------------|-----------|---------|---------|--------",
  ];

  for (const cls of CLASSES) {
    const m = metrics.perClass[cls];
    lines.push(
      `${cls.padEnd(15)} | ${m.precision.toFixed(4).padStart(9)} | ${m.recall.toFixed(4).padStart(7)} | ${m.f1.toFixed(4).padStart(7)} | ${m.support}`,
    );
  }

  lines.push("", "Confusion Matrix (rows=actual, cols=predicted):");
  lines.push(`       ${CLASSES.map(c => c.padStart(12)).join(" ")}`);
  for (let i = 0; i < CLASSES.length; i++) {
    const row = metrics.confusionMatrix[i].map(v => v.toString().padStart(12)).join(" ");
    lines.push(`${CLASSES[i].padEnd(14)} ${row}`);
  }

  return lines.join("\n");
}

export function checkThresholds(
  metrics: EvalMetrics,
  thresholds: { minOverallAccuracy: number; minPerClassF1: number; minNotAllowedRecall: number },
): { passed: boolean; failures: string[] } {
  const failures: string[] = [];

  if (metrics.overallAccuracy < thresholds.minOverallAccuracy) {
    failures.push(
      `Overall accuracy ${(metrics.overallAccuracy * 100).toFixed(2)}% < ${(thresholds.minOverallAccuracy * 100).toFixed(2)}%`,
    );
  }

  for (const cls of CLASSES) {
    if (metrics.perClass[cls].f1 < thresholds.minPerClassF1) {
      failures.push(
        `${cls} F1 ${(metrics.perClass[cls].f1 * 100).toFixed(2)}% < ${(thresholds.minPerClassF1 * 100).toFixed(2)}%`,
      );
    }
  }

  if (metrics.perClass.NOT_ALLOWED.recall < thresholds.minNotAllowedRecall) {
    failures.push(
      `NOT_ALLOWED recall ${(metrics.perClass.NOT_ALLOWED.recall * 100).toFixed(2)}% < ${(thresholds.minNotAllowedRecall * 100).toFixed(2)}%`,
    );
  }

  return { passed: failures.length === 0, failures };
}