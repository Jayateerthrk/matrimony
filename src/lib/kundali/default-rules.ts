import type { MatchRuleConfig } from './types';

export const DEFAULT_MATCH_RULES: MatchRuleConfig = {
  excludeSameGotra: true,
  allowedSubSects: [],
  minGunaScore: 18,
  rejectNadiDosha: true,
  allowNadiExceptions: true,
  rejectBhakootDosha: true,
  allowBhakootExceptions: true,
  manglikPreference: 'COMPATIBLE_ONLY',
};
