import test from 'node:test';
import assert from 'node:assert/strict';
import ExcelJS from 'exceljs';
import { DEFAULT_STAGES } from '../shared/truck-tracking';
import { TRACKING_LANGUAGES } from '../shared/truck-tracking-i18n';
import { buildUnloadQueue } from '../shared/unload-queue';
import { unloadQueueWorkbook } from '../src/utils/unload-queue-excel';

const today = new Date(2026, 11, 7);
const truck = (invoice: string, arrived: string, status = 'arrived', unloaded = '') => ({
  id: invoice, invoice, productName: 'вилли  2 кг', truckNumber: `${invoice}-02`, status, stageDates: { ...(arrived ? { arrived } : {}), ...(unloaded ? { unloaded } : {}) } as Record<string, string>,
});
const entries = [
  truck('new', '2026-12-07'), truck('nodate', ''), truck('oldest', '2026-12-01'), truck('future', '2027-12-01'),
  truck('long', '2026-12-04'), truck('gone', '2026-11-20', 'unloaded', '2026-12-05'), truck('gone2', '2026-10-20', 'moved', '2026-10-25'),
];

test('the longest-standing truck is first; unloaded ones are out; unusable dates go last', () => {
  const queue = buildUnloadQueue(entries, DEFAULT_STAGES, today);
  assert.deepEqual(queue.rows.map(row => [row.position, row.invoice, row.days, row.priority]), [
    [1, 'oldest', 6, 'urgent'], [2, 'long', 3, 'long'], [3, 'new', 0, 'normal'], [4, 'future', null, 'check'], [5, 'nodate', null, 'check'],
  ]);
  assert.equal(queue.maxDays, 6);
  // One truck unloaded in the last 14 days.
  assert.equal(queue.perDay, 1 / 14);
  assert.equal(queue.daysToClear, 70);
});

test('no recent unloading gives no forecast', () => {
  assert.equal(buildUnloadQueue([truck('a', '2026-12-01')], DEFAULT_STAGES, today).daysToClear, null);
});

test('the Excel sheet lists the queue in order in every language', async () => {
  const queue = buildUnloadQueue(entries, DEFAULT_STAGES, today);
  for (const language of TRACKING_LANGUAGES) {
    const buffer = await unloadQueueWorkbook(ExcelJS, queue, language, today).xlsx.writeBuffer();
    const copy = new ExcelJS.Workbook();
    await copy.xlsx.load(buffer as ArrayBuffer);
    const sheet = copy.worksheets[0];
    assert.deepEqual([7, 8, 9, 10, 11].map(row => sheet.getCell(row, 2).value), ['oldest', 'long', 'new', 'future', 'nodate']);
    assert.equal(sheet.getCell('D7').value, 'oldest-02');
    assert.equal(sheet.getCell('E7').value, '01.12.2026');
    assert.equal(sheet.getCell('F7').value, 6);
  }
});
