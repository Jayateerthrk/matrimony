import { z } from 'zod';

export const RASHI_VALUES = [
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
] as const;

export const NAKSHATRA_VALUES = [
  'ASHWINI',
  'BHARANI',
  'KRITTIKA',
  'ROHINI',
  'MRIGASHIRA',
  'ARDRA',
  'PUNARVASU',
  'PUSHYA',
  'ASHLESHA',
  'MAGHA',
  'PURVA_PHALGUNI',
  'UTTARA_PHALGUNI',
  'HASTA',
  'CHITRA',
  'SWATI',
  'VISHAKHA',
  'ANURADHA',
  'JYESHTHA',
  'MULA',
  'PURVA_ASHADHA',
  'UTTARA_ASHADHA',
  'SHRAVANA',
  'DHANISHTA',
  'SHATABHISHA',
  'PURVA_BHADRAPADA',
  'UTTARA_BHADRAPADA',
  'REVATI',
] as const;

export const SUB_SECT_VALUES = [
  'MADHWA',
  'SMARTHA',
  'IYENGAR',
  'DESHASTHA',
  'HAVYAKA',
] as const;

export const MANGLIK_VALUES = ['NONE', 'LOW', 'HIGH'] as const;

export const profileOnboardingSchema = z
  .object({
    // Identity & Bio
    name: z.string().trim().min(2, 'Full name is required'),
    gender: z.enum(['MALE', 'FEMALE']),
    age: z.coerce.number().int().min(18, 'Must be at least 18').max(75),
    city: z.string().trim().min(2, 'Current city is required'),
    education: z.string().trim().min(2, 'Education is required'),
    profession: z.string().trim().min(2, 'Profession is required'),
    creatorRole: z.enum(['SELF', 'PARENT', 'SIBLING']),
    bio: z.string().trim().max(500).optional().default(''),

    // Brahmin Lineage
    subSect: z.enum(SUB_SECT_VALUES),
    gotra: z.string().trim().min(2, 'Gotra is required for Sagotra checks'),
    manglikStatus: z.enum(MANGLIK_VALUES),

    // Kundali Input Mode
    astroMode: z.enum(['BIRTH_DETAILS', 'MANUAL_KUNDALI']),

    // Birth details (for ephemeris calculation)
    birthDate: z.string().optional(),
    birthTime: z.string().optional(),
    birthCity: z.string().optional(),
    timeAccuracy: z.enum(['EXACT', 'APPROXIMATE', 'UNKNOWN']).default('EXACT'),

    // Manual Kundali override (matches ProfileAstroData)
    rashi: z.enum(RASHI_VALUES).optional(),
    nakshatra: z.enum(NAKSHATRA_VALUES).optional(),
    pada: z.coerce.number().int().min(1).max(4).optional(),
    moonLongitudeDeg: z.coerce.number().min(0).max(360).optional(),

    // Photo Visibility
    photoVisibility: z.enum([
      'PUBLIC_IN_APP',
      'BLURRED_UNTIL_SHORTLIST',
      'MATCH_ONLY',
    ]),
  })
  .superRefine((data, ctx) => {
    if (data.astroMode === 'BIRTH_DETAILS') {
      if (!data.birthDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['birthDate'],
          message: 'Date of birth is required',
        });
      }
      if (!data.birthTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['birthTime'],
          message: 'Time of birth is required (or switch to Manual Kundali mode)',
        });
      }
      if (!data.birthCity || data.birthCity.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['birthCity'],
          message: 'Birth city is required',
        });
      }
    } else {
      if (!data.rashi) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['rashi'],
          message: 'Rashi is required in manual mode',
        });
      }
      if (!data.nakshatra) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['nakshatra'],
          message: 'Nakshatra is required in manual mode',
        });
      }
      if (!data.pada) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['pada'],
          message: 'Pada (1–4) is required in manual mode',
        });
      }
    }
  });

export type ProfileOnboardingInput = z.infer<typeof profileOnboardingSchema>;