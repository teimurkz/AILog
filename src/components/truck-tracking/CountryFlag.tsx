import React from 'react';
import type { PlateCountry } from '../../../shared/plate-country';

// Drawn here because Windows shows emoji flags as letters. Simplified for a 18×12 px size.
const stripes = (...colors: string[]) => colors.map((color, index) =>
  <rect key={index} y={(16 / colors.length) * index} width="24" height={16 / colors.length + 0.1} fill={color} />);
const star = (x: number, y: number, size: number, fill: string) =>
  <path transform={`translate(${x} ${y}) scale(${size})`} fill={fill} d="M0-1 .24-.31.95-.31.38.12.59.81 0 .4-.59.81-.38.12-.95-.31-.24-.31Z" />;
const crescent = (x: number, y: number, r: number, fill: string, background: string) =>
  <><circle cx={x} cy={y} r={r} fill={fill} /><circle cx={x + r * 0.35} cy={y} r={r * 0.8} fill={background} /></>;

const FLAGS: Record<PlateCountry, React.ReactNode> = {
  KZ: <><rect width="24" height="16" fill="#00AFCA" /><circle cx="13" cy="6.5" r="3" fill="#FEC50C" /><path d="M7 9.5q6 5 12 0-2 4.5-6 4.5T7 9.5Z" fill="#FEC50C" /><rect x="1.5" y="1" width="1.5" height="14" fill="#FEC50C" /></>,
  KG: <><rect width="24" height="16" fill="#E8112D" /><circle cx="12" cy="8" r="4.8" fill="#FFEF00" /><circle cx="12" cy="8" r="2.6" fill="none" stroke="#E8112D" strokeWidth=".9" /><path d="M10 6.5l4 3m0-3l-4 3" stroke="#E8112D" strokeWidth=".7" /></>,
  UZ: <>{stripes('#0099B5', '#FFFFFF', '#1EB53A')}<path d="M0 5.3h24M0 10.7h24" stroke="#CE1126" strokeWidth=".7" />{crescent(4, 2.6, 1.9, '#FFFFFF', '#0099B5')}{[7.5, 9.5, 11.5].map(x => <circle key={x} cx={x} cy="3.4" r=".55" fill="#FFFFFF" />)}{[9.5, 11.5].map(x => <circle key={x} cx={x} cy="1.6" r=".55" fill="#FFFFFF" />)}</>,
  TM: <><rect width="24" height="16" fill="#00843D" /><rect x="3" width="4.5" height="16" fill="#C8102E" />{[2.5, 6.2, 9.8, 13.5].map(y => <circle key={y} cx="5.25" cy={y} r="1.2" fill="#FFC72C" stroke="#FFFFFF" strokeWidth=".4" />)}{crescent(12, 4.5, 2.6, '#FFFFFF', '#00843D')}{star(15.8, 3, 0.9, '#FFFFFF')}{star(16.2, 5.8, 0.9, '#FFFFFF')}</>,
  TJ: <><rect width="24" height="16" fill="#FFFFFF" /><rect width="24" height="4.6" fill="#CC0000" /><rect y="11.4" width="24" height="4.6" fill="#006600" /><path d="M10 10.2V8l1.2 1 .8-1.6.8 1.6L14 8v2.2Z" fill="#F8C300" />{[9, 12, 15].map(x => <circle key={x} cx={x} cy={x === 12 ? 5.9 : 6.8} r=".6" fill="#F8C300" />)}</>,
  IR: <>{stripes('#239F40', '#FFFFFF', '#DA0000')}<path d="M0 5.3h24M0 10.7h24" stroke="#FFFFFF" strokeWidth=".6" strokeDasharray=".8 .8" /><path d="M12 5.9v4.2M10.6 6.3q-1.2 2 .7 3.6M13.4 6.3q1.2 2-.7 3.6" fill="none" stroke="#DA0000" strokeWidth=".8" /></>,
  RU: stripes('#FFFFFF', '#0039A6', '#D52B1E'),
  TR: <><rect width="24" height="16" fill="#E30A17" />{crescent(8.5, 8, 4, '#FFFFFF', '#E30A17')}{star(14.5, 8, 2, '#FFFFFF')}</>,
  AZ: <>{stripes('#00B5E2', '#EF3340', '#509E2F')}{crescent(11.2, 8, 2.2, '#FFFFFF', '#EF3340')}{star(14.2, 8, 1.2, '#FFFFFF')}</>,
  BY: <><rect width="24" height="16" fill="#CE1720" /><rect y="10.7" width="24" height="5.3" fill="#007C30" /><rect width="3" height="16" fill="#FFFFFF" /><path d="M1.5 0v16" stroke="#CE1720" strokeWidth="1.4" strokeDasharray="1.4 1" /></>,
  GE: <><rect width="24" height="16" fill="#FFFFFF" /><path d="M12 0v16M0 8h24" stroke="#FF0000" strokeWidth="3" />{[[5, 3.2], [19, 3.2], [5, 12.8], [19, 12.8]].map(([x, y]) => <path key={`${x}-${y}`} d={`M${x} ${y - 1.5}v3M${x - 1.5} ${y}h3`} stroke="#FF0000" strokeWidth="1" />)}</>,
  AM: stripes('#D90012', '#0033A0', '#F2A800'),
  CN: <><rect width="24" height="16" fill="#EE1C25" />{star(5, 5, 2.6, '#FFFF00')}{[[9.5, 2], [11, 4], [11, 6.6], [9.5, 8.6]].map(([x, y]) => <React.Fragment key={y}>{star(x, y, 0.9, '#FFFF00')}</React.Fragment>)}</>,
};

/** The country's flag with its name (in the CRM language) as the tooltip. */
export const CountryFlag = ({ country, language }: { country: PlateCountry; language: string }) => {
  const name = new Intl.DisplayNames([language], { type: 'region' }).of(country) || country;
  return (
    <span role="img" aria-label={name} title={name} className="inline-flex shrink-0 overflow-hidden rounded-[2px] ring-1 ring-black/15">
      <svg viewBox="0 0 24 16" width="18" height="12" aria-hidden>{FLAGS[country]}</svg>
    </span>
  );
};
