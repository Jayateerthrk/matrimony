import { Rashi, Nakshatra, GanaType, NadiType } from './types';

export const RASHI_ORDER: Rashi[] = [
  'MESHA',
  'VRISHABHA',
  'MITHUNA',
  'KARKA',
  'SIMHA',
  'KANYA',
  'TULA',
  'VRISHCHIKA',
  'DHANU',
  'MAKARA',
  'KUMBHA',
  'MEENA',
];

export const NAKSHATRA_ORDER: Nakshatra[] = [
  'ASHWINI',
  'BHARANI',
  'KRITTIKA',
  'ROHINI',
  'MRIGASIRA',
  'ARDRA',
  'PUNARVASU',
  'PUSHYA',
  'ASLESHA',
  'MAGHA',
  'PURVA_PHALGUNI',
  'UTTARA_PHALGUNI',
  'HASTA',
  'CHITRA',
  'SWATI',
  'VISAKHA',
  'ANURADHA',
  'JYESHTA',
  'MULA',
  'PURVA_ASHADHA',
  'UTTARA_ASHADHA',
  'SHRAVANA',
  'DHANISHTA',
  'SHATABHISHA',
  'PURVA_BHADRAPADA',
  'UTTARA_BHADRAPADA',
  'REVATI',
];

export type VarnaType = 'BRAHMIN' | 'KSHATRIYA' | 'VAISHYA' | 'SHUDRA';

export const RASHI_VARNA: Record<Rashi, VarnaType> = {
  MESHA: 'KSHATRIYA',
  VRISHABHA: 'VAISHYA',
  MITHUNA: 'SHUDRA',
  KARKA: 'BRAHMIN',
  SIMHA: 'KSHATRIYA',
 // KANYA: 'VAISHYA', // wait, key should be uppercase 'KANYA'
  KANYA: 'VAISHYA',
  TULA: 'SHUDRA',
  VRISHCHIKA: 'BRAHMIN',
  DHANU: 'KSHATRIYA',
  MAKARA: 'VAISHYA',
  KUMBHA: 'SHUDRA',
  MEENA: 'BRAHMIN',
};

export const VARNA_RANK: Record<VarnaType, number> = {
  BRAHMIN: 4,
  KSHATRIYA: 3,
  VAISHYA: 2,
  SHUDRA: 1,
};

export const RASHI_LORD: Record<Rashi, string> = {
  MESHA: 'MARS',
  VRISHABHA: 'VENUS',
  MITHUNA: 'MERCURY',
  KARKA: 'MOON',
  SIMHA: 'SUN',
  KANYA: 'MERCURY',
  TULA: 'VENUS',
  VRISHCHIKA: 'MARS',
  DHANU: 'JUPITER',
  MAKARA: 'SATURN',
  KUMBHA: 'SATURN',
  MEENA: 'JUPITER',
};

// Graha Maitri score table between lords (Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn)
const LORD_FRIENDSHIP: Record<string, Record<string, number>> = {
  SUN: { SUN: 5, MOON: 5, MARS: 5, MERCURY: 3, JUPITER: 5, VENUS: 0.5, SATURN: 0 },
  MOON: { SUN: 5, MOON: 5, MARS: 4, MERCURY: 4, JUPITER: 4.5, VENUS: 3, SATURN: 0.5 },
  MARS: { SUN: 5, MOON: 4, MARS: 5, MERCURY: 0.5, JUPITER: 5, VENUS: 3, SATURN: 0.5 },
  MERCURY: { SUN: 4, MOON: 4, MARS: 3, MERCURY: 5, JUPITER: 3, VENUS: 4, SATURN: 3 },
  JUPITER: { SUN: 5, MOON: 4.5, MARS: 5, MERCURY: 3, JUPITER: 5, VENUS: 0.5, SATURN: 3 },
  VENUS: { SUN: 0.5, MOON: 3, MARS: 3, MERCURY: 4, JUPITER: 0.5, VENUS: 5, SATURN: 5 },
  SATURN: { SUN: 0, MOON: 0.5, MARS: 0.5, MERCURY: 3, JUPITER: 3, VENUS: 5, SATURN: 5 },
};

