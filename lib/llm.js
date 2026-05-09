/**
 * /lib/llm.js
 *
 * Multi-key, multi-model LLM caller.
 *
 * Strategy:
 *   For each OpenRouter key (separate accounts = separate rate limits),
 *   try every free model. Move to the next key if all models on the
 *   current key are rate-limited. Groq is the final fallback.
 *
 * .env.local:
 *   OPENROUTER_API_KEY=sk-or-v1-aaa,sk-or-v1-bbb,sk-or-v1-ccc   ← comma-separated
 *   GROQ_API_KEY=gsk_...                                           ← optional
 */

// Parse comma-separated keys → array, filter blanks
const OPENROUTER_KEYS = (process.env.OPENROUTER_API_KEY ?? "")
  .split(",")
  .map((k) => k.trim())
  .filter(Boolean);

const GROQ_API_KEY = process.env.GROQ_API_KEY?.trim();

// Free models on OpenRouter — tried in this order for every key
const FREE_MODELS = [
  "deepseek/deepseek-chat-v3-0324:free",
  "meta-llama/llama-3.1-8b-instruct:free",
  "qwen/qwen3-8b:free",
  "deepseek/deepseek-r1:free",
  "google/gemma-3-12b-it:free",
  "mistralai/mistral-small-3.2-24b-instruct:free",
  "microsoft/phi-4-reasoning:free",
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── Single OpenRouter request ────────────────────────────────────────────────
async function tryOpenRouter(prompt, apiKey, model) {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": "http://localhost:3000",
      "X-Title": "Autonomous Execution Engine",
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    const err = new Error(`OpenRouter ${res.status} [${model}]: ${body}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "";
}

// Groq models in priority order — if one is decommissioned the next is tried
const GROQ_MODELS = [
  "llama-3.1-8b-instant",   // replaces decommissioned llama3-8b-8192
  "llama-3.3-70b-versatile", // replaces decommissioned llama3-70b-8192
  "llama3-groq-8b-8192-tool-use-preview",
  "gemma2-9b-it",
];

// ── Single Groq request ──────────────────────────────────────────────────────
async function tryGroq(prompt, model) {
  const res = await fetch("https://api.groq.com/openai/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${GROQ_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.7,
    }),
  });

  if (!res.ok) {
    const body = await res.text();
    const err = new Error(`Groq ${res.status} [${model}]: ${body}`);
    err.status = res.status;
    throw err;
  }

  const data = await res.json();
  return data.choices?.[0]?.message?.content ?? "";
}

// ── Main exported function ───────────────────────────────────────────────────
export async function callLLM(prompt) {
  // ── OpenRouter: iterate keys × models ────────────────────────────────────
  if (OPENROUTER_KEYS.length > 0) {
    let lastError;

    for (let ki = 0; ki < OPENROUTER_KEYS.length; ki++) {
      const key = OPENROUTER_KEYS[ki];
      const keyLabel = `key[${ki + 1}/${OPENROUTER_KEYS.length}]`;

      for (const model of FREE_MODELS) {
        try {
          console.log(`[LLM] ${keyLabel} → ${model}`);
          const text = await tryOpenRouter(prompt, key, model);
          console.log(`[LLM] ✓ ${keyLabel} → ${model}`);
          return text;
        } catch (err) {
          const is429 = err.status === 429 || err.message.includes("429");
          const is404 = err.status === 404 || err.message.includes("404");

          if (is404) {
            // Model removed — skip it for all future keys too
            console.warn(`[LLM] 404 model gone, skipping: ${model}`);
            break; // break inner loop (model loop), try next model
          }

          if (is429) {
            console.warn(`[LLM] Rate-limited ${keyLabel} on ${model}`);
            // This key is exhausted for this model — try next model on same key
            lastError = err;
            continue;
          }

          // Other error — skip this model
          console.warn(`[LLM] Error ${keyLabel} on ${model}:`, err.message);
          lastError = err;
        }
      }

      // If we reach here, all models on this key failed — move to next key
      if (ki < OPENROUTER_KEYS.length - 1) {
        console.log(`[LLM] All models exhausted on ${keyLabel}, switching to next key...`);
        await sleep(1000); // tiny pause before switching accounts
      }
    }

    // All keys × models exhausted — fall through to Groq if available
    if (!GROQ_API_KEY) {
      throw new Error(
        `All ${OPENROUTER_KEYS.length} OpenRouter key(s) and ${FREE_MODELS.length} model(s) failed. ` +
        `Add more keys to OPENROUTER_API_KEY or set GROQ_API_KEY as a fallback.`
      );
    }

    console.warn("[LLM] All OpenRouter keys exhausted — falling back to Groq...");
  }

  // ── Groq fallback ─────────────────────────────────────────────────────────
  if (GROQ_API_KEY) {
    let lastGroqError;
    for (const model of GROQ_MODELS) {
      try {
        console.log(`[LLM] Trying Groq → ${model}`);
        const text = await tryGroq(prompt, model);
        console.log(`[LLM] ✓ Groq succeeded with: ${model}`);
        return text;
      } catch (err) {
        const gone = err.message.includes("decommissioned") || err.status === 400;
        console.warn(`[LLM] Groq ${gone ? "model gone" : "error"} on ${model}:`, err.message);
        lastGroqError = err;
        if (!gone) break; // non-decommission errors (e.g. 429) — stop immediately
      }
    }
    throw new Error(`All Groq models failed. Last: ${lastGroqError?.message ?? "unknown"}`);
  }

  throw new Error(
    "No API keys configured. Set OPENROUTER_API_KEY and/or GROQ_API_KEY in .env.local"
  );
}
