export type Rashi =
  | 'MESHA'
  | 'VRISHABHA'
  | 'MITHUNA'
  | 'KARKA'
  | 'SIMHA'
  | 'KANYA'
  | 'TULA'
  | 'VRISHCHIKA'
  | 'DHANU'
  | 'MAKARA'
  | 'KUMBHA'
  | 'MEENA';

export type Nakshatra =
  | 'ASHWINI'
  | 'BHARANI'
  | 'KRITTIKA'
  | 'ROHINI'
  | 'MRIGASIRA'
  | 'ARDRA'
  | 'PUNARVASU'
  | 'PUSHYA'
  | 'ASLESHA'
  | 'MAGHA'
  | 'PURVA_PHALGUNI'
  | 'UTTARA_PHALGUNI'
  | 'HASTA'
  | 'CHITRA'
  | 'SWATI'
  | 'VISAKHA'
  | 'ANURADHA'
  | 'JYESHTA'
  | 'MULA'
  | 'PURVA_ASHADHA'
  | 'UTTARA_ASHADHA'
  | 'SHRAVANA'
  | 'DHANISHTA'
  | 'SHATABHISHA'
  | 'PURVA_BHADRAPADA'
  | 'UTTARA_BHADRAPADA'
  | 'REVATI';

export type ManglikStatus = 'NONE' | 'LOW' | 'HIGH' | 'CANCELLED';

export type GanaType = 'DEVA' | 'MANUSHYA' | 'RAKSHASA';

export type NadiType = 'ADI' | 'MADHYA' | 'ANTYA';

export interface ProfileAstroData {
  profileId: string;
  gender: 'MALE' | 'FEMALE';
  subSect: string;
  gotra: string;
  rashi: Rashi;
  nakshatra: Nakshatra;
  pada: 1 | 2 | 3 | 4;
  manglikStatus: ManglikStatus;
  moonLongitudeDeg?: number;
}

export interface MatchRuleConfig {
  excludeSameGotra: boolean;
  allowedSubSects: string[];
  minGunaScore: number;
  rejectNadiDosha: boolean;
  allowNadiExceptions: boolean;
  rejectBhakootDosha: boolean;
  allowBhakootExceptions: boolean;
  manglikPreference: 'ANY' | 'COMPATIBLE_ONLY' | 'STRICT_NON_MANGLIK';
}

export interface AshtakootBreakdown {
  varna: number;
  vashya: number;
  tara: number;
  yoni: number;
  grahaMaitri: number;
  gana: number;
  bhakoot: number;
  nadi: number;
  total: number;
}

export interface RuleAuditItem {
  rule: string;
  passed: boolean;
  reason: string;
  exceptionApplied?: boolean;
}

export interface MatchEvaluationResult {
  passedHardRules: boolean;
  breakdown: AshtakootBreakdown;
  doshas: {
    nadiDosha: boolean;
    bhakootDosha: boolean;
    manglikMismatch: boolean;
  };
  auditLog: RuleAuditItem[];
}
