/**
 * /lib/agents/strategy.js
 * Generates 3 distinct strategies for a given goal.
 */
import { callLLM } from "../llm.js";

export async function generateStrategies(goal) {
  console.log("[Strategy] Generating strategies for goal:", goal);

  const prompt = `You are a strategic thinker. Given a goal, generate 3 distinctly different approaches to achieve it.

Each strategy must have a clear name, a description, and follow a unique philosophy (e.g., fast execution, risk minimization, innovation-first).

Return ONLY valid JSON — no markdown fences, no extra text:
{
  "strategies": [
    { "id": "A", "name": "Strategy name", "description": "Clear description of this approach and its philosophy." },
    { "id": "B", "name": "Strategy name", "description": "Clear description of this approach and its philosophy." },
    { "id": "C", "name": "Strategy name", "description": "Clear description of this approach and its philosophy." }
  ]
}

Goal: ${goal}`;

  const raw = await callLLM(prompt);
  console.log("[Strategy] Raw LLM response:", raw);

  // ── Safe JSON parse ─────────────────────────────────────────────────────────
  try {
    const cleaned = raw.replace(/```json/gi, "").replace(/```/g, "").trim();
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start === -1 || end === -1) throw new Error("No JSON object found");

    const parsed = JSON.parse(cleaned.slice(start, end + 1));

    if (
      Array.isArray(parsed.strategies) &&
      parsed.strategies.length >= 2 &&
      parsed.strategies.every((s) => s.id && s.name && s.description)
    ) {
      console.log("[Strategy] Parsed", parsed.strategies.length, "strategies");
      return parsed;
    }
    throw new Error("Strategies array invalid or incomplete");
  } catch (err) {
    console.warn("[Strategy] JSON parse failed, using fallback:", err.message);

    // Fallback: 3 generic but diverse strategies
    return {
      strategies: [
        {
          id: "A",
          name: "Rapid Execution",
          description:
            "Move fast with minimal planning. Focus on immediate action, quick wins, and iterative learning. Accept higher risk in exchange for speed.",
        },
        {
          id: "B",
          name: "Systematic & Methodical",
          description:
            "Break the goal into well-defined phases with clear milestones. Minimize risk through thorough research, validation, and structured execution.",
        },
        {
          id: "C",
          name: "Innovation-First",
          description:
            "Challenge conventional approaches. Explore creative and unconventional solutions, leveraging novel tools or frameworks to differentiate outcomes.",
        },
      ],
    };
  }
}
