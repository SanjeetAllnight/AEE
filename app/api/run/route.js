/**
 * /app/api/run/route.js
 * GET /api/run?goal=...
 * Streaming Server-Sent Events (SSE)
 */
import { planner } from "../../../lib/agents/planner.js";
import { generateStrategies } from "../../../lib/agents/strategy.js";
import { execution } from "../../../lib/agents/execution.js";
import { critic, selectBestStrategy } from "../../../lib/agents/critic.js";

export const dynamic = "force-dynamic";

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const goal = searchParams.get("goal");

  if (!goal || typeof goal !== "string" || goal.trim().length === 0) {
    return new Response(
      JSON.stringify({ error: "Missing or empty `goal` query parameter." }),
      { status: 400, headers: { "Content-Type": "application/json" } }
    );
  }

  const stream = new ReadableStream({
    async start(controller) {
      // Helper to push SSE messages
      function sendEvent(type, data) {
        controller.enqueue(`event: ${type}\ndata: ${JSON.stringify(data)}\n\n`);
      }

      try {
        console.log(`\n=== [SSE] Starting Stream for Goal: "${goal}" ===`);

        // ── STEP 1: Planner ──────────────────────────────────────────────────
        sendEvent("log", { message: "Planner running..." });
        const plan = await planner(goal);
        sendEvent("planner_done", { plan });

        // ── STEP 2: Strategies ───────────────────────────────────────────────
        sendEvent("log", { message: "Generating strategies..." });
        const { strategies } = await generateStrategies(goal);
        sendEvent("strategies_done", { strategies });

        // ── STEP 3: Strategy Selection ───────────────────────────────────────
        sendEvent("log", { message: "Selecting best strategy..." });
        const selection = await selectBestStrategy(strategies, goal);
        const selectedStrategy =
          strategies.find((s) => s.id === selection.selectedId) ?? strategies[0];
        sendEvent("strategy_selected", { selectedStrategy, selectionReason: selection.reason });

        // ── STEP 4: Initial Execution ────────────────────────────────────────
        sendEvent("log", { message: "Executing plan..." });
        let currentResult = await execution(plan, selectedStrategy);
        sendEvent("execution_done", { result: currentResult });

        // ── STEP 5: Iterative Refinement ─────────────────────────────────────
        for (let i = 0; i < 3; i++) {
          sendEvent("log", { message: `Iteration ${i + 1} — Critic analyzing...` });
          let feedback;
          try {
            feedback = await critic(currentResult);
          } catch (err) {
            console.warn(`[SSE] Critic failed on iteration ${i + 1}:`, err.message);
            // Default feedback if parsing fails
            feedback = {
              issues: ["Critic evaluation failed."],
              improvements: [],
              confidence_score: 50,
            };
          }

          sendEvent("critic_done", { iteration: i + 1, feedback });

          if (feedback.confidence_score >= 90) {
            sendEvent("log", { message: `Iteration ${i + 1} — Confidence high (≥90%), stopping early.` });
            break;
          }

          sendEvent("log", { message: `Iteration ${i + 1} — Improving result...` });
          try {
            const refined = await execution(plan, selectedStrategy, feedback, currentResult);
            currentResult = refined;
          } catch (err) {
            console.warn(`[SSE] Execution failed on iteration ${i + 1}, retaining previous result.`);
          }

          sendEvent("iteration_done", {
            iteration: i + 1,
            result: currentResult,
            confidence: feedback.confidence_score ?? 50,
            issues: feedback.issues,
            improvements: feedback.improvements,
          });
        }

        // ── FINAL ────────────────────────────────────────────────────────────
        sendEvent("log", { message: "Pipeline complete." });
        sendEvent("complete", { finalResult: currentResult });
        
        console.log("=== [SSE] Stream Complete ===\n");
        controller.close();
      } catch (error) {
        console.error("[SSE] Pipeline error:", error);
        sendEvent("error", { message: error.message ?? "Internal stream error" });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive",
    },
  });
}
