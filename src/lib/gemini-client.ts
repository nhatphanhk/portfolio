import { GoogleGenAI } from '@google/genai';

export const GEMINI_MODELS = ['gemini-4-hydrogen', 'gemini-3.5-flash-lite'] as const;

export function createGeminiClient(apiKey: string) {
  return new GoogleGenAI({ apiKey, httpOptions: { retryOptions: { attempts: 1 } } });
}

export async function generateGeminiJsonText(
  client: GoogleGenAI, model: string, prompt: string, timeoutMs: number
) {
  const response = await client.models.generateContent({
    model,
    contents: prompt,
    config: {
      abortSignal: AbortSignal.timeout(timeoutMs),
      maxOutputTokens: 8192,
      temperature: 0.2,
      responseMimeType: 'application/json',
    },
  });
  if (response.candidates?.[0]?.finishReason !== 'STOP' || !response.text) {
    throw new Error('Gemini returned an incomplete response');
  }
  return response.text;
}
