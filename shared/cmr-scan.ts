// Phone scanner of CMR consignment notes for "Слежка авто": Gemini reads the photo, these
// helpers turn its answer into the truck's arrival (an existing invoice or a new truck).
import { searchInvoiceList, statusAfterDateEdit, stageDate, sortStages, type TruckStage, type TruckTrackingEntry, type TruckTrackingPatch } from './truck-tracking';

export const CMR_SCAN_PATH = '/cmr-scan';

/** What was read from one CMR. Empty strings when a field is not on the document. */
export interface CmrScan {
  invoices: string[];
  truckNumber: string;
  trailerNumber: string;
  productName: string;
  cmrNumber: string;
  sender: string;
  consignee: string;
}

export const CMR_PROMPT = `You read a photo of a CMR (international road consignment note, "Международная товарно-транспортная накладная").
It may be printed or handwritten, in Russian, English, Persian or mixed.

Find:
- invoices: the invoice numbers, usually in box 5 "Прилагаемые документы / Documents attached" or a line like "INVOICE : #583" (e.g. "Invoice 583", "Mehkaz 583", "Инвойс № 583", "فاکتور 583"). Give each as written, without the words "Invoice", "Инвойс", "№", "#". Several numbers are possible.
- truckNumber: the registration number of the tractor (тягач), as written, in Latin letters and digits (e.g. "50V892TA", "01KG644AVI", "6463AGI", "96AR365").
- trailerNumber: the registration number of the trailer (прицеп / полуприцеп), if separate.
- productName: the goods (box 9), short, in Russian if you can translate it (e.g. "сыр", "молоко", "сливки").
- cmrNumber: the CMR's own number, if printed.
- sender: box 1 (sender / отправитель), short.
- consignee: box 2 (consignee / получатель), short.

Use an empty string for anything you cannot read. Do not invent numbers.
Answer ONLY with JSON: {"invoices":[],"truckNumber":"","trailerNumber":"","productName":"","cmrNumber":"","sender":"","consignee":""}`;

const text = (value: unknown) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

/** A long CMR invoice like "SRL/2024-583" is tracked by its digits after the last "-": "583". */
export function shortInvoice(value: string): string {
  if (!value.includes('-')) return value;
  const digits = value.slice(value.lastIndexOf('-') + 1).match(/\d+(?:\.\d+)?/);
  return digits ? digits[0] : value;
}

/** Gemini's answer (JSON, maybe wrapped in ```json fences) as a CmrScan; null if unreadable. */
export function parseCmrAnswer(answer: string): CmrScan | null {
  const cleaned = answer.replace(/```(?:json)?/gi, '').trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  let raw: any;
  try { raw = JSON.parse(cleaned.slice(start, end + 1)); } catch { return null; }
  if (!raw || typeof raw !== 'object') return null;
  const invoices = (Array.isArray(raw.invoices) ? raw.invoices : [raw.invoices ?? raw.invoice])
    .map(text)
    .map((value: string) => value.replace(/^(invoice|inv\.?|инвойс|счет|счёт|фактура|فاکتور)\s*:?\s*(no\.?|№|#)?\s*/i, '').replace(/^#\s*/, '').trim())
    .map(shortInvoice)
    .filter(Boolean);
  return {
    invoices: [...new Set<string>(invoices)],
    truckNumber: text(raw.truckNumber),
    trailerNumber: text(raw.trailerNumber),
    productName: text(raw.productName),
    cmrNumber: text(raw.cmrNumber),
    sender: text(raw.sender),
    consignee: text(raw.consignee),
  };
}

const compact = (value: string) => value.toUpperCase().replace(/\s+/g, '');

/** Tractor and trailer as the team writes them: "50V892TA/405831BA". */
export function cmrPlates(scan: Pick<CmrScan, 'truckNumber' | 'trailerNumber'>): string {
  const truck = compact(scan.truckNumber);
  const trailer = compact(scan.trailerNumber);
  if (!trailer || truck.includes(trailer)) return truck;
  if (!truck) return trailer;
  return `${truck}/${trailer}`;
}

/** The truck of the first recognised invoice that is already tracked, and which invoice it was. */
export function findCmrTruck<T extends TruckTrackingEntry>(entries: T[], invoices: string[]): { entry: T; invoice: string } | null {
  for (const invoice of invoices) {
    const found = searchInvoiceList(entries, [invoice]).entries;
    if (found.length) {
      // Two trucks with one invoice: the one that has not arrived yet is the one at the gate.
      const waiting = found.find(entry => !Object.values(entry.stageDates || {}).some(Boolean));
      return { entry: waiting || found[0], invoice };
    }
  }
  return null;
}

export interface CmrArrival { invoice: string; productName: string; truckNumber: string; date: string }

export type CmrArrivalPlan =
  | { kind: 'update'; patch: TruckTrackingPatch; replacesDate: string }
  | { kind: 'create'; row: { invoice: string; productName: string; truckNumber: string; stageDates: Record<string, string>; status: string } };

/** What saving the arrival does: fill the found truck, or add a new one to the first tab. */
export function cmrArrivalPlan(entry: TruckTrackingEntry | null, arrival: CmrArrival, stages: TruckStage[]): CmrArrivalPlan {
  const first = sortStages(stages)[0];
  const truckNumber = arrival.truckNumber.trim();
  const productName = arrival.productName.trim();
  if (!entry) {
    return { kind: 'create', row: {
      invoice: arrival.invoice.trim(), productName, truckNumber,
      stageDates: arrival.date ? { [first.id]: arrival.date } : {}, status: first.id,
    } };
  }
  const current = stageDate(entry, first.id);
  const patch: TruckTrackingPatch = {};
  if (truckNumber && truckNumber !== (entry.truckNumber || '')) patch.truckNumber = truckNumber;
  if (!entry.productName && productName) patch.productName = productName;
  if (arrival.date && arrival.date !== current) {
    patch.stageDates = { [first.id]: arrival.date };
    const status = statusAfterDateEdit(entry, stages, first.id, arrival.date);
    if (status) patch.status = status;
  }
  return { kind: 'update', patch, replacesDate: current && arrival.date && current !== arrival.date ? current : '' };
}
