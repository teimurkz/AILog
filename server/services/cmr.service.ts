import { getGemini } from '../config/gemini.js';
import { CMR_PROMPT, parseCmrAnswer, type CmrScan } from '../../shared/cmr-scan.js';

// The preview model first; if it is unavailable for this key, the stable one.
const MODELS = ['gemini-3-flash-preview', 'gemini-2.5-flash'];

export class CmrScanError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

/** Gemini's error as one short line (the API returns long JSON). */
const shortError = (error: unknown) => {
  const raw = error instanceof Error ? error.message : String(error);
  return (raw.match(/"message"\s*:\s*"([^"]+)"/)?.[1] || raw).replace(/\s+/g, ' ').slice(0, 200);
};

/** Reads a CMR photo (a JPEG/PNG data URL) with the server's Gemini key. */
export async function recognizeCmrPhoto(photo: unknown): Promise<CmrScan> {
  const match = typeof photo === 'string' ? photo.match(/^data:(image\/[\w.+-]+);base64,([A-Za-z0-9+/=]+)$/) : null;
  if (!match) throw new CmrScanError('Нужно фото CMR (JPEG или PNG).', 400);
  const ai = getGemini();
  if (!ai) throw new CmrScanError('GEMINI_API_KEY is not set for crmApi', 503);

  const errors: string[] = [];
  for (const model of MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [{ inlineData: { mimeType: match[1], data: match[2] } }, { text: CMR_PROMPT }] }],
        config: { responseMimeType: 'application/json' },
      });
      const scan = parseCmrAnswer(response.text || '');
      if (scan) return scan;
      errors.push(`${model}: ${(response.text || 'empty answer').slice(0, 120)}`);
    } catch (error) {
      console.error('CMR recognition failed with', model, shortError(error));
      errors.push(`${model}: ${shortError(error)}`);
    }
  }
  throw new CmrScanError(errors.join(' | '), 502);
}
