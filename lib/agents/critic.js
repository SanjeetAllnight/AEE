/**
 * /lib/agents/critic.js
 * Two functions:
 *  - critic(result)              → analyse output; returns issues, improvements, confidence_score
 *  - selectBestStrategy(strategies, goal) → pick the best strategy
 */
import { callLLM } from "../llm.js";

// ── Shared JSON extractor ────────────────────────────────────────────────────
function extractJSON(raw) {
  const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start === -1 || end === -1) throw new Error("No JSON object found");
  return JSON.parse(cleaned.slice(start, end + 1));
}

// ── 1. Critic ────────────────────────────────────────────────────────────────
export async function critic(result) {
  console.log("[Critic] Analysing result...");

  const prompt = `You are a harsh expert evaluator.

Analyze the given output and:
- identify key weaknesses (be specific and critical)
- suggest concrete, actionable improvements
- assign a confidence score (0–100) representing how strong, complete, and high-quality the solution is

Be strict. Do not give high scores easily. A score above 85 requires a truly excellent output.

Output to evaluate:
${result.result}

Return ONLY valid JSON in this exact format, with no markdown fences:
{
  "issues": ["issue 1", "issue 2"],
  "improvements": ["improvement 1", "improvement 2"],
  "confidence_score": 72
}`;

  const raw = await callLLM(prompt);
  console.log("[Critic] Raw LLM response:", raw);

  try {
    const parsed = extractJSON(raw);
    const issues       = Array.isArray(parsed.issues)       ? parsed.issues       : [];
    const improvements = Array.isArray(parsed.improvements) ? parsed.improvements : [];
    const confidence_score =
      typeof parsed.confidence_score === "number"
        ? Math.min(100, Math.max(0, Math.round(parsed.confidence_score)))
        : 50; // default if missing

    console.log(
      "[Critic] Issues:", issues.length,
      "| Improvements:", improvements.length,
      "| Confidence:", confidence_score
    );
    return { issues, improvements, confidence_score };
  } catch (err) {
    console.warn("[Critic] JSON parse failed, using fallback:", err.message);
    return {
      issues: ["Unable to parse structured feedback from critic."],
      improvements: [raw.trim()],
      confidence_score: 50,
    };
  }
}

// ── 2. Strategy Selector ─────────────────────────────────────────────────────
export async function selectBestStrategy(strategies, goal) {
  console.log("[Critic/Selector] Evaluating", strategies.length, "strategies for goal:", goal);

  const strategiesList = strategies
    .map((s) => `ID: ${s.id}\nName: ${s.name}\nDescription: ${s.description}`)
    .join("\n\n");

  const prompt = `You are a decision-maker. Evaluate the following strategies for the given goal and select the best one.

Criteria:
- Effectiveness: how well does it achieve the goal?
- Feasibility: how practical and realistic is it?
- Impact: what is the potential positive outcome?

Goal: ${goal}

Strategies:
${strategiesList}

Return ONLY valid JSON in this exact format, with no markdown fences:
{
  "selected_strategy_id": "A",
  "reason": "Clear explanation of why this strategy was chosen over the others."
}`;

  const raw = await callLLM(prompt);
  console.log("[Critic/Selector] Raw LLM response:", raw);

  try {
    const parsed = extractJSON(raw);

    if (parsed.selected_strategy_id && parsed.reason) {
      console.log("[Critic/Selector] Selected strategy:", parsed.selected_strategy_id);
      return {
        selectedId: parsed.selected_strategy_id,
        reason: parsed.reason,
      };
    }
    throw new Error("Missing selected_strategy_id or reason");
  } catch (err) {
    console.warn("[Critic/Selector] Parse failed, defaulting to first strategy:", err.message);
    // Safe fallback: pick the first strategy
    return {
      selectedId: strategies[0].id,
      reason: "Defaulted to first strategy due to a selection parsing error.",
    };
  }
}
