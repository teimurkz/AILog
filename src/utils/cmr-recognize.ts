import { GoogleGenAI } from '@google/genai';
import { CMR_PROMPT, parseCmrAnswer, type CmrScan } from '../../shared/cmr-scan';

const MAX_SIDE = 2000; // enough to read handwriting, small enough to send from a phone on 4G

/** The photo as a JPEG data URL, shrunk so its longer side is at most MAX_SIDE pixels. */
export async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('image'));
      img.src = url;
    });
    const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

// The preview model first; if it is unavailable for this key, the stable one.
const MODELS = ['gemini-3-flash-preview', 'gemini-2.5-flash'];

/** Gemini's error as one short line for the screen (the API returns long JSON). */
export function shortError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  const message = raw.match(/"message"\s*:\s*"([^"]+)"/)?.[1] || raw;
  return message.replace(/\s+/g, ' ').slice(0, 200);
}

/** Reads a CMR photo with Gemini (the same key the CRM already uses for Excel import). */
export async function recognizeCmr(photoDataUrl: string): Promise<CmrScan> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const errors: string[] = [];
  for (const model of MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents: [{ role: 'user', parts: [
          { inlineData: { mimeType: 'image/jpeg', data: photoDataUrl.replace(/^data:[^,]+,/, '') } },
          { text: CMR_PROMPT },
        ] }],
        config: { responseMimeType: 'application/json' },
      });
      const scan = parseCmrAnswer(response.text || '');
      if (scan) return scan;
      errors.push(`${model}: ${(response.text || 'empty answer').slice(0, 120)}`);
    } catch (error) {
      console.error('CMR recognition failed with', model, error);
      errors.push(`${model}: ${shortError(error)}`);
    }
  }
  throw new Error(errors.join(' | '));
}
