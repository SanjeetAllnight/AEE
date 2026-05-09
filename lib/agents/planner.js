/**
 * /lib/agents/planner.js
 * Breaks a high-level goal into ordered actionable steps.
 */
import { callLLM } from "../llm.js";

export async function planner(goal) {
  console.log("[Planner] Starting for goal:", goal);

  const prompt = `You are a strategic planner. Break the following goal into clear, actionable steps.
Return ONLY valid JSON in this exact format, with no markdown fences:
{
  "steps": ["step 1", "step 2", "step 3"]
}

Goal: ${goal}`;

  const raw = await callLLM(prompt);
  console.log("[Planner] Raw LLM response:", raw);

  // ── Safe JSON parse ─────────────────────────────────────────────────────────
  try {
    // Strip markdown code fences if the model wraps output
    const cleaned = raw
      .replace(/```json/gi, "")
      .replace(/```/g, "")
      .trim();

    const jsonStart = cleaned.indexOf("{");
    const jsonEnd = cleaned.lastIndexOf("}");
    if (jsonStart === -1 || jsonEnd === -1) throw new Error("No JSON found");

    const parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1));
    if (Array.isArray(parsed.steps) && parsed.steps.length > 0) {
      console.log("[Planner] Parsed steps:", parsed.steps);
      return parsed;
    }
    throw new Error("Steps array empty or missing");
  } catch (err) {
    console.warn("[Planner] JSON parse failed, using fallback:", err.message);

    // Fallback: split on numbered lines or newlines
    const lines = raw
      .split(/\n/)
      .map((l) => l.replace(/^\s*[\d\-\*\.\)]+\s*/, "").trim())
      .filter((l) => l.length > 0);

    const steps = lines.length > 0 ? lines : [`Execute the goal: ${goal}`];
    console.log("[Planner] Fallback steps:", steps);
    return { steps };
  }
}
