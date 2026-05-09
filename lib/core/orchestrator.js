/**
 * /lib/core/orchestrator.js
 * Pipeline: Planner → Strategies → Select → Initial Execution → [Refine Loop × 3]
 */
import { planner }                        from "../agents/planner.js";
import { generateStrategies }             from "../agents/strategy.js";
import { execution }                      from "../agents/execution.js";
import { critic, selectBestStrategy }     from "../agents/critic.js";

const MAX_ITERATIONS = 3;

export async function runSystem(goal) {
  console.log("\n========================================");
  console.log("[AEE] Starting Autonomous Execution Engine");
  console.log("[AEE] Goal:", goal);
  console.log("========================================\n");

  // ── Step 1: Plan ─────────────────────────────────────────────────────────────
  console.log("[AEE] Step 1 → Planner running...");
  const plan = await planner(goal);
  console.log("[AEE] Plan ready with", plan.steps.length, "steps\n");

  // ── Step 2: Generate Strategies ──────────────────────────────────────────────
  console.log("[AEE] Step 2 → Generating strategies...");
  const { strategies } = await generateStrategies(goal);
  console.log("[AEE] Generated", strategies.length, "strategies\n");

  // ── Step 3: Select Best Strategy ─────────────────────────────────────────────
  console.log("[AEE] Step 3 → Selecting best strategy...");
  const selection = await selectBestStrategy(strategies, goal);
  const selectedStrategy =
    strategies.find((s) => s.id === selection.selectedId) ?? strategies[0];
  console.log("[AEE] Selected:", selectedStrategy.name, "\n");

  // ── Step 4: Initial Execution ─────────────────────────────────────────────────
  console.log("[AEE] Step 4 → Initial execution...");
  const initialResult = await execution(plan, selectedStrategy);
  console.log("[AEE] Initial result ready\n");

  // ── Step 5–N: Iterative Refinement Loop ───────────────────────────────────────
  const iterations = [];
  let currentResult = initialResult;

  for (let i = 0; i < MAX_ITERATIONS; i++) {
    console.log(`[AEE] Iteration ${i + 1}/${MAX_ITERATIONS} → Critic evaluating...`);

    let feedback;
    try {
      feedback = await critic(currentResult);
      console.log(
        `[AEE] Iteration ${i + 1} — Confidence: ${feedback.confidence_score}% |`,
        `Issues: ${feedback.issues.length} | Improvements: ${feedback.improvements.length}`
      );
    } catch (err) {
      console.warn(`[AEE] Critic failed on iteration ${i + 1}, skipping:`, err.message);
      // Push a placeholder and continue so the loop doesn't crash
      iterations.push({
        iteration:    i + 1,
        result:       currentResult,
        confidence:   50,
        issues:       ["Critic evaluation failed."],
        improvements: [],
      });
      continue;
    }

    // Record snapshot before refinement
    iterations.push({
      iteration:    i + 1,
      result:       currentResult,
      confidence:   feedback.confidence_score ?? 50,
      issues:       feedback.issues,
      improvements: feedback.improvements,
    });

    // If confidence is already very high, stop early
    if (feedback.confidence_score >= 90) {
      console.log(`[AEE] Confidence ${feedback.confidence_score}% ≥ 90% — stopping early\n`);
      break;
    }

    console.log(`[AEE] Iteration ${i + 1} → Refining output...`);
    try {
      const refined = await execution(plan, selectedStrategy, feedback, currentResult);
      currentResult = refined;
      console.log(`[AEE] Iteration ${i + 1} refinement complete\n`);
    } catch (err) {
      console.warn(`[AEE] Refinement failed on iteration ${i + 1}, keeping previous:`, err.message);
      // currentResult stays unchanged — loop continues with last good result
    }
  }

  console.log("========================================");
  console.log("[AEE] Pipeline complete! Final confidence:",
    iterations.length > 0 ? iterations[iterations.length - 1].confidence + "%" : "n/a");
  console.log("========================================\n");

  return {
    plan,
    strategies,
    selectedStrategy,
    selectionReason: selection.reason,
    iterations,
    finalResult: currentResult,
  };
}
