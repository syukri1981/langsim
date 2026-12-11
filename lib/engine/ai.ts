/**
 * Optional live AI bridge.
 *
 * The simulator runs fully deterministic by default (zero configuration).
 * When the user enables Live mode in the AI Endpoint settings, node reasoning
 * is augmented with real model output from a customizable endpoint:
 *   - provider "gemini"  → Google Generative Language REST (generateContent)
 *   - provider "openai"  → any OpenAI-compatible /chat/completions endpoint
 *
 * Every live call degrades gracefully: on any failure the deterministic
 * simulation text is used and a warning is written to the execution stream.
 */

import type { AiSettings } from "@/lib/types";

export type { AiSettings };

export const DEFAULT_AI_SETTINGS: AiSettings = {
  mode: "simulation",
  provider: "gemini",
  endpoint: "https://generativelanguage.googleapis.com/v1beta",
  apiKey: "",
  model: "gemini-2.0-flash",
  temperature: 0.25,
};

const STORAGE_KEY = "langsim.ai.settings.v1";

export function loadAiSettings(): AiSettings {
  if (typeof window === "undefined") return { ...DEFAULT_AI_SETTINGS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_SETTINGS };
    return { ...DEFAULT_AI_SETTINGS, ...(JSON.parse(raw) as Partial<AiSettings>) };
  } catch {
    return { ...DEFAULT_AI_SETTINGS };
  }
}

export function saveAiSettings(settings: AiSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    /* storage unavailable — settings stay in memory */
  }
}

export async function callModel(
  settings: AiSettings,
  system: string,
  prompt: string,
): Promise<string> {
  const temperature = settings.temperature;
  if (settings.provider === "gemini") {
    const base = settings.endpoint.replace(/\/$/, "");
    const url = `${base}/models/${encodeURIComponent(settings.model)}:generateContent?key=${encodeURIComponent(settings.apiKey)}`;
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { temperature, maxOutputTokens: 700 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini endpoint ${res.status}`);
    const json = (await res.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
    };
    const text = json.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
    if (!text) throw new Error("Gemini returned an empty candidate");
    return text;
  }

  const base = settings.endpoint.replace(/\/$/, "");
  const url = `${base}/chat/completions`;
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${settings.apiKey}`,
    },
    body: JSON.stringify({
      model: settings.model,
      temperature,
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI-compatible endpoint ${res.status}`);
  const json = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = json.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error("Endpoint returned an empty completion");
  return text;
}
