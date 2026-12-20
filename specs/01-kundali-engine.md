# Spec 01: Deterministic Kundali & Brahmin Rule Engine

## Objective
Implement a 100% deterministic, zero-external-API Vedic Kundali calculation and Brahmin matrimony rule evaluation engine under `src/lib/kundali/` with full Vitest unit test coverage.

## Files to Create

### 1. `src/data/indian-cities.json`
- Provide a curated JSON array of at least 40 major Indian and global cities (including Bengaluru, Dharwad, Hubballi, Mysuru, Mangaluru, Udupi, Belagavi, Chennai, Hyderabad, Mumbai, Pune, Delhi, Kolkata, Ahmedabad, Jaipur, Varanasi, Tirupati, Coimbatore, Kochi, New York, San Jose, London, Singapore, Dubai).
- Each entry must have:
  - `id`: string (e.g., `"bengaluru-ka-in"`)
  - `name`: string (e.g., `"Bengaluru"`)
  - `state`: string (e.g., `"Karnataka"`)
  - `country`: string (e.g., `"India"`)
  - `latitude`: number
  - `longitude`: number
  - `timezone`: string (IANA timezone, e.g., `"Asia/Kolkata"`)

### 2. `src/lib/kundali/types.ts`
- Define strict TypeScript types:
  - `Rashi`: `'MESHA' | 'VRISHABHA' | 'MITHUNA' | 'KARKA' | 'SIMHA' | 'KANYA' | 'TULA' | 'VRISHCHIKA' | 'DHANU' | 'MAKARA' | 'KUMBHA' | 'MEENA'`
  - `Nakshatra`: all 27 Nakshatras from `'ASHWINI'` to `'REVATI'`
  - `ManglikStatus`: `'NONE' | 'LOW' | 'HIGH' | 'CANCELLED'`
  - `GanaType`: `'DEVA' | 'MANUSHYA' | 'RAKSHASA'`
  - `NadiType`: `'ADI' | 'MADHYA' | 'ANTYA'`
  - `ProfileAstroData`: `profileId`, `gender` (`'MALE' | 'FEMALE'`), `subSect`, `gotra`, `rashi`, `nakshatra`, `pada` (`1 | 2 | 3 | 4`), `manglikStatus`, `moonLongitudeDeg` (optional)
  - `MatchRuleConfig`: `excludeSameGotra`, `allowedSubSects` (`string[]`), `minGunaScore` (`number`), `rejectNadiDosha`, `allowNadiExceptions`, `rejectBhakootDosha`, `allowBhakootExceptions`, `manglikPreference` (`'ANY' | 'COMPATIBLE_ONLY' | 'STRICT_NON_MANGLIK'`)
  - `AshtakootBreakdown`: `varna`, `vashya`, `tara`, `yoni`, `grahaMaitri`, `gana`, `bhakoot`, `nadi`, `total`
  - `RuleAuditItem`: `rule`, `passed`, `reason`, `exceptionApplied?`
  - `MatchEvaluationResult`: `passedHardRules`, `breakdown`, `doshas` (`{ nadiDosha, bhakootDosha, manglikMismatch }`), `auditLog`

### 3. `src/lib/kundali/ephemeris.ts`
- Implement `computeSiderealMoonChart(params: { dob: string; birthTime: string; timezone: string; latitude: number; longitude: number })`:
  - Convert local `dob` (`YYYY-MM-DD`) and `birthTime` (`HH:mm`) in the given `timezone` to Julian Day (UTC).
  - Compute tropical geocentric Moon longitude (using `astronomia` or high-precision Meeus lunar longitude algorithm) and subtract Lahiri Ayanamsa (`23.853° + 0.013968° * (year - 2000)`), normalized to `[0, 360)`.
  - Derive:
    - `moonLongitudeDeg`: rounded to 4 decimal places
    - `rashi`: `Math.floor(moonLongitudeDeg / 30)` mapped to `MESHA..MEENA`
    - `nakshatra`: `Math.floor(moonLongitudeDeg / (360 / 27))` mapped to `ASHWINI..REVATI`
    - `pada`: `(Math.floor((moonLongitudeDeg % (360 / 27)) / (360 / 108)) + 1) as 1 | 2 | 3 | 4`
    - `gana` and `nadi` from `nakshatra` lookup tables.

