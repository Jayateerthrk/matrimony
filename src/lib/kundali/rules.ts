import { calculateAshtakoot } from './ashtakoota';
import {
  MatchEvaluationResult,
  MatchRuleConfig,
  ProfileAstroData,
  RuleAuditItem,
} from './types';

function normalizeToken(value: string): string {
  return value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function isActiveManglik(status: ProfileAstroData['manglikStatus']): boolean {
  return status === 'LOW' || status === 'HIGH';
}

export function evaluateMatch(
  seeker: ProfileAstroData,
  candidate: ProfileAstroData,
  rules: MatchRuleConfig
): MatchEvaluationResult {
  const auditLog: RuleAuditItem[] = [];
  const breakdown = calculateAshtakoot(seeker, candidate);

  // 1. Sagotra (same Gotra) exclusion
  if (rules.excludeSameGotra) {
    const sameGotra = normalizeToken(seeker.gotra) === normalizeToken(candidate.gotra);
    auditLog.push({
      rule: 'SAGOTRA_EXCLUSION',
      passed: !sameGotra,
      reason: sameGotra
        ? `Both profiles belong to ${seeker.gotra.trim()} Gotra (Sagotra match not allowed).`
        : `Gotras differ (${seeker.gotra.trim()} vs${candidate.gotra.trim()}).`,
    });
  }

  // 2. Sub-sect preference filter
  if (rules.allowedSubSects && rules.allowedSubSects.length > 0) {
    const allowedSet = new Set(rules.allowedSubSects.map(normalizeToken));
    const candidateSectNormalized = normalizeToken(candidate.subSect);
    const sectAllowed = allowedSet.has(candidateSectNormalized);

    auditLog.push({
      rule: 'SUB_SECT_PREFERENCE',
      passed: sectAllowed,
      reason: sectAllowed
        ? `Candidate sub-sect (${candidate.subSect}) matches allowed preferences.`
        : `Candidate sub-sect (${candidate.subSect}) is outside allowed preferences.`,
    });
  }

  // 3. Minimum Ashtakoota Guna score threshold
  const gunaPassed = breakdown.total >= rules.minGunaScore;
  auditLog.push({
    rule: 'MIN_GUNA_SCORE',
    passed: gunaPassed,
    reason: `Ashtakoota score is ${breakdown.total}/36 (minimum required:${rules.minGunaScore}).`,
  });

  // 4. Nadi Dosha & classical cancellation exceptions
  const rawNadiDosha = breakdown.nadi === 0;
  let effectiveNadiDosha = rawNadiDosha;
  let nadiExceptionApplied = false;
  let nadiExceptionNote = '';

  if (rawNadiDosha && rules.allowNadiExceptions) {
    if (seeker.rashi === candidate.rashi && seeker.nakshatra !== candidate.nakshatra) {
      effectiveNadiDosha = false;
      nadiExceptionApplied = true;
      nadiExceptionNote = ' [Exception: Same Rashi with different Nakshatra]';
    } else if (seeker.nakshatra === candidate.nakshatra && seeker.rashi !== candidate.rashi) {
      effectiveNadiDosha = false;
      nadiExceptionApplied = true;
      nadiExceptionNote = ' [Exception: Same Nakshatra in different Rashi]';
    }
  }

  if (rules.rejectNadiDosha) {
    auditLog.push({
      rule: 'NADI_DOSHA',
      passed: !effectiveNadiDosha,
      reason: effectiveNadiDosha
        ? 'Nadi Dosha present (identical Nadi with no qualifying exception).'
        : rawNadiDosha
          ? `Nadi Dosha cancelled by classical Vedic exception.${nadiExceptionNote}`
          : 'Distinct Nadis (full 8/8 Nadi points).',
      ...(nadiExceptionApplied ? { exceptionApplied: true } : {}),
    });
  }

  // 5. Bhakoot Dosha & Graha Maitri cancellation exception
  const rawBhakootDosha = breakdown.bhakoot === 0;
  let effectiveBhakootDosha = rawBhakootDosha;
  let bhakootExceptionApplied = false;
  let bhakootExceptionNote = '';

  if (rawBhakootDosha && rules.allowBhakootExceptions && breakdown.grahaMaitri >= 4) {
    effectiveBhakootDosha = false;
    bhakootExceptionApplied = true;
    bhakootExceptionNote = ' [Exception: Friendly Rashi lords with Graha Maitri >= 4]';
  }

  if (rules.rejectBhakootDosha) {
    auditLog.push({
      rule: 'BHAKOOT_DOSHA',
      passed: !effectiveBhakootDosha,
      reason: effectiveBhakootDosha
        ? 'Bhakoot Dosha present without qualifying Graha Maitri cancellation.'
        : rawBhakootDosha
          ? `Bhakoot Dosha cancelled by Rashi lord friendship.${bhakootExceptionNote}`
          : 'Favorable Bhakoot alignment (7/7 points).',
      ...(bhakootExceptionApplied ? { exceptionApplied: true } : {}),
    });
  }

  // 6. Manglik compatibility rule
  const seekerManglik = isActiveManglik(seeker.manglikStatus);
  const candidateManglik = isActiveManglik(candidate.manglikStatus);

  let manglikMismatch = false;
  if (rules.manglikPreference === 'STRICT_NON_MANGLIK') {
    manglikMismatch = candidateManglik;
  } else if (rules.manglikPreference === 'COMPATIBLE_ONLY') {
    manglikMismatch = seekerManglik !== candidateManglik;
  }

  if (rules.manglikPreference !== 'ANY') {
    auditLog.push({
      rule: 'MANGLIK_COMPATIBILITY',
      passed: !manglikMismatch,
      reason: manglikMismatch
        ? `Manglik preference mismatch (${rules.manglikPreference}: seeker=${seeker.manglikStatus}, candidate=${candidate.manglikStatus}).`
        : `Manglik status compatible (${rules.manglikPreference}: seeker=${seeker.manglikStatus}, candidate=${candidate.manglikStatus}).`,
    });
  }

  const passedHardRules = auditLog.every((entry) => entry.passed);

  return {
    passedHardRules,
    breakdown,
    doshas: {
      nadiDosha: effectiveNadiDosha,
      bhakootDosha: effectiveBhakootDosha,
      manglikMismatch,
    },
    auditLog,
  };
}