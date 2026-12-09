// "Слежка авто": trucks that have already reached our SVH (temporary storage warehouse).
// Replaces the team's Excel sheet. The stages (tabs) are configured by the team and stored in
// Firestore; by default they are: arrived at the SVH → unloaded at the SVH → moved to the
// commercial warehouse. Every stage has its own date column. Dates are stored as YYYY-MM-DD.

import { TRACKING_LANGUAGES, type TrackingLanguage } from './truck-tracking-i18n';

export const STAGE_COLORS = ['blue', 'amber', 'emerald', 'violet', 'rose', 'cyan', 'orange', 'slate'] as const;
export type StageColor = typeof STAGE_COLORS[number];

export type StageNames = Partial<Record<TrackingLanguage, string>>;

export interface TruckStage {
  id: string;
  /** Tab name; the fallback when there is no name in the viewer's language. */
  label: string;
  /** Header of the stage's date column; fallback like `label`. */
  dateLabel: string;
  /** Tab name per CRM language. */
  labels?: StageNames;
  /** Date column header per CRM language. */
  dateLabels?: StageNames;
  color: StageColor;
  order: number;
  /** Days a truck may stay in this stage before it is flagged as idle; empty = not tracked. */
  idleDays?: number | null;
  /** What this stage's date sets on the linked shipment (see shipment-link.ts); empty = nothing. */
  shipmentSync?: 'customs' | 'unloaded' | null;
}

export const DEFAULT_STAGES: TruckStage[] = [
  {
    id: 'arrived', label: 'Прибыла на СВХ', dateLabel: 'Дата прибытия', color: 'blue', order: 0, idleDays: 2,
    labels: { ru: 'Прибыла на СВХ', en: 'Arrived at TSW', fa: 'رسیده به انبار موقت گمرکی' },
    dateLabels: { ru: 'Дата прибытия', en: 'Arrival date', fa: 'تاریخ ورود' },
  },
  {
    id: 'unloaded', label: 'Выгружена на СВХ', dateLabel: 'Разгрузили на СВХ', color: 'amber', order: 1, idleDays: 3,
    labels: { ru: 'Выгружена на СВХ', en: 'Unloaded at TSW', fa: 'تخلیه در انبار موقت' },
    dateLabels: { ru: 'Разгрузили на СВХ', en: 'Unloaded at TSW', fa: 'تاریخ تخلیه در انبار موقت' },
  },
  {
    id: 'moved', label: 'Перемещена на склад', dateLabel: 'Перемещено на склад', color: 'emerald', order: 2, idleDays: null,
    labels: { ru: 'Перемещена на склад', en: 'Moved to warehouse', fa: 'منتقل‌شده به انبار تجاری' },
    dateLabels: { ru: 'Перемещено на склад', en: 'Moved to commercial warehouse', fa: 'تاریخ انتقال به انبار تجاری' },
  },
];

const pickName = (names: StageNames | undefined, fallback: string, language: TrackingLanguage) =>
  names?.[language]?.trim() || fallback || TRACKING_LANGUAGES.map(other => names?.[other]?.trim()).find(Boolean) || '';

/** The stage's tab name in the viewer's language, falling back to any name it has. */
export const stageLabel = (stage: TruckStage, language: TrackingLanguage) => pickName(stage.labels, stage.label, language);
export const stageDateLabel = (stage: TruckStage, language: TrackingLanguage) => pickName(stage.dateLabels, stage.dateLabel, language);

/** Every name of the stage in every language, used to recognise pasted headers and statuses. */
const allNames = (stage: TruckStage, field: 'label' | 'dateLabel') => {
  const names = field === 'label' ? stage.labels : stage.dateLabels;
  return [stage[field], ...TRACKING_LANGUAGES.map(language => names?.[language] || '')].filter(Boolean);
};

export interface TruckTrackingEntry {
  id: string;
  invoice: string;
  productName: string;
  /** Plate number; trucks added before this field have none. */
  truckNumber?: string;
  /** Stage id → date the truck reached that stage. */
  stageDates: Record<string, string>;
  /** Stage id. */
  status: string;
  comment?: string;
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
  statusChangedAt?: string;
}

