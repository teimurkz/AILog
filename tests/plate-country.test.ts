import test from 'node:test';
import assert from 'node:assert/strict';
import { plateCountry } from '../shared/plate-country';

const cases: Record<string, string[]> = {
  IR: ['97AB123/97AB124', '97AS907-73AA542', '92AX120-121', '97AP949 - 950', '29AA887/888', '34AB58334AB584', '86B359-10/86B360-10', '74ع831ایران36', '۷۴ع۸۳۱ایران۳۶'],
  KZ: ['478GWB02/61ALP02', '884ZP13/57AHX13', '123 abc 02', '123 АВС 02', '467ACO08 - 27ACP05'],
  KG: ['01KG485AUZ/01KG263PI', '01KG5530M/01KG906PG', '06KG998AKV-01KG988PF', '08 KG 334 ASN'],
  UZ: ['80555KAA/804703AA', '80F775QA/801837BA', '40624KCA-403900CA'],
  TM: ['6463AGI/7478TAG', 'AD1428MR/MR5976TR', '9816MRE/3101TMR', 'LBE4038/TLB5615', '1358AGH TAG5071'],
  TJ: ['4349RK01/01AK4349', '1070OX01/01AA8107'],
  RU: ['А123ВС77', 'a 123 bc 777'],
  TR: ['34 ABC 123', 'TR 34AB123'],
  AZ: ['AZ 10AB123', '10-AB-123 AZ', '10AB123 (AZ)'],
  BY: ['AB 1234-7'],
  GE: ['CB-239CB/RR654-B'],
};

for (const [country, plates] of Object.entries(cases)) {
  test(`plates of ${country}`, () => { for (const plate of plates) assert.equal(plateCountry(plate), country, plate); });
}

test('unknown or unfinished numbers get no flag', () => {
  for (const value of [undefined, '', '-', '97A', 'нет номера', '12345', 'KZ']) assert.equal(plateCountry(value), null, String(value));
});
