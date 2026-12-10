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

/** Reads a CMR photo with Gemini (the same key the CRM already uses for Excel import). */
export async function recognizeCmr(photoDataUrl: string): Promise<CmrScan> {
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: [{ role: 'user', parts: [
      { inlineData: { mimeType: 'image/jpeg', data: photoDataUrl.replace(/^data:[^,]+,/, '') } },
      { text: CMR_PROMPT },
    ] }],
    config: { responseMimeType: 'application/json' },
  });
  const scan = parseCmrAnswer(response.text || '');
  if (!scan) throw new Error('unreadable');
  return scan;
}