### 4. `src/lib/kundali/tables.ts`
- Export canonical Vedic lookup tables:
  - `RASHI_ORDER`, `NAKSHATRA_ORDER`
  - `RASHI_VARNA` & `VARNA_RANK` (Brahmin=4, Kshatriya=3, Vaishya=2, Shudra=1)
  - `RASHI_VASHYA` (supporting degree split for Dhanu `0–15°` Manava / `15–30°` Chatushpada and Makara `0–15°` Chatushpada / `15–30°` Jalachara when `moonLongitudeDeg` is provided)
  - `RASHI_LORD` & 7x7 `PLANET_RELATIONS` matrix (`F`, `N`, `E`) for Graha Maitri (`0` to `5`)
  - `NAKSHATRA_META` (`gana`, `nadi`, `yoniIndex`)
  - Full 14x14 `YONI_MATRIX` (`0` to `4`)

### 5. `src/lib/kundali/ashtakoota.ts`
- Export `calculateAshtakoot(personA: ProfileAstroData, personB: ProfileAstroData): AshtakootBreakdown`
- Automatically assign `groom` (`gender === 'MALE'`) and `bride` (`gender === 'FEMALE'`) regardless of argument order.
- Compute exact points: `varna` (1), `vashya` (2), `tara` (3), `yoni` (4), `grahaMaitri` (5), `gana` (6), `bhakoot` (7), `nadi` (8), and `total` (36).

### 6. `src/lib/kundali/rules.ts`
- Export `evaluateMatch(seeker: ProfileAstroData, candidate: ProfileAstroData, rules: MatchRuleConfig): MatchEvaluationResult`
- Evaluate and log in `auditLog`:
  1. `SAGOTRA_EXCLUSION`: Normalize case/whitespace; reject if `excludeSameGotra` is true and Gotras match.
  2. `SUB_SECT_PREFERENCE`: If `allowedSubSects` is non-empty, require candidate `subSect` to match (case-insensitive).
  3. `MIN_GUNA_SCORE`: Require `breakdown.total >= rules.minGunaScore`.
  4. `NADI_DOSHA`: Detect when `breakdown.nadi === 0`. If `allowNadiExceptions` is true, cancel Dosha if `(same Rashi AND different Nakshatra)` OR `(same Nakshatra AND different Rashi)`. Record `exceptionApplied`.
  5. `BHAKOOT_DOSHA`: Detect when `breakdown.bhakoot === 0`. If `allowBhakootExceptions` is true, cancel Dosha if `breakdown.grahaMaitri >= 4`. Record `exceptionApplied`.
  6. `MANGLIK_COMPATIBILITY`: Enforce `ANY`, `COMPATIBLE_ONLY` (both active Manglik `LOW`/`HIGH` or neither active), or `STRICT_NON_MANGLIK` (candidate cannot be `LOW`/`HIGH`).

### 7. `src/lib/kundali/kundali.test.ts`
- Write at least 12 comprehensive Vitest unit tests covering:
  - `computeSiderealMoonChart` converting known birth dates/times/cities into accurate sidereal Rashi, Nakshatra, and Pada.
  - Symmetry of `calculateAshtakoot(groom, bride)` vs `calculateAshtakoot(bride, groom)`.
  - High-compatibility Ashtakoota calculation (25+ Gunas).
  - Sagotra rejection (including whitespace/case differences like `"Kashyapa"` vs `" kashyapa "`).
  - Sub-sect filtering (pass and fail cases).
  - Nadi Dosha rejection when no exception applies.
  - Nadi Dosha cancellation when Rashi is same but Nakshatras differ.
  - Bhakoot Dosha rejection when Rashi Lords are unfriendly vs cancellation when `grahaMaitri >= 4`.
  - Manglik `COMPATIBLE_ONLY` and `STRICT_NON_MANGLIK` rules.

## Verification Criteria
- `npm run typecheck` exits with code 0.
- `npm test` runs Vitest and passes 100% of test cases.