/**
 * /lib/agents/execution.js
 *
 * Two modes (determined by whether `previousResult` is present):
 *
 *  Mode A — Initial execution:
 *    execution(plan, strategy)
 *    Converts plan into first-pass output guided by strategy.
 *
 *  Mode B — Iterative refinement:
 *    execution(plan, strategy, feedback, previousResult)
 *    Improves an existing result using critic feedback.
 *    Does NOT regenerate from scratch.
 */
import { callLLM } from "../llm.js";

export async function execution(
  plan,
  strategy      = null,
  feedback      = null,
  previousResult = null
) {
  const isRefinement = !!(feedback && previousResult);
  console.log(
    "[Execution] Mode:", isRefinement ? "Refinement" : "Initial",
    "| Strategy:", strategy?.name ?? "none"
  );

  const stepsText = plan.steps.map((s, i) => `${i + 1}. ${s}`).join("\n");

  // ── Mode B: Iterative refinement ────────────────────────────────────────────
  if (isRefinement) {
    const issuesList       = feedback.issues?.join("\n- ") || "none";
    const improvementsList = feedback.improvements?.join("\n- ") || "none";

    const prompt = `You are improving an existing solution. Your job is to refine and enhance it — do NOT start from scratch.

Strategy in use: ${strategy?.name ?? "General"} — ${strategy?.description ?? ""}

Previous result:
${previousResult.result}

Critic feedback:
Issues identified:
- ${issuesList}

Suggested improvements:
- ${improvementsList}

Instructions:
- Address every issue listed above
- Apply every suggested improvement
- Keep what is already good
- Make the solution more complete, structured, and optimized
- Do NOT repeat the same output unchanged

Return ONLY valid JSON in this exact format, with no markdown fences:
{
  "result": "Your improved, refined output here..."
}`;

    const raw = await callLLM(prompt);
    return parseResult(raw);
  }

  // ── Mode A: Initial execution ────────────────────────────────────────────────
  const strategySection = strategy
    ? `\nYou are executing this plan using the following strategy:\nStrategy: ${strategy.name}\nApproach: ${strategy.description}\n\nFollow this strategy strictly while producing the output.`
    : "";

  const prompt = `You are an execution expert. Convert the following plan into a comprehensive, structured, actionable output.
${strategySection}

Plan:
${stepsText}

Return ONLY valid JSON in this exact format, with no markdown fences:
{
  "result": "Your detailed structured output here..."
}`;

  const raw = await callLLM(prompt);
  return parseResult(raw);
}

// ── Shared result parser ─────────────────────────────────────────────────────
function parseResult(raw) {
  console.log("[Execution] Raw LLM response (truncated):", raw.slice(0, 120));
  try {
    const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
    const jsonStart = cleaned.indexOf("{");
    const jsonEnd   = cleaned.lastIndexOf("}");
    if (jsonStart === -1 || jsonEnd === -1) throw new Error("No JSON found");

    const parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1));
    if (parsed.result) {
      console.log("[Execution] ✓ Parsed successfully");
      return parsed;
    }
    throw new Error("Result field missing");
  } catch (err) {
    console.warn("[Execution] JSON parse failed, using raw text:", err.message);
    return { result: raw.trim() };
  }
}