/** A change to one entry; `stageDates` holds only the dates that change. */
export interface TruckTrackingPatch {
  invoice?: string;
  productName?: string;
  truckNumber?: string;
  comment?: string;
  status?: string;
  stageDates?: Record<string, string>;
}

export type TruckTrackingImportRow = Pick<TruckTrackingEntry, 'invoice' | 'productName' | 'truckNumber' | 'stageDates' | 'status' | 'comment'>;

export function sortStages(stages: TruckStage[]): TruckStage[] {
  return [...stages]
    .map(stage => ({ ...stage, color: (STAGE_COLORS as readonly string[]).includes(stage.color) ? stage.color : 'slate' as StageColor }))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.label.localeCompare(b.label, 'ru'));
}

export function newStageId() {
  return `stage_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Brings a stored document to the current shape; trucks in a deleted stage show in the first one. */
export function normalizeEntry(raw: Record<string, any>, stages: TruckStage[]): TruckTrackingEntry {
  const stageDates = raw.stageDates && typeof raw.stageDates === 'object' ? { ...raw.stageDates } : {};
  const status = stages.some(stage => stage.id === raw.status) ? raw.status : stages[0]?.id ?? '';
  return { ...raw, id: raw.id, invoice: raw.invoice || '', productName: raw.productName || '', truckNumber: raw.truckNumber || '', comment: raw.comment || '', stageDates, status } as TruckTrackingEntry;
}

export const stageDate = (entry: Pick<TruckTrackingEntry, 'stageDates'>, stageId: string) => entry.stageDates?.[stageId] || '';

const pad = (value: number) => String(value).padStart(2, '0');

export function todayIso(today = new Date()) {
  return `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
}

// Accepts what Excel copies: 23.10.2026, 23/10/26, 2026-10-23 or an Excel serial number.
export function parseTrackingDate(value: unknown): string {
  const text = String(value ?? '').trim();
  if (!text) return '';
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (match) return `${match[1]}-${pad(+match[2])}-${pad(+match[3])}`;
  match = text.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})$/);
  if (match) {
    const year = match[3].length === 2 ? 2000 + +match[3] : +match[3];
    const [day, month] = [+match[1], +match[2]];
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return `${year}-${pad(month)}-${pad(day)}`;
    return '';
  }
  if (/^\d{5}$/.test(text)) {
    const date = new Date(Date.UTC(1899, 11, 30) + +text * 86400000);
    return date.toISOString().slice(0, 10);
  }
  return '';
}

