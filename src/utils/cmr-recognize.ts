import { shortInvoice, type CmrScan } from '../../shared/cmr-scan';
import { firebaseFetch } from '../services/firebase-fetch';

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

/** One short line for the screen. */
export function shortError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw.replace(/\s+/g, ' ').slice(0, 300);
}

/**
 * Reads a CMR photo on the CRM server (crmApi): the published site only has AI Studio's
 * placeholder Gemini key, the real one is a Firebase secret of the function.
 */
export async function recognizeCmr(photoDataUrl: string): Promise<CmrScan> {
  const response = await firebaseFetch('/api/cmr-scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ photo: photoDataUrl }),
    signal: AbortSignal.timeout(120000),
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 404) throw new Error('crmApi: /api/cmr-scan not found — the function needs a redeploy');
  if (!response.ok) throw new Error(data.error || `crmApi: HTTP ${response.status}`);
  const scan = data as CmrScan;
  // Also trimmed here, so an older crmApi still gives the short invoice.
  const invoices = (scan.invoices || []).map(shortInvoice).filter(Boolean);
  return { ...scan, invoices: [...new Set(invoices)] };
}
