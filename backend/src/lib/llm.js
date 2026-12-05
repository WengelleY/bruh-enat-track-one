// Calls the AI model. Only receives text that already passed stripPersonalInfo().
// LLM_PROVIDER=gemini (free tier from Google AI Studio) or anthropic.
import { config } from "../config.js";

export const llmEnabled = Boolean(config.llm.apiKey);

// The API's own error message (e.g. "model not found", "quota exceeded"), never her text.
async function errorDetail(res) {
  try {
    const body = await res.json();
    return String(
      body.error?.message || body.error?.type || body.error || "",
    ).slice(0, 200);
  } catch {
    return "";
  }
}

async function askAnthropic({ system, messages, maxTokens, timeoutMs }) {
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": config.llm.apiKey,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: config.llm.model,
      max_tokens: maxTokens,
      system,
      messages,
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok)
    throw new Error(`Claude API ${res.status}: ${await errorDetail(res)}`);
  const data = await res.json();
  return (data.content || [])
    .filter((b) => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

async function askGemini({ system, messages, maxTokens, timeoutMs, json }) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(config.llm.model)}:generateContent`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "x-goog-api-key": config.llm.apiKey,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: messages.map((m) => ({
        role: m.role === "assistant" ? "model" : "user",
        parts: [{ text: m.content }],
      })),
      generationConfig: {
        maxOutputTokens: maxTokens,
        temperature: json ? 0 : 0.3,
        ...(json ? { responseMimeType: "application/json" } : {}),
      },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok)
    throw new Error(`Gemini API ${res.status}: ${await errorDetail(res)}`);
  const data = await res.json();
  const candidate = data.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  // skip the model's internal "thought" parts, keep only the answer
  const text = parts
    .filter((p) => !p.thought)
    .map((p) => p.text || "")
    .join("\n")
    .trim();
  if (!text) {
    throw new Error(
      `Gemini returned no text (finishReason: ${candidate?.finishReason || data.promptFeedback?.blockReason || "unknown"})`,
    );
  }
  return text;
}

// json: true asks for a JSON-only reply (used by the classifier).
export async function askModel({
  system,
  messages,
  maxTokens = 400,
  timeoutMs = 15000,
  json = false,
}) {
  const args = { system, messages, maxTokens, timeoutMs, json };
  return config.llm.provider === "anthropic"
    ? askAnthropic(args)
    : askGemini(args);
}
