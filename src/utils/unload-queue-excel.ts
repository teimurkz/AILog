import type ExcelJSType from 'exceljs';
import { formatTrackingDate, todayIso } from '../../shared/truck-tracking';
import { TRACKING_TEXT, type TrackingLanguage } from '../../shared/truck-tracking-i18n';
import type { UnloadPriority, UnloadQueue } from '../../shared/unload-queue';

const FILLS: Record<UnloadPriority, string | null> = { urgent: 'FFFFD9D9', long: 'FFFFF2CC', normal: null, check: 'FFE7E6E6' };
const WIDTHS = [10, 12, 46, 16, 13, 10, 18, 30, 16];

/** One printable sheet: a short summary, then the queue with an empty column to tick off unloaded trucks. */
export function unloadQueueWorkbook(excel: typeof ExcelJSType, queue: UnloadQueue, language: TrackingLanguage, today = new Date()) {
  const text = TRACKING_TEXT[language];
  const q = text.unloadQueue;
  const workbook = new excel.Workbook();
  const sheet = workbook.addWorksheet(q.sheet, {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } },
  });
  WIDTHS.forEach((width, index) => { sheet.getColumn(index + 1).width = width; });

  const count = (priority: UnloadPriority) => queue.rows.filter(row => row.priority === priority).length;
  sheet.addRow([q.title(formatTrackingDate(todayIso(today)))]).font = { bold: true, size: 15 };
  sheet.addRow([q.summary(queue.rows.length, queue.maxDays)]).font = { bold: true };
  sheet.addRow([q.counts(count('urgent'), queue.urgentFrom, count('long'), queue.longFrom)]);
  if (queue.daysToClear !== null) sheet.addRow([q.pace(queue.perDay.toFixed(1), queue.daysToClear)]);
  sheet.addRow([]);

  const border = { style: 'thin' as const, color: { argb: 'FFBFBFBF' } };
  const box = { top: border, left: border, bottom: border, right: border };
  const header = sheet.addRow([q.position, text.invoice, text.productName, text.truckNumber, q.arrived, q.days, q.priority, text.comment, q.done]);
  header.height = 30;
  header.eachCell(cell => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E78' } };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = box;
  });
  queue.rows.forEach(item => {
    const row = sheet.addRow([item.position, item.invoice, item.productName, item.truckNumber, formatTrackingDate(item.arrived), item.days ?? '', q.priorities[item.priority], item.comment, '']);
    const lines = Math.max(1, Math.ceil(item.productName.length / 42), Math.ceil(item.comment.length / 27));
    row.height = Math.max(20, lines * 15);
    for (let column = 1; column <= WIDTHS.length; column += 1) {
      const cell = row.getCell(column);
      cell.border = box;
      cell.alignment = { vertical: 'middle', wrapText: true, ...(column === 3 || column === 8 ? {} : { horizontal: 'center' as const }) };
      const fill = FILLS[item.priority];
      if (fill && column < WIDTHS.length) cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } };
    }
    row.getCell(2).font = { bold: true };
    row.getCell(6).font = { bold: true };
  });

  sheet.views = [{ state: 'frozen', ySplit: header.number, rightToLeft: language === 'fa' }];
  sheet.pageSetup.printTitlesRow = `${header.number}:${header.number}`;
  sheet.autoFilter = { from: { row: header.number, column: 1 }, to: { row: header.number + queue.rows.length, column: WIDTHS.length } };
  return workbook;
}

export async function downloadUnloadQueue(queue: UnloadQueue, language: TrackingLanguage) {
  const { default: excel } = await import('exceljs');
  const buffer = await unloadQueueWorkbook(excel, queue, language).xlsx.writeBuffer();
  const url = URL.createObjectURL(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `Na_vygruzku_avto_${todayIso()}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
