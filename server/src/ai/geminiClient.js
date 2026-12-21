import { GoogleGenAI } from '@google/genai';
import { env } from '../config/env.js';

let cachedClient = null;

export function isGeminiConfigured() {
  if (env.nodeEnv === 'test' || process.env.VITEST === 'true') {
    return false;
  }
  return Boolean(
    env.geminiApiKey &&
      env.geminiApiKey.trim() !== '' &&
      !env.geminiApiKey.includes('your_gemini_api_key')
  );
}

export function getGeminiClient() {
  if (!isGeminiConfigured()) {
    return null;
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({ apiKey: env.geminiApiKey });
  }
  return cachedClient;
}

export async function generateWithTimeout({
  systemInstruction,
  contents,
  timeoutMs = 8000,
  responseMimeType,
}) {
  const client = getGeminiClient();
  if (!client) {
    throw new Error('GEMINI_NOT_CONFIGURED');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await client.models.generateContent({
      model: env.geminiModel,
      contents,
      config: {
        systemInstruction,
        ...(responseMimeType ? { responseMimeType } : {}),
        abortSignal: controller.signal,
      },
    });
    return response.text?.trim() || '';
  } finally {
    clearTimeout(timer);
  }
}