export function getGrahaMaitriScore(lordA: string, lordB: string): number {
  if (lordA === lordB) return 5;
  const row = LORD_FRIENDSHIP[lordA];
  if (!row) return 3;
  const scoreAtoB = row[lordB] ?? 3;
  const rowB = LORD_FRIENDSHIP[lordB];
  const scoreBtoA = rowB ? (rowB[lordA] ?? 3) : 3;
  return Number(((scoreAtoB + scoreBtoA) / 2).toFixed(1));
}

export interface NakshatraMetaItem {
  name: Nakshatra;
  gana: GanaType;
  nadi: NadiType;
  yoniIndex: number;
}

export const NAKSHATRA_META: NakshatraMetaItem[] = [
  { name: 'ASHWINI', gana: 'DEVA', nadi: 'ADI', yoniIndex: 0 }, // Ashwa (Horse)
  { name: 'BHARANI', gana: 'MANUSHYA', nadi: 'MADHYA', yoniIndex: 1 }, // Gaja (Elephant)
  { name: 'KRITTIKA', gana: 'RAKSHASA', nadi: 'ANTYA', yoniIndex: 2 }, // Mesha (Sheep)
  { name: 'ROHINI', gana: 'MANUSHYA', nadi: 'ANTYA', yoniIndex: 3 }, // Sarpa (Serpent)
  { name: 'MRIGASIRA', gana: 'DEVA', nadi: 'MADHYA', yoniIndex: 3 }, // Sarpa (Serpent)
  { name: 'ARDRA', gana: 'MANUSHYA', nadi: 'ADI', yoniIndex: 4 }, // Shwana (Dog)
  { name: 'PUNARVASU', gana: 'DEVA', nadi: 'ADI', yoniIndex: 5 }, // Marala / Cat
  { name: 'PUSHYA', gana: 'DEVA', nadi: 'MADHYA', yoniIndex: 2 }, // Mesha (Sheep)
  { name: 'ASLESHA', gana: 'RAKSHASA', nadi: 'ANTYA', yoniIndex: 5 }, // Marala / Cat
  { name: 'MAGHA', gana: 'RAKSHASA', nadi: 'ANTYA', yoniIndex: 6 }, // Mushika (Rat)
  { name: 'PURVA_PHALGUNI', gana: 'MANUSHYA', nadi: 'MADHYA', yoniIndex: 6 }, // Mushika (Rat)
  { name: 'UTTARA_PHALGUNI', gana: 'MANUSHYA', nadi: 'ADI', yoniIndex: 7 }, // Gau (Cow)
  { name: 'HASTA', gana: 'DEVA', nadi: 'ADI', yoniIndex: 8 }, // Mahisha (Buffalo)
  { name: 'CHITRA', gana: 'RAKSHASA', nadi: 'MADHYA', yoniIndex: 9 }, // Byaghra (Tiger)
  { name: 'SWATI', gana: 'DEVA', nadi: 'MADHYA', yoniIndex: 8 }, // Mahisha (Buffalo)
  { name: 'VISAKHA', gana: 'RAKSHASA', nadi: 'ADI', yoniIndex: 9 }, // Byaghra (Tiger)
  { name: 'ANURADHA', gana: 'DEVA', nadi: 'ADI', yoniIndex: 10 }, // Mriga (Deer)
  { name: 'JYESHTA', gana: 'RAKSHASA', nadi: 'MADHYA', yoniIndex: 10 }, // Mriga (Deer)
  { name: 'MULA', gana: 'RAKSHASA', nadi: 'ANTYA', yoniIndex: 4 }, // Shwana (Dog)
  { name: 'PURVA_ASHADHA', gana: 'MANUSHYA', nadi: 'ANTYA', yoniIndex: 11 }, // Vanara (Monkey)
  { name: 'UTTARA_ASHADHA', gana: 'MANUSHYA', nadi: 'MADHYA', yoniIndex: 12 }, // Nakula (Mongoose)
  { name: 'SHRAVANA', gana: 'DEVA', nadi: 'ADI', yoniIndex: 11 }, // Vanara (Monkey)
  { name: 'DHANISHTA', gana: 'RAKSHASA', nadi: 'ADI', yoniIndex: 13 }, // Simha (Lion)
  { name: 'SHATABHISHA', gana: 'RAKSHASA', nadi: 'MADHYA', yoniIndex: 0 }, // Ashwa (Horse)
  { name: 'PURVA_BHADRAPADA', gana: 'MANUSHYA', nadi: 'MADHYA', yoniIndex: 13 }, // Simha (Lion)
  { name: 'UTTARA_BHADRAPADA', gana: 'MANUSHYA', nadi: 'ANTYA', yoniIndex: 7 }, // Gau (Cow)
  { name: 'REVATI', gana: 'DEVA', nadi: 'ANTYA', yoniIndex: 1 }, // Gaja (Elephant)
];

