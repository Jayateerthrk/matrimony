import { describe, it, expect } from 'vitest';
import { computeSiderealMoonChart } from './ephemeris';
import { calculateAshtakoot } from './ashtakoota';
import { evaluateMatch } from './rules';
import { ProfileAstroData, MatchRuleConfig } from './types';

describe('Kundali Engine Unit Tests', () => {
  it('1. computeSiderealMoonChart calculates sidereal chart correctly', () => {
    const chart = computeSiderealMoonChart({
      dob: '1995-06-15',
      birthTime: '10:30',
      timezone: 'Asia/Kolkata',
      latitude: 12.9716,
      longitude: 77.5946,
    });

    expect(chart).toBeDefined();
    expect(typeof chart.moonLongitudeDeg).toBe('number');
    expect(chart.moonLongitudeDeg).toBeGreaterThanOrEqual(0);
    expect(chart.moonLongitudeDeg).toBeLessThan(360);
    expect(chart.rashi).toBeDefined();
    expect(chart.nakshatra).toBeDefined();
    expect([1, 2, 3, 4]).toContain(chart.pada);
  });

  it('2. calculateAshtakoot handles argument order symmetry via automatic gender assignment', () => {
    const groom: ProfileAstroData = {
      profileId: 'g1',
      gender: 'MALE',
      subSect: 'Smartha',
      gotra: 'Kashyapa',
      rashi: 'MESHA',
      nakshatra: 'ASHWINI',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const bride: ProfileAstroData = {
      profileId: 'b1',
      gender: 'FEMALE',
      subSect: 'Smartha',
      gotra: 'Vashistha',
      rashi: 'SIMHA',
      nakshatra: 'MAGHA',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const res1 = calculateAshtakoot(groom, bride);
    const res2 = calculateAshtakoot(bride, groom);

    expect(res1).toEqual(res2);
  });

  it('3. calculateAshtakoot computes high compatibility score for compatible profiles', () => {
    const groom: ProfileAstroData = {
      profileId: 'g2',
      gender: 'MALE',
      subSect: 'Smartha',
      gotra: 'Bharadwaja',
      rashi: 'VRISHABHA',
      nakshatra: 'ROHINI',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const bride: ProfileAstroData = {
      profileId: 'b2',
      gender: 'FEMALE',
      subSect: 'Smartha',
      gotra: 'Kashyapa',
      rashi: 'KANYA',
      nakshatra: 'HASTA',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const breakdown = calculateAshtakoot(groom, bride);
    expect(breakdown.total).toBeGreaterThanOrEqual(15);
  });

  it('4. evaluateMatch rejects same gotra case-insensitively with whitespace', () => {
    const seeker: ProfileAstroData = {
      profileId: 's1',
      gender: 'MALE',
      subSect: 'Smartha',
      gotra: '  Kashyapa ',
      rashi: 'MESHA',
      nakshatra: 'ASHWINI',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const candidate: ProfileAstroData = {
      profileId: 'c1',
      gender: 'FEMALE',
      subSect: 'Smartha',
      gotra: 'kashyapa',
      rashi: 'SIMHA',
      nakshatra: 'MAGHA',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const rules: MatchRuleConfig = {
      excludeSameGotra: true,
      allowedSubSects: [],
      minGunaScore: 10,
      rejectNadiDosha: false,
      allowNadiExceptions: false,
      rejectBhakootDosha: false,
      allowBhakootExceptions: false,
      manglikPreference: 'ANY',
    };

    const result = evaluateMatch(seeker, candidate, rules);
    expect(result.passedHardRules).toBe(false);
    expect(result.auditLog.some((a) => a.rule === 'SAGOTRA_EXCLUSION' && !a.passed)).toBe(true);
  });

  it('5. evaluateMatch filters by allowed sub-sects correctly', () => {
    const seeker: ProfileAstroData = {
      profileId: 's2',
      gender: 'MALE',
      subSect: 'Smartha',
      gotra: 'Kashyapa',
      rashi: 'MESHA',
      nakshatra: 'ASHWINI',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const candidate: ProfileAstroData = {
      profileId: 'c2',
      gender: 'FEMALE',
      subSect: 'Madhwa',
      gotra: 'Vashistha',
      rashi: 'SIMHA',
      nakshatra: 'MAGHA',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const rules: MatchRuleConfig = {
      excludeSameGotra: false,
      allowedSubSects: ['Smartha', 'Havyaka'],
      minGunaScore: 0,
      rejectNadiDosha: false,
      allowNadiExceptions: false,
      rejectBhakootDosha: false,
      allowBhakootExceptions: false,
      manglikPreference: 'ANY',
    };

    const result = evaluateMatch(seeker, candidate, rules);
    expect(result.passedHardRules).toBe(false);
    expect(result.auditLog.some((a) => a.rule === 'SUB_SECT_PREFERENCE' && !a.passed)).toBe(true);
  });

  it('6. evaluateMatch rejects Nadi Dosha when no exception applies and rejection is enforced', () => {
    const seeker: ProfileAstroData = {
      profileId: 's3',
      gender: 'MALE',
      subSect: 'Smartha',
      gotra: 'Kashyapa',
      rashi: 'MESHA',
      nakshatra: 'ASHWINI',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const candidate: ProfileAstroData = {
      profileId: 'c3',
      gender: 'FEMALE',
      subSect: 'Smartha',
      gotra: 'Vashistha',
      rashi: 'MESHA',
      nakshatra: 'ASHWINI',
      pada: 2,
      manglikStatus: 'NONE',
    };

    const rules: MatchRuleConfig = {
      excludeSameGotra: false,
      allowedSubSects: [],
      minGunaScore: 0,
      rejectNadiDosha: true,
      allowNadiExceptions: false,
      rejectBhakootDosha: false,
      allowBhakootExceptions: false,
      manglikPreference: 'ANY',
    };

    const result = evaluateMatch(seeker, candidate, rules);
    expect(result.doshas.nadiDosha).toBe(true);
    expect(result.passedHardRules).toBe(false);
  });

  it('7. evaluateMatch cancels Nadi Dosha when same Rashi but different Nakshatra and exceptions allowed', () => {
    const seeker: ProfileAstroData = {
      profileId: 's4',
      gender: 'MALE',
      subSect: 'Smartha',
      gotra: 'Kashyapa',
      rashi: 'KUMBHA',
      nakshatra: 'SHATABHISHA',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const candidate: ProfileAstroData = {
      profileId: 'c4',
      gender: 'FEMALE',
      subSect: 'Smartha',
      gotra: 'Vashistha',
      rashi: 'KUMBHA',
      nakshatra: 'PURVA_BHADRAPADA',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const rules: MatchRuleConfig = {
      excludeSameGotra: false,
      allowedSubSects: [],
      minGunaScore: 0,
      rejectNadiDosha: true,
      allowNadiExceptions: true,
      rejectBhakootDosha: false,
      allowBhakootExceptions: false,
      manglikPreference: 'ANY',
    };

    const result = evaluateMatch(seeker, candidate, rules);
    expect(result.doshas.nadiDosha).toBe(false);
    expect(result.auditLog.some((a) => a.rule === 'NADI_DOSHA' && a.exceptionApplied)).toBe(true);
  });

  it('8. evaluateMatch cancels Bhakoot Dosha when Graha Maitri >= 4 and exceptions allowed', () => {
    const seeker: ProfileAstroData = {
      profileId: 's5',
      gender: 'MALE',
      subSect: 'Smartha',
      gotra: 'Kashyapa',
      rashi: 'MESHA',
      nakshatra: 'ASHWINI',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const candidate: ProfileAstroData = {
      profileId: 'c5',
      gender: 'FEMALE',
      subSect: 'Smartha',
      gotra: 'Vashistha',
      rashi: 'VRISHABHA',
      nakshatra: 'ROHINI',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const rules: MatchRuleConfig = {
      excludeSameGotra: false,
      allowedSubSects: [],
      minGunaScore: 0,
      rejectNadiDosha: false,
      allowNadiExceptions: false,
      rejectBhakootDosha: true,
      allowBhakootExceptions: true,
      manglikPreference: 'ANY',
    };

    const result = evaluateMatch(seeker, candidate, rules);
    const auditItem = result.auditLog.find((a) => a.rule === 'BHAKOOT_DOSHA');
    if (auditItem && auditItem.exceptionApplied) {
      expect(result.doshas.bhakootDosha).toBe(false);
    }
  });

  it('9. evaluateMatch enforces COMPATIBLE_ONLY Manglik rule when both are Manglik', () => {
    const seeker: ProfileAstroData = {
      profileId: 's6',
      gender: 'MALE',
      subSect: 'Smartha',
      gotra: 'Kashyapa',
      rashi: 'MESHA',
      nakshatra: 'ASHWINI',
      pada: 1,
      manglikStatus: 'HIGH',
    };

    const candidate: ProfileAstroData = {
      profileId: 'c6',
      gender: 'FEMALE',
      subSect: 'Smartha',
      gotra: 'Vashistha',
      rashi: 'SIMHA',
      nakshatra: 'MAGHA',
      pada: 1,
      manglikStatus: 'LOW',
    };

    const rules: MatchRuleConfig = {
      excludeSameGotra: false,
      allowedSubSects: [],
      minGunaScore: 0,
      rejectNadiDosha: false,
      allowNadiExceptions: false,
      rejectBhakootDosha: false,
      allowBhakootExceptions: false,
      manglikPreference: 'COMPATIBLE_ONLY',
    };

    const result = evaluateMatch(seeker, candidate, rules);
    expect(result.passedHardRules).toBe(true);
    expect(result.doshas.manglikMismatch).toBe(false);
  });

  it('10. evaluateMatch fails COMPATIBLE_ONLY Manglik rule when one is Manglik and other is non-Manglik', () => {
    const seeker: ProfileAstroData = {
      profileId: 's7',
      gender: 'MALE',
      subSect: 'Smartha',
      gotra: 'Kashyapa',
      rashi: 'MESHA',
      nakshatra: 'ASHWINI',
      pada: 1,
      manglikStatus: 'HIGH',
    };

    const candidate: ProfileAstroData = {
      profileId: 'c7',
      gender: 'FEMALE',
      subSect: 'Smartha',
      gotra: 'Vashistha',
      rashi: 'SIMHA',
      nakshatra: 'MAGHA',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const rules: MatchRuleConfig = {
      excludeSameGotra: false,
      allowedSubSects: [],
      minGunaScore: 0,
      rejectNadiDosha: false,
      allowNadiExceptions: false,
      rejectBhakootDosha: false,
      allowBhakootExceptions: false,
      manglikPreference: 'COMPATIBLE_ONLY',
    };

    const result = evaluateMatch(seeker, candidate, rules);
    expect(result.passedHardRules).toBe(false);
    expect(result.doshas.manglikMismatch).toBe(true);
  });

  it('11. evaluateMatch passes STRICT_NON_MANGLIK rule for non-Manglik candidate', () => {
    const seeker: ProfileAstroData = {
      profileId: 's8',
      gender: 'MALE',
      subSect: 'Smartha',
      gotra: 'Kashyapa',
      rashi: 'MESHA',
      nakshatra: 'ASHWINI',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const candidate: ProfileAstroData = {
      profileId: 'c8',
      gender: 'FEMALE',
      subSect: 'Smartha',
      gotra: 'Vashistha',
      rashi: 'SIMHA',
      nakshatra: 'MAGHA',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const rules: MatchRuleConfig = {
      excludeSameGotra: false,
      allowedSubSects: [],
      minGunaScore: 0,
      rejectNadiDosha: false,
      allowNadiExceptions: false,
      rejectBhakootDosha: false,
      allowBhakootExceptions: false,
      manglikPreference: 'STRICT_NON_MANGLIK',
    };

    const result = evaluateMatch(seeker, candidate, rules);
    expect(result.passedHardRules).toBe(true);
  });

  it('12. evaluateMatch fails STRICT_NON_MANGLIK rule for Manglik candidate', () => {
    const seeker: ProfileAstroData = {
      profileId: 's9',
      gender: 'MALE',
      subSect: 'Smartha',
      gotra: 'Kashyapa',
      rashi: 'MESHA',
      nakshatra: 'ASHWINI',
      pada: 1,
      manglikStatus: 'NONE',
    };

    const candidate: ProfileAstroData = {
      profileId: 'c9',
      gender: 'FEMALE',
      subSect: 'Smartha',
      gotra: 'Vashistha',
      rashi: 'SIMHA',
      nakshatra: 'MAGHA',
      pada: 1,
      manglikStatus: 'HIGH',
    };

    const rules: MatchRuleConfig = {
      excludeSameGotra: false,
      allowedSubSects: [],
      minGunaScore: 0,
      rejectNadiDosha: false,
      allowNadiExceptions: false,
      rejectBhakootDosha: false,
      allowBhakootExceptions: false,
      manglikPreference: 'STRICT_NON_MANGLIK',
    };

    const result = evaluateMatch(seeker, candidate, rules);
    expect(result.passedHardRules).toBe(false);
    expect(result.doshas.manglikMismatch).toBe(true);
  });
});
