import { ProfileAstroData, AshtakootBreakdown, Rashi, Nakshatra } from './types';
import { RASHI_ORDER, NAKSHATRA_ORDER, RASHI_VARNA, VARNA_RANK, RASHI_LORD, getGrahaMaitriScore, NAKSHATRA_META, getYoniScore } from './tables';

// Vashya compatibility matrix between rashis (0 to 2 points)
const VASHYA_MATRIX: number[][] = [
  // Mesh, Vrish, Mith, Kark, Simh, Kany, Tula, Vris, Dhan, Makr, Kumb, Meen
  [ 2,   1,   1,   0,   2,   1,   1,   0,   1,   1,   1,   0 ], // Mesha
  [ 1,   2,   1,   1,   0,   2,   1,   1,   1,   1,   0,   1 ], // Vrishabha
  [ 1,   1,   2,   1,   1,   2,   2,   0,   1,   0,   2,   1 ], // Mithuna
  [ 0,   1,   1,   2,   0,   1,   1,   2,   0,   1,   0,   2 ], // Karka
  [ 2,   0,   1,   0,   2,   1,   0,   1,   2,   1,   1,   0 ], // Simha
  [ 1,   2,   2,   1,   1,   2,   1,   1,   0,   1,   2,   1 ], // Kanya
  [ 1,   1,   2,   1,   0,   1,   2,   1,   1,   0,   2,   1 ], // Tula
  [ 0,   1,   0,   2,   1,   1,   1,   2,   0,   2,   0,   1 ], // Vrishchika
  [ 1,   1,   1,   0,   2,   0,   1,   0,   2,   1,   1,   0 ], // Dhanu
  [ 1,   1,   0,   1,   1,   1,   0,   2,   1,   2,   1,   1 ], // Makara
  [ 1,   0,   2,   0,   1,   2,   2,   0,   1,   1,   2,   1 ], // Kumbha
  [ 0,   1,   1,   2,   0,   1,   1,   1,   0,   1,   1,   2 ], // Meena
];

function getVashyaScore(rashiA: Rashi, rashiB: Rashi): number {
  const idxA = RASHI_ORDER.indexOf(rashiA);
  const idxB = RASHI_ORDER.indexOf(rashiB);
  if (idxA < 0 || idxB < 0) return 1;
  return VASHYA_MATRIX[idxA][idxB] ?? 1;
}

function getGanaScore(ganaA: string, ganaB: string): number {
  if (ganaA === ganaB) return 6;
  if (
    (ganaA === 'DEVA' && ganaB === 'MANUSHYA') ||
    (ganaA === 'MANUSHYA' && ganaB === 'DEVA')
  ) {
    return 5;
  }
  // Rakshasa with Deva or Manushya = 0
  return 0;
}

function getBhakootScore(rashiA: Rashi, rashiB: Rashi): number {
  const idxA = RASHI_ORDER.indexOf(rashiA);
  const idxB = RASHI_ORDER.indexOf(rashiB);
  if (idxA < 0 || idxB < 0) return 7;
  const dist = (idxB - idxA + 12) % 12 + 1; // 1 to 12
  // Inauspicious Bhakoot: 2-12, 5-9, 6-8
  if (dist === 2 || dist === 12 || dist === 5 || dist === 9 || dist === 6 || dist === 8) {
    return 0;
  }
  return 7;
}

export function calculateAshtakoot(
  personA: ProfileAstroData,
  personB: ProfileAstroData
): AshtakootBreakdown {
  // Automatically assign groom and bride
  let groom = personA;
  let bride = personB;
  if (personA.gender === 'FEMALE' && personB.gender === 'MALE') {
    groom = personB;
    bride = personA;
  }

  // 1. Varna (1 point)
  const vGroom = VARNA_RANK[RASHI_VARNA[groom.rashi]] ?? 1;
  const vBride = VARNA_RANK[RASHI_VARNA[bride.rashi]] ?? 1;
  const varna = vGroom >= vBride ? 1 : 0;

  // 2. Vashya (2 points)
  const vashya = getVashyaScore(bride.rashi, groom.rashi);

  // 3. Tara (3 points)
  const bNakIdx = NAKSHATRA_ORDER.indexOf(bride.nakshatra);
  const gNakIdx = NAKSHATRA_ORDER.indexOf(groom.nakshatra);
  const count = (gNakIdx - bNakIdx + 27) % 27 + 1;
  const rem = count % 9;
  const tara = (rem === 2 || rem === 4 || rem === 6 || rem === 8 || rem === 0) ? 3 : 0;

  // 4. Yoni (4 points)
  const bMeta = NAKSHATRA_META.find((m) => m.name === bride.nakshatra);
  const gMeta = NAKSHATRA_META.find((m) => m.name === groom.nakshatra);
  const yoni = getYoniScore(bMeta ? bMeta.yoniIndex : 0, gMeta ? gMeta.yoniIndex : 0);

  // 5. Graha Maitri (5 points)
  const lordBride = RASHI_LORD[bride.rashi];
  const lordGroom = RASHI_LORD[groom.rashi];
  const grahaMaitri = getGrahaMaitriScore(lordBride, lordGroom);

  // 6. Gana (6 points)
  const gana = getGanaScore(bMeta ? bMeta.gana : 'DEVA', gMeta ? gMeta.gana : 'DEVA');

  // 7. Bhakoot (7 points)
  const bhakoot = getBhakootScore(bride.rashi, groom.rashi);

  // 8. Nadi (8 points)
  const nadiBride = bMeta ? bMeta.nadi : 'ADI';
  const nadiGroom = gMeta ? gMeta.nadi : 'MADHYA';
  const nadi = nadiBride !== nadiGroom ? 8 : 0;

  const total = Number(
    (varna + vashya + tara + yoni + grahaMaitri + gana + bhakoot + nadi).toFixed(1)
  );

  return {
    varna,
    vashya,
    tara,
    yoni,
    grahaMaitri,
    gana,
    bhakoot,
    nadi,
    total,
  };
}
