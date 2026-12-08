// Country of a truck by its plate number. The rules follow the plates in Iran's CIS Road lists
// ("97AB123/97AB124", "06KG998AKV-01KG988PF"): the tractor comes first, then the trailer.
export const PLATE_COUNTRIES = ['KZ', 'KG', 'UZ', 'TM', 'TJ', 'IR', 'RU', 'TR', 'AZ', 'BY', 'GE', 'AM', 'CN'] as const;
export type PlateCountry = typeof PLATE_COUNTRIES[number];

// Order matters: some formats overlap, the one usual on this route goes first.
const PATTERNS: [RegExp, PlateCountry][] = [
  [/^\d{2}KG\d{3,4}[A-Z]{1,3}$/, 'KG'],                             // 01KG485AUZ, 01KG5530M, trailer 01KG263PI
  [/^\d{3}[A-Z]{2,3}(0[1-9]|1\d|20)$/, 'KZ'],                       // 478GWB02, 884ZP13
  [/^\d{2}[A-Z]{2,3}(0[1-9]|1\d|20)$/, 'KZ'],                       // trailer 61ALP02
  [/^\d{2}[A-Z]{2}\d{3}$/, 'IR'],                                   // transit plate 97AB123
  [/^\d{2}[A-Z]\d{5}$/, 'IR'],                                      // national plate 86B359-10
  [/^0[2-9]\d{3}[A-Z]{3}$/, 'KG'],                                  // written without "KG"
  [/^(01|[1-9][05])(\d{3}[A-Z]{3}|[A-Z]\d{3}[A-Z]{2}|\d{4}[A-Z]{2})$/, 'UZ'], // 80555KAA, 80F775QA, trailer 804703AA
  [/^\d{4}T?(AG|AH|BN|DZ|LB|MR)[A-Z]?$/, 'TM'],                     // 6463AGI, trailer 7478TAG
  [/^[A-Z]{2}\d{4}(AG|AH|BN|DZ|LB|MR)$/, 'TM'],                     // AD1428MR
  [/^(AG|AH|BN|DZ|LB|MR)\d{4}TR$/, 'TM'],                           // trailer MR5976TR
  [/^T?(AG|AH|BN|DZ|LB|MR)[A-Z]?\d{4}$/, 'TM'],                    // written backwards: LBE4038
  [/^\d{4}[A-Z]{2}0[1-8]$/, 'TJ'],                                  // 4349RK01
  [/^0[1-8][A-Z]{2}\d{4}$/, 'TJ'],                                  // trailer 01AK4349
  [/^[ABEKMHOPCTYX]\d{3}[ABEKMHOPCTYX]{2}\d{2,3}$/, 'RU'],          // A123BC77
  [/^[ABEKMHOPCTYX]{2}\d{6,7}$/, 'RU'],                             // trailer AB1234 77
  [/^([A-Z]{2}\d{4}|[A-Z]\d{4}[A-Z])[1-8]$/, 'BY'],                 // AB1234-7
  [/^(0[1-9]|[1-7]\d|8[01])([A-Z]\d{4}|[A-Z]{2}\d{4}|[A-Z]{3}\d{2,3})$/, 'TR'], // 34ABC123
  [/^[A-Z]{2}\d{3}[A-Z]{2}$/, 'GE'],                                // AB123CD
];

const CYRILLIC = 'АВЕКМНОРСТУХГДЗИЛБФПЁ';
const LATIN = 'ABEKMHOPCTYXGDZILBFPE';
const latin = (value: string) => value.toUpperCase()
  .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06f0))
  .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
  .replace(/[А-ЯЁ]/g, letter => LATIN[CYRILLIC.indexOf(letter)] ?? 'Q');
const match = (plate: string) => PATTERNS.find(([pattern]) => pattern.test(plate))?.[1] ?? null;

const CODES = PLATE_COUNTRIES.join('|');
const EXPLICIT = new RegExp(String.raw`^\(?(${CODES})\)?[\s:-]+|[\s(-]+(${CODES})\)?$`);

/** The truck's country, or null when the number fits no known format. */
export function plateCountry(value: string | undefined): PlateCountry | null {
  const first = latin(value || '').split(/[\/\\,;|\n]/).map(part => part.trim()).find(Boolean) ?? '';
  const plate = first.replace(/[^A-Z0-9]/g, '');
  if ((first.match(/\d/g) || []).length < 3) return null;
  if (/[\u0600-\u06ff]/.test(first)) return 'IR'; // 74ع831ایران36
  if (/[\u4e00-\u9fff]/.test(first)) return 'CN';
  const whole = match(plate);
  if (whole) return whole;
  // A country code typed next to the number decides where formats look alike: "AZ 10AB123".
  const explicit = first.match(EXPLICIT);
  if (explicit) return (explicit[1] || explicit[2]) as PlateCountry;
  // Tractor and trailer through a dash or a space: "97AS907-73AA542", "92AX120-121".
  const tractor = match(first.split(/[\s-]+/)[0]);
  if (tractor) return tractor;
  // Or written together: "34AB58334AB584".
  for (let end = plate.length - 5; end >= 6; end -= 1) {
    const country = match(plate.slice(0, end));
    if (country && match(plate.slice(end))) return country;
  }
  return null;
}
