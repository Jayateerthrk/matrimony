import { MatchRuleConfig, ProfileAstroData } from '@/lib/kundali/types';

export interface MockMatrimonyProfile {
  id: string;
  name: string;
  age: number;
  city: string;
  education: string;
  profession: string;
  bio: string;
  astro: ProfileAstroData;
}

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

export const MOCK_PROFILES: MockMatrimonyProfile[] = [
  {
    id: 'prof-1',
    name: 'Raghavendra Kulkarni',
    age: 30,
    city: 'Bengaluru',
    education: 'M.Tech, Computer Science',
    profession: 'Staff Software Engineer',
    bio: 'Madhwa family from Dharwad settled in Bengaluru. Enjoys Carnatic music, temple visits, and weekend treks.',
    astro: {
      profileId: 'prof-1',
      gender: 'MALE',
      subSect: 'MADHWA',
      gotra: 'Kashyapa',
      rashi: 'VRISHABHA',
      nakshatra: 'ROHINI',
      pada: 2,
      manglikStatus: 'NONE',
      moonLongitudeDeg: 45.2,
    },
  },
  {
    id: 'prof-2',
    name: 'Ananya Deshpande',
    age: 27,
    city: 'Pune',
    education: 'MBA, Finance',
    profession: 'Investment Analyst',
    bio: 'Deshastha upbringing with strong values in classical arts and family traditions. Looking for a grounded partner.',
    astro: {
      profileId: 'prof-2',
      gender: 'FEMALE',
      subSect: 'DESHASTHA',
      gotra: 'Bharadwaja',
      rashi: 'KARKA',
      nakshatra: 'PUSHYA',
      pada: 3,
      manglikStatus: 'NONE',
      moonLongitudeDeg: 101.4,
    },
  },
  {
    id: 'prof-3',
    name: 'Meera Sastry',
    age: 28,
    city: 'Chennai',
    education: 'B.Arch',
    profession: 'Architect & Urban Designer',
    bio: 'Smartha background rooted in Sanskrit literature and heritage architecture. Values warmth, clarity, and family bond.',
    astro: {
      profileId: 'prof-3',
      gender: 'FEMALE',
      subSect: 'SMARTHA',
      gotra: 'Kashyapa',
      rashi: 'KANYA',
      nakshatra: 'HASTA',
      pada: 1,
      manglikStatus: 'NONE',
      moonLongitudeDeg: 154.8,
    },
  },
  {
    id: 'prof-4',
    name: 'Shruti Iyengar',
    age: 26,
    city: 'Mysuru',
    education: 'MS, Data Science',
    profession: 'Product Manager',
    bio: 'Iyengar family from Mysuru. Passionate about reading, classical dance, and building meaningful life partnerships.',
    astro: {
      profileId: 'prof-4',
      gender: 'FEMALE',
      subSect: 'IYENGAR',
      gotra: 'Atri',
      rashi: 'KUMBHA',
      nakshatra: 'SHATABHISHA',
      pada: 2,
      manglikStatus: 'HIGH',
      moonLongitudeDeg: 312.5,
    },
  },
  {
    id: 'prof-5',
    name: 'Karthik Bhat',
    age: 31,
    city: 'Mangaluru',
    education: 'BE, Electronics',
    profession: 'Engineering Manager',
    bio: 'Havyaka / coastal Brahmin roots with modern outlook. Appreciates honesty, simplicity, and shared family milestones.',
    astro: {
      profileId: 'prof-5',
      gender: 'MALE',
      subSect: 'HAVYAKA',
      gotra: 'Vashistha',
      rashi: 'SIMHA',
      nakshatra: 'UTTARA_PHALGUNI',
      pada: 1,
      manglikStatus: 'HIGH',
      moonLongitudeDeg: 147.1,
    },
  },
  {
    id: 'prof-6',
    name: 'Kavya Sharma',
    age: 27,
    city: 'Hyderabad',
    education: 'CA, Chartered Accountant',
    profession: 'Senior Tax Consultant',
    bio: 'Traditional family values balanced with an active lifestyle, travel, and continuous learning.',
    astro: {
      profileId: 'prof-6',
      gender: 'FEMALE',
      subSect: 'SMARTHA',
      gotra: 'Gautama',
      rashi: 'TULA',
      nakshatra: 'SWATI',
      pada: 4,
      manglikStatus: 'NONE',
      moonLongitudeDeg: 198.6,
    },
  },
];