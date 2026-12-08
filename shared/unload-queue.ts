// «На выгрузку авто»: trucks standing at the SVH and not unloaded yet, the longest-standing first.
import { daysSince, sortOldToNew, sortStages, stageDate, type TruckStage, type TruckTrackingEntry } from './truck-tracking';

export type UnloadPriority = 'urgent' | 'long' | 'normal' | 'check';

export interface UnloadQueueRow {
  position: number;
  invoice: string;
  productName: string;
  truckNumber: string;
  arrived: string;
  /** Days standing; null when the arrival date is missing or in the future. */
  days: number | null;
  priority: UnloadPriority;
  comment: string;
}

export interface UnloadQueue {
  rows: UnloadQueueRow[];
  /** Days after which a truck stands too long (the first stage's idle limit). */
  longFrom: number;
  urgentFrom: number;
  maxDays: number;
  /** Trucks unloaded per calendar day over the last two weeks; 0 when there were none. */
  perDay: number;
  /** Days to unload the whole queue at that pace; null when the pace is unknown. */
  daysToClear: number | null;
}

const PACE_DAYS = 14;
const DEFAULT_LIMIT = 2;
const URGENT_AFTER_LIMIT = 3;

export function buildUnloadQueue(entries: TruckTrackingEntry[], stages: TruckStage[], today = new Date()): UnloadQueue {
  const [arrival, unloading] = sortStages(stages);
  const longFrom = arrival?.idleDays && arrival.idleDays > 0 ? arrival.idleDays : DEFAULT_LIMIT;
  const urgentFrom = longFrom + URGENT_AFTER_LIMIT;
  const waiting = sortOldToNew(entries.filter(entry => arrival && entry.status === arrival.id
    && !(unloading && stageDate(entry, unloading.id))), stages)
    .map(entry => {
      const arrived = stageDate(entry, arrival.id);
      const since = daysSince(arrived, today);
      const days = since !== null && since >= 0 ? since : null;
      const priority: UnloadPriority = days === null ? 'check' : days >= urgentFrom ? 'urgent' : days >= longFrom ? 'long' : 'normal';
      return { invoice: entry.invoice, productName: entry.productName.replace(/\s+/g, ' ').trim(), truckNumber: entry.truckNumber || '', arrived, days, priority, comment: entry.comment || '' };
    });
  // Without a usable arrival date there is no place in the queue: those go last, to be checked.
  const rows = [...waiting.filter(row => row.days !== null), ...waiting.filter(row => row.days === null)]
    .map((row, index) => ({ position: index + 1, ...row }));

  const unloaded = unloading ? entries.filter(entry => {
    const ago = daysSince(stageDate(entry, unloading.id), today);
    return ago !== null && ago >= 0 && ago < PACE_DAYS;
  }).length : 0;
  const perDay = unloaded / PACE_DAYS;
  return {
    rows, longFrom, urgentFrom, perDay,
    maxDays: Math.max(0, ...rows.map(row => row.days ?? 0)),
    daysToClear: perDay ? Math.ceil(rows.length / perDay) : null,
  };
}