export function formatTrackingDate(value?: string): string {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}.${match[2]}.${match[1]}` : '';
}

/** Whole days from the date until today (0 = today); null for an empty or invalid date. */
export function daysSince(date: string, today = new Date()): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  return Math.round((Date.parse(todayIso(today)) - Date.parse(date)) / 86400000);
}

/** How long the truck has been in its current stage: from that stage's date, or the latest earlier one. */
export function daysInStage(entry: Pick<TruckTrackingEntry, 'status' | 'stageDates'>, stages: TruckStage[], today = new Date()) {
  const index = stages.findIndex(stage => stage.id === entry.status);
  for (let i = index; i >= 0; i -= 1) {
    const date = stageDate(entry, stages[i].id);
    if (date) return daysSince(date, today);
  }
  return null;
}

/**
 * Parking days at the SVH: the unloading date (second stage) minus the arrival date (first stage).
 * Not unloaded yet: the days so far, marked open. An unloading before the arrival is a typo: no days.
 */
export function parkingDaysOf(entry: Pick<TruckTrackingEntry, 'stageDates'>, stages: TruckStage[], today = new Date()): { days: number | null; open: boolean } {
  const [arrival, unloading] = sortStages(stages);
  const from = arrival ? stageDate(entry, arrival.id) : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from)) return { days: null, open: false };
  const to = unloading ? stageDate(entry, unloading.id) : '';
  if (!to) return { days: daysSince(from, today), open: true };
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000);
  return Number.isFinite(days) && days >= 0 ? { days, open: false } : { days: null, open: false };
}

export function isTruckIdle(entry: Pick<TruckTrackingEntry, 'status' | 'stageDates'>, stages: TruckStage[], today = new Date()) {
  const limit = stages.find(stage => stage.id === entry.status)?.idleDays;
  const days = daysInStage(entry, stages, today);
  return Boolean(limit && limit > 0) && days !== null && days >= (limit as number);
}

/**
 * Filling in a later stage's date moves the truck to that stage; clearing the date of the
 * current stage steps it back to the furthest earlier stage that has a date.
 * Returns null when the status should stay as it is.
 */
export function statusAfterDateEdit(
  entry: Pick<TruckTrackingEntry, 'status' | 'stageDates'>, stages: TruckStage[], stageId: string, value: string,
): string | null {
  const target = stages.findIndex(stage => stage.id === stageId);
  const current = stages.findIndex(stage => stage.id === entry.status);
  if (value && target > current) return stageId;
  if (!value && stageId === entry.status) {
    for (let i = target - 1; i >= 0; i -= 1) if (stageDate(entry, stages[i].id)) return stages[i].id;
    return target > 0 ? stages[0].id : null;
  }
  return null;
}

/** Moving a truck to a stage by hand fills that stage's empty date with today (still editable). */
export function stagePatch(entry: Pick<TruckTrackingEntry, 'stageDates'>, stageId: string, today = new Date()): TruckTrackingPatch {
  return stageDate(entry, stageId) ? { status: stageId } : { status: stageId, stageDates: { [stageId]: todayIso(today) } };
}

const normalizeText = (value: string) => value.toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

// Recognises headers and statuses of the default stages written in other words (RU / EN / FA).
const DEFAULT_STAGE_ALIASES: [RegExp, string][] = [
  [/перемещ|коммерч|склад|moved|move|warehouse|انتقال|انبار تجاری/i, 'moved'],
  [/разгру|выгру|unload|تخلیه/i, 'unloaded'],
  [/прибы|приех|arriv|رسید|ورود/i, 'arrived'],
];

function findStage(text: string, stages: TruckStage[], fields: ('label' | 'dateLabel')[]): TruckStage | undefined {
  const value = normalizeText(text);
  if (!value) return undefined;
  const byId = stages.find(stage => stage.id === text.trim());
  if (byId) return byId;
  const exact = stages.find(stage => fields.some(field => allNames(stage, field).some(name => normalizeText(name) === value)));
  if (exact) return exact;
  const partial = stages.find(stage => fields.some(field => allNames(stage, field).some(raw => {
    const name = normalizeText(raw);
    return name.length > 3 && (value.includes(name) || name.includes(value));
  })));
  if (partial) return partial;
  const alias = DEFAULT_STAGE_ALIASES.find(([pattern, id]) => pattern.test(value) && stages.some(stage => stage.id === id));
  return alias ? stages.find(stage => stage.id === alias[1]) : undefined;
}

export const parseStageStatus = (value: unknown, stages: TruckStage[]) =>
  findStage(String(value ?? ''), stages, ['label', 'dateLabel'])?.id ?? null;

type Column = 'invoice' | 'productName' | 'truckNumber' | 'status' | 'comment' | `date:${string}` | undefined;
const FIXED_HEADERS: [RegExp, Column][] = [
  [/инвойс|invoice|счет|счёт|فاکتور|اینویس/i, 'invoice'],
  [/наимен|продукт|товар|product|کالا|محصول/i, 'productName'],
  [/(номер|№).*(авто|машин|фур)|гос\.?\s*номер|(truck|plate|vehicle)\s*(no\b|number|№)|شماره (کامیون|ماشین)|پلاک/i, 'truckNumber'],
  [/статус|status|وضعیت/i, 'status'],
  [/коммент|примеч|comment|note|توضیح/i, 'comment'],
];
const YES = /^(да|yes|\+|✓|v|بله)$/i;

/** Column order used when the pasted rows have no header (the team's original sheet). */
export function defaultPasteColumns(stages: TruckStage[], text: { invoice: string; productName: string; status: string }, language: TrackingLanguage): string[] {
  return [text.invoice, text.productName, ...stages.slice(0, 2).map(stage => stageDateLabel(stage, language)), text.status];
}

/** Parses rows copied from Excel (tab-separated); a header row is optional. */
export function parseTruckTrackingPaste(text: string, stages: TruckStage[]): TruckTrackingImportRow[] {
  const lines = text.replace(/\r/g, '').split('\n').filter(line => line.trim());
  if (!lines.length || !stages.length) return [];
  const split = (line: string) => line.split('\t').map(cell => cell.trim().replace(/^"(.*)"$/s, '$1'));
  const headerColumn = (cell: string): Column => {
    const fixed = FIXED_HEADERS.find(([pattern]) => pattern.test(cell))?.[1];
    if (fixed) return fixed;
    const stage = findStage(cell, stages, ['dateLabel', 'label']);
    return stage ? `date:${stage.id}` : undefined;
  };
  const headerColumns = split(lines[0]).map(headerColumn);
  const hasHeader = headerColumns.filter(Boolean).length >= 2;
  const columns: Column[] = hasHeader ? headerColumns
    : ['invoice', 'productName', ...stages.slice(0, 2).map(stage => `date:${stage.id}` as Column), 'status'];

  return (hasHeader ? lines.slice(1) : lines).map(line => {
    const cells = split(line);
    const value = (column: Column) => {
      const index = columns.indexOf(column);
      return index >= 0 ? cells[index] ?? '' : '';
    };
    const stageDates: Record<string, string> = {};
    let reached = -1;
    stages.forEach((stage, index) => {
      const raw = value(`date:${stage.id}`);
      const date = parseTrackingDate(raw);
      if (date) stageDates[stage.id] = date;
      // A "да"/"+" in a stage column without a date still means the stage is done.
      if (date || YES.test(raw)) reached = index;
    });
    return {
      invoice: value('invoice'),
      productName: value('productName'),
      truckNumber: value('truckNumber'),
      stageDates,
      status: parseStageStatus(value('status'), stages) ?? stages[Math.max(reached, 0)].id,
      comment: value('comment'),
    };
  }).filter(row => row.invoice || row.productName);
}

// Several invoices pasted into the search field at once (an Excel column, or numbers
// separated by commas or spaces) show all of those trucks.
const invoiceKey = (value: string) => value.toLowerCase().replace(/\s+/g, '');
const invoiceNumber = (value: string) => { const match = value.match(/(\d+)\s*$/); return match ? String(Number(match[1])) : ''; };

/** The invoices of a pasted list, or null for an ordinary search (one value, words, dates). */
export function invoiceList(query: string): string[] | null {
  let parts = query.split(/[\r\n\t,;]+/).map(part => part.trim()).filter(Boolean);
  if (parts.length < 2) {
    parts = query.trim().split(/\s+/).filter(Boolean);
    // Only numbers-like values: "Молоко 1л" or a date stays an ordinary search.
    if (parts.some(part => (part.match(/\d/g) || []).length < 3 || /^\d{1,2}[./]\d{1,2}[./]\d{2,4}$/.test(part))) return null;
  }
  const unique = [...new Map(parts.map(part => [invoiceKey(part), part])).values()];
  return unique.length >= 2 ? unique : null;
}

/** Trucks whose invoice is in the list (exactly, or by its number), and the invoices not found. */
export function searchInvoiceList<T extends { invoice: string }>(entries: T[], list: string[]) {
  const matches = (entry: T, wanted: string) => {
    const number = invoiceNumber(wanted);
    return invoiceKey(entry.invoice || '') === invoiceKey(wanted) || (number !== '' && invoiceNumber(entry.invoice || '') === number);
  };
  return {
    entries: entries.filter(entry => list.some(wanted => matches(entry, wanted))),
    missing: list.filter(wanted => !entries.some(entry => matches(entry, wanted))),
  };
}

// The search field looks in one place at a time: the invoice, the truck number, or everywhere.
export type TrackingSearchMode = 'invoice' | 'truck' | 'all';
export const TRACKING_SEARCH_MODES: TrackingSearchMode[] = ['invoice', 'truck', 'all'];

// Plates are typed with or without spaces, dashes and slashes: "01KG644AVI / 01KG894PL".
const plateKey = (value: string) => value.toUpperCase().replace(/[^\p{L}\p{N}]/gu, '');

/** The typed invoice is part of the entry's invoice (the truck number and the rest are ignored). */
export function matchesInvoiceSearch(entry: { invoice?: string }, query: string): boolean {
  const wanted = invoiceKey(query);
  return wanted !== '' && invoiceKey(entry.invoice || '').includes(wanted);
}

/** The typed plate (or any of several, separated by commas or lines) is part of the truck number. */
export function matchesTruckSearch(entry: { truckNumber?: string }, query: string): boolean {
  const plate = plateKey(entry.truckNumber || '');
  const wanted = query.split(/[\r\n\t,;]+/).map(plateKey).filter(Boolean);
  return plate !== '' && wanted.some(part => plate.includes(part));
}

// Excel export: filtered by the arrival date (the first stage) and statuses, oldest first.
export interface TrackingExportFilter { from?: string; to?: string; statuses?: string[] }

const arrivalOf = (entry: Pick<TruckTrackingEntry, 'stageDates'>, stages: TruckStage[]) => {
  const first = sortStages(stages)[0];
  return first ? stageDate(entry, first.id) : '';
};

/** Trucks from old to new by arrival date (then by when they were added); no arrival date goes last. */
export function sortOldToNew<T extends Pick<TruckTrackingEntry, 'stageDates' | 'createdAt' | 'invoice'>>(entries: T[], stages: TruckStage[]): T[] {
  return [...entries].sort((a, b) => {
    const [left, right] = [arrivalOf(a, stages), arrivalOf(b, stages)];
    if (left !== right) return !left ? 1 : !right ? -1 : left.localeCompare(right);
    return (a.createdAt || '').localeCompare(b.createdAt || '') || (a.invoice || '').localeCompare(b.invoice || '', undefined, { numeric: true });
  });
}

export function trackingExportRows<T extends TruckTrackingEntry>(entries: T[], stages: TruckStage[], filter: TrackingExportFilter): T[] {
  const statuses = filter.statuses?.length ? new Set(filter.statuses) : null;
  return sortOldToNew(entries.filter(entry => {
    if (statuses && !statuses.has(entry.status)) return false;
    if (!filter.from && !filter.to) return true;
    const arrived = arrivalOf(entry, stages);
    return Boolean(arrived) && (!filter.from || arrived >= filter.from) && (!filter.to || arrived <= filter.to);
  }), stages);
}

/** Months ("2026-10") that have trucks by arrival date, oldest first. */
export function trackingMonths(entries: Pick<TruckTrackingEntry, 'stageDates'>[], stages: TruckStage[]): string[] {
  return [...new Set(entries.map(entry => arrivalOf(entry, stages).slice(0, 7)).filter(Boolean))].sort();
}

export type TrackingExportScope = 'selected' | 'found' | 'all';

/**
 * What an export can cover, the narrowest first: the ticked rows, then the rows the search left
 * on screen, then everything. The first one is what the user expects when pressing Export.
 */
export function trackingExportScopes<T extends { id: string }>(
  entries: T[], selectedIds: ReadonlySet<string>, found: T[], searching: boolean,
): Array<{ scope: TrackingExportScope; entries: T[] }> {
  const scopes: Array<{ scope: TrackingExportScope; entries: T[] }> = [];
  const selected = entries.filter(entry => selectedIds.has(entry.id));
  if (selected.length) scopes.push({ scope: 'selected', entries: selected });
  if (searching) scopes.push({ scope: 'found', entries: found });
  scopes.push({ scope: 'all', entries });
  return scopes;
}
