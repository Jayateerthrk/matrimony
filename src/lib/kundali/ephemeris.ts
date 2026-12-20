import * as astronomia from 'astronomia';
import { Rashi, Nakshatra, GanaType, NadiType, ProfileAstroData } from './types';
import { RASHI_ORDER, NAKSHATRA_ORDER, NAKSHATRA_META } from './tables';

function localToUtc(dob: string, birthTime: string, timezone: string): number {
  const [y, m, d] = dob.split('-').map(Number);
  const [hh, mm] = birthTime.split(':').map(Number);

  let utcMs = Date.UTC(y, m - 1, d, hh, mm, 0);

  for (let i = 0; i < 2; i++) {
    try {
      const formatter = new Intl.DateTimeFormat('en-US', {
        timeZone: timezone,
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
        second: 'numeric',
        hour12: false,
      });
      const parts = formatter.formatToParts(new Date(utcMs));
      const partMap: Record<string, string> = {};
      for (const p of parts) {
        partMap[p.type] = p.value;
      }
      const tzY = Number(partMap.year);
      const tzM = Number(partMap.month);
      const tzD = Number(partMap.day);
      const tzH = Number(partMap.hour) % 24;
      const tzMin = Number(partMap.minute);

      const targetMs = Date.UTC(y, m - 1, d, hh, mm, 0);
      const actualTzMs = Date.UTC(tzY, tzM - 1, tzD, tzH, tzMin, 0);
      const diff = actualTzMs - targetMs;
      utcMs -= diff;
    } catch {
      // Fallback if timezone is invalid or unsupported
      break;
    }
  }
  return utcMs;
}

export function computeSiderealMoonChart(params: {
  dob: string;
  birthTime: string;
  timezone: string;
  latitude: number;
  longitude: number;
}): {
  moonLongitudeDeg: number;
  rashi: Rashi;
  nakshatra: Nakshatra;
  pada: 1 | 2 | 3 | 4;
  gana: GanaType;
  nadi: NadiType;
} {
  const { dob, birthTime, timezone } = params;
  const utcMs = localToUtc(dob, birthTime, timezone);
  const utcDate = new Date(utcMs);

  const year = utcDate.getUTCFullYear();
  const month = utcDate.getUTCMonth() + 1;
  const day = utcDate.getUTCDate();
  const hour = utcDate.getUTCHours();
  const minute = utcDate.getUTCMinutes();
  const second = utcDate.getUTCSeconds();

  const jd =
    astronomia.julian.CalendarGregorianToJD(year, month, day) +
    (hour + minute / 60 + second / 3600) / 24;

  const pos = astronomia.moonposition.position(jd);
  const nut = astronomia.nutation.nutation(jd);
  const eq = new astronomia.coord.Equatorial(pos._ra, pos._dec);

  // If `nut` is a tuple [dPsi, dEps]:
  // Check what `eq.toEcliptic(...)` expects in your astronomy library (e.g., `toEcliptic(eq, obliquityDeg)`):
  const deltaObliquityDeg = Array.isArray(nut) ? (nut[1] ?? 0) : 0;
  const ecl = eq.toEcliptic(deltaObliquityDeg);
  // const ecl = eq.toEcliptic(nut.eps);

  const tropicalLonDeg = (ecl.lon * (180 / Math.PI) + 360) % 360;

  // Lahiri Ayanamsa formula specified in spec: 23.853 + 0.013968 * (year - 2000)
  const ayanamsaDeg = 23.853 + 0.013968 * (year - 2000);
  const siderealLonDeg = (tropicalLonDeg - ayanamsaDeg + 360) % 360;

  const moonLongitudeDeg = Number(siderealLonDeg.toFixed(4));

  const rashiIndex = Math.floor(siderealLonDeg / 30) % 12;
  const rashi = RASHI_ORDER[rashiIndex]!;

  const nakshatraSpan = 360 / 27; // 13.3333...
  const nakshatraIndex = Math.floor(siderealLonDeg / nakshatraSpan) % 27;
  const nakshatraItem = NAKSHATRA_META[nakshatraIndex]!;
  const nakshatra = nakshatraItem.name;

  const remDeg = siderealLonDeg % nakshatraSpan;
  const padaSpan = nakshatraSpan / 4; // 3.3333...
  const pada = (Math.min(4, Math.floor(remDeg / padaSpan) + 1)) as 1 | 2 | 3 | 4;

  return {
    moonLongitudeDeg,
    rashi,
    nakshatra,
    pada,
    gana: nakshatraItem.gana,
    nadi: nakshatraItem.nadi,
  };
}
