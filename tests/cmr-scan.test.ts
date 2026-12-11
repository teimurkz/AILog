import test from 'node:test';
import assert from 'node:assert/strict';
import { cmrArrivalPlan, cmrPlates, findCmrTruck, parseCmrAnswer } from '../shared/cmr-scan';
import { DEFAULT_STAGES, normalizeEntry } from '../shared/truck-tracking';

const stages = DEFAULT_STAGES;
const truck = (raw: Record<string, any>) => normalizeEntry({ id: raw.invoice, productName: '', truckNumber: '', stageDates: {}, status: 'arrived', ...raw }, stages);

test('Gemini answers are read even with fences and words around the invoice numbers', () => {
  const scan = parseCmrAnswer('```json\n{"invoices":["Invoice No 583","#584","583",""],"truckNumber":"50V892TA","trailerNumber":"405831BA","productName":"сыр","cmrNumber":12,"sender":"Mehkaz","consignee":null}\n```');
  assert.deepEqual(scan, {
    invoices: ['583', '584'], truckNumber: '50V892TA', trailerNumber: '405831BA', productName: 'сыр',
    cmrNumber: '12', sender: 'Mehkaz', consignee: '',
  });
  assert.deepEqual(parseCmrAnswer('{"invoice":"Инвойс № 77"}')?.invoices, ['77']);
  assert.deepEqual(parseCmrAnswer('{"invoices":["SRL/2024/INV-583","MK-12-389.3","EXP-"]}')?.invoices, ['583', '389.3', 'EXP-']);
  assert.equal(parseCmrAnswer('I cannot read this photo'), null);
  assert.equal(parseCmrAnswer('{broken'), null);
});

test('tractor and trailer are written the way the team writes them', () => {
  assert.equal(cmrPlates({ truckNumber: '50V892TA', trailerNumber: '405831BA' }), '50V892TA/405831BA');
  assert.equal(cmrPlates({ truckNumber: '01KG 644 AVI', trailerNumber: '' }), '01KG644AVI');
  assert.equal(cmrPlates({ truckNumber: '', trailerNumber: '405831BA' }), '405831BA');
  assert.equal(cmrPlates({ truckNumber: '96AR365/96AR366', trailerNumber: '96AR366' }), '96AR365/96AR366');
});

test('the scanned truck is found by any invoice on the CMR, preferring one that has not arrived', () => {
  const old = truck({ id: 'old', invoice: '593', stageDates: { arrived: '2026-11-23' } });
  const waiting = truck({ id: 'new', invoice: '593' });
  const other = truck({ id: 'x', invoice: 'Mehkaz 600' });
  assert.equal(findCmrTruck([old, waiting, other], ['999', '593'])?.entry.id, 'new');
  assert.equal(findCmrTruck([old, waiting, other], ['600'])?.entry.id, 'x');
  assert.equal(findCmrTruck([old], ['593'])?.entry.id, 'old');
  assert.equal(findCmrTruck([old], ['999']), null);
});

test('saving an arrival fills the found truck or adds a new one to the first tab', () => {
  const arrival = { invoice: '583', productName: 'вилли', truckNumber: '449AJT02/50ABL02', date: '2026-12-10' };
  assert.deepEqual(cmrArrivalPlan(null, arrival, stages), { kind: 'create', row: {
    invoice: '583', productName: 'вилли', truckNumber: '449AJT02/50ABL02', stageDates: { arrived: '2026-12-10' }, status: 'arrived',
  } });

  const empty = truck({ invoice: '583' });
  assert.deepEqual(cmrArrivalPlan(empty, arrival, stages), {
    kind: 'update', replacesDate: '',
    patch: { truckNumber: '449AJT02/50ABL02', productName: 'вилли', stageDates: { arrived: '2026-12-10' } },
  });

  // An existing product name stays; another arrival date is replaced and said so.
  const dated = truck({ invoice: '583', productName: 'вилли 1 кг', truckNumber: '449AJT02/50ABL02', stageDates: { arrived: '2026-12-08' } });
  assert.deepEqual(cmrArrivalPlan(dated, arrival, stages), { kind: 'update', replacesDate: '2026-12-08', patch: { stageDates: { arrived: '2026-12-10' } } });
  assert.deepEqual(cmrArrivalPlan(dated, { ...arrival, date: '2026-12-08' }, stages), { kind: 'update', replacesDate: '', patch: {} });
});