// 14 Yonis (0 to 13) compatibility matrix (0 to 4 points)
// 0:Ashwa, 1:Gaja, 2:Mesha, 3:Sarpa, 4:Shwana, 5:Marala(Cat), 6:Mushika(Rat), 7:Gau, 8:Mahisha, 9:Byaghra, 10:Mriga, 11:Vanara, 12:Nakula, 13:Simha
export const YONI_MATRIX: number[][] = [
  // 0    1    2    3    4    5    6    7    8    9   10   11   12   13
  [ 4,   2,   2,   2,   2,   1,   0,   1,   1,   2,   2,   3,   2,   0 ], // 0: Ashwa
  [ 2,   4,   3,   2,   2,   2,   2,   3,   3,   1,   2,   3,   2,   1 ], // 1: Gaja
  [ 2,   3,   4,   1,   2,   1,   1,   3,   3,   0,   2,   2,   2,   1 ], // 2: Mesha
  [ 2,   2,   1,   4,   1,   1,   0,   1,   1,   2,   2,   2,   0,   1 ], // 3: Sarpa
  [ 2,   2,   2,   1,   4,   0,   1,   2,   2,   2,   1,   1,   1,   1 ], // 4: Shwana
  [ 1,   2,   1,   1,   0,   4,   0,   2,   2,   2,   2,   2,   3,   2 ], // 5: Cat
  [ 0,   2,   1,   0,   1,   0,   4,   1,   1,   2,   2,   2,   2,   2 ], // 6: Rat
  [ 1,   3,   3,   1,   2,   2,   1,   4,   3,   0,   2,   2,   2,   1 ], // 7: Gau
  [ 1,   3,   3,   1,   2,   2,   1,   3,   4,   0,   2,   2,   2,   1 ], // 8: Mahisha
  [ 2,   1,   0,   2,   2,   2,   2,   0,   0,   4,   1,   1,   1,   2 ], // 9: Byaghra
  [ 2,   2,   2,   2,   1,   2,   2,   2,   2,   1,   4,   2,   2,   1 ], // 10: Mriga
  [ 3,   3,   2,   2,   1,   2,   2,   2,   2,   1,   2,   4,   2,   2 ], // 11: Vanara
  [ 2,   2,   2,   0,   1,   3,   2,   2,   2,   1,   2,   2,   4,   1 ], // 12: Nakula
  [ 0,   1,   1,   1,   1,   2,   2,   1,   1,   2,   1,   2,   1,   4 ], // 13: Simha
];

export function getYoniScore(yoniA: number, yoniB: number): number {
  if (yoniA < 0 || yoniA > 13 || yoniB < 0 || yoniB > 13) return 2;
  return YONI_MATRIX[yoniA][yoniB] ?? 2;
}
