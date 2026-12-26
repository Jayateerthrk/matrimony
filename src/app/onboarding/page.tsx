'use client';

import { ChangeEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  MANGLIK_VALUES,
  NAKSHATRA_VALUES,
  RASHI_VALUES,
  SUB_SECT_VALUES,
  profileOnboardingSchema,
} from '@/lib/validation/profile-schema';
import { Nakshatra, ProfileAstroData, Rashi } from '@/lib/kundali/types';
import { computeSiderealMoonChart } from '@/lib/kundali/ephemeris';
import { GOTRA_VALUES } from '@/lib/kundali/gotras';
import {
  createSupabaseBrowserClient,
  signInWithEmail,
  signUpWithEmail,
} from '@/lib/supabase/browser';
import { createProfile } from '@/lib/supabase/profiles';

interface UploadedPhoto {
  id: string;
  file: File;
  previewUrl: string;
  isPrimary: boolean;
}

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_PHOTOS = 5;

const STEPS = [
  { id: 1, title: 'Identity & Contact' },
  { id: 2, title: 'Lineage & Kundali' },
  { id: 3, title: 'Photos & Privacy' },
  { id: 4, title: 'Review & Activate' },
] as const;

const CITY_COORDS: Record<string, { lat: number; lon: number }> = {
  bengaluru: { lat: 12.9716, lon: 77.5946 },
  bangalore: { lat: 12.9716, lon: 77.5946 },
  dharwad: { lat: 15.4589, lon: 75.0078 },
  hubballi: { lat: 15.3647, lon: 75.124 },
  hubli: { lat: 15.3647, lon: 75.124 },
  mysuru: { lat: 12.2958, lon: 76.6394 },
  mysore: { lat: 12.2958, lon: 76.6394 },
  mangaluru: { lat: 12.9141, lon: 74.856 },
  mangalore: { lat: 12.9141, lon: 74.856 },
  udupi: { lat: 13.3409, lon: 74.7421 },
  belagavi: { lat: 15.8497, lon: 74.4977 },
  belgaum: { lat: 15.8497, lon: 74.4977 },
  pune: { lat: 18.5204, lon: 73.8567 },
  mumbai: { lat: 19.076, lon: 72.8777 },
  hyderabad: { lat: 17.385, lon: 78.4867 },
  chennai: { lat: 13.0827, lon: 80.2707 },
  delhi: { lat: 28.6139, lon: 77.209 },
};

type FormState = {
  name: string;
  gender: 'MALE' | 'FEMALE';
  age: string;
  city: string;
  education: string;
  profession: string;
  creatorRole: 'SELF' | 'PARENT' | 'SIBLING';
  bio: string;
  email: string;
  phone: string;
  subSect: (typeof SUB_SECT_VALUES)[number];
  gotra: string;
  manglikStatus: (typeof MANGLIK_VALUES)[number];
  astroMode: 'BIRTH_DETAILS' | 'MANUAL_KUNDALI';
  birthDate: string;
  birthTime: string;
  birthCity: string;
  timeAccuracy: 'EXACT' | 'APPROXIMATE' | 'UNKNOWN';
  rashi: (typeof RASHI_VALUES)[number];
  nakshatra: (typeof NAKSHATRA_VALUES)[number];
  pada: string;
  moonLongitudeDeg: string;
  photoVisibility: 'PUBLIC_IN_APP' | 'BLURRED_UNTIL_SHORTLIST' | 'MATCH_ONLY';
};

const INITIAL_FORM: FormState = {
  name: '',
  gender: 'MALE',
  age: '28',
  city: '',
  education: '',
  profession: '',
  creatorRole: 'SELF',
  bio: '',
  email: '',
  phone: '',
  subSect: 'MADHWA',
  gotra: '',
  manglikStatus: 'NONE',
  astroMode: 'MANUAL_KUNDALI',
  birthDate: '',
  birthTime: '',
  birthCity: '',
  timeAccuracy: 'EXACT',
  rashi: 'VRISHABHA',
  nakshatra: 'ROHINI',
  pada: '1',
  moonLongitudeDeg: '',
  photoVisibility: 'BLURRED_UNTIL_SHORTLIST',
};

function normalizePhone(raw: string): { cleaned: string; digits: string } {
  const cleaned = raw.trim();
  const digits = cleaned.replace(/\D/g, '');
  return { cleaned, digits };
}

function clearLegacyDrafts() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem('onboarding_draft');
  window.sessionStorage.removeItem('onboarding_draft');
  for (const key of Object.keys(window.sessionStorage)) {
    if (key.startsWith('onboarding_draft_')) {
      window.sessionStorage.removeItem(key);
    }
  }
}

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<number>(1);
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [photos, setPhotos] = useState<UploadedPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string>('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [astroNotice, setAstroNotice] = useState<string>('');
  const [isComputingAstro, setIsComputingAstro] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [submitError, setSubmitError] = useState<string>('');

  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [authEmailSignedIn, setAuthEmailSignedIn] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'SIGN_IN' | 'SIGN_UP'>('SIGN_UP');
  const [authEmail, setAuthEmail] = useState<string>('');
  const [authPassword, setAuthPassword] = useState<string>('');
  const [authError, setAuthError] = useState<string>('');
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);

  useEffect(() => {
    clearLegacyDrafts();
    const supabase = createSupabaseBrowserClient();
    let active = true;

    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      const user = data.user ?? null;
      setAuthUserId(user?.id ?? null);
      setAuthEmailSignedIn(user?.email ?? null);
      if (user?.email) {
        setAuthEmail(user.email);
        setForm((prev) => ({ ...prev, email: user.email ?? prev.email }));
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      const user = session?.user ?? null;
      setAuthUserId(user?.id ?? null);
      setAuthEmailSignedIn(user?.email ?? null);
      if (user?.email) {
        setAuthEmail(user.email);
        setForm((prev) => ({ ...prev, email: user.email ?? prev.email }));
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function handleEmailAuth() {
    setAuthError('');
    setIsSigningIn(true);
    try {
      const email = (authEmail || form.email).trim().toLowerCase();
      if (!email || authPassword.length < 6) {
        throw new Error(
          'Enter a valid email and a password of at least 6 characters.'
        );
      }

      if (authMode === 'SIGN_IN') {
        const user = await signInWithEmail(email, authPassword);
        setAuthUserId(user.id);
        setAuthEmailSignedIn(user.email ?? email);
        setForm((prev) => ({ ...prev, email: user.email ?? email }));
        return;
      }

      try {
        const user = await signUpWithEmail(email, authPassword);
        setAuthUserId(user.id);
        setAuthEmailSignedIn(user.email ?? email);
        setForm((prev) => ({ ...prev, email: user.email ?? email }));
      } catch (signUpErr) {
        const msg =
          signUpErr instanceof Error ? signUpErr.message : 'Sign up failed.';
        if (/already registered|already exists/i.test(msg)) {
          const user = await signInWithEmail(email, authPassword);
          setAuthUserId(user.id);
          setAuthEmailSignedIn(user.email ?? email);
          setForm((prev) => ({ ...prev, email: user.email ?? email }));
          return;
        }
        throw signUpErr;
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Authentication failed.'
      );
    } finally {
      setIsSigningIn(false);
    }
  }

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }

  function handlePhotoChange(e: ChangeEvent<HTMLInputElement>) {
    setPhotoError('');
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    if (photos.length + files.length > MAX_PHOTOS) {
      setPhotoError(`You can upload up to ${MAX_PHOTOS} photos.`);
      return;
    }

    const nextPhotos: UploadedPhoto[] = [];
    for (const file of files) {
      if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
        setPhotoError('Only JPEG, PNG, or WebP images are allowed.');
        return;
      }
      if (file.size > MAX_FILE_SIZE_BYTES) {
        setPhotoError(`${file.name} exceeds the 5 MB limit.`);
        return;
      }
      nextPhotos.push({
        id: `${file.name}-${Date.now()}-${Math.random()}`,
        file,
        previewUrl: URL.createObjectURL(file),
        isPrimary: photos.length === 0 && nextPhotos.length === 0,
      });
    }

    setPhotos((prev) => [...prev, ...nextPhotos]);
    e.target.value = '';
  }

  function setPrimaryPhoto(id: string) {
    setPhotos((prev) => prev.map((p) => ({ ...p, isPrimary: p.id === id })));
  }

  function removePhoto(id: string) {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      const remaining = prev.filter((p) => p.id !== id);
      if (remaining.length > 0 && !remaining.some((p) => p.isPrimary)) {
        remaining[0] = { ...remaining[0], isPrimary: true };
      }
      return remaining;
    });
  }

  function handleComputeFromBirthDetails() {
    setAstroNotice('');
    const errors: Record<string, string> = {};

    if (!form.birthDate) errors.birthDate = 'Date of birth is required';
    if (!form.birthTime) errors.birthTime = 'Time of birth is required';
    if (form.birthCity.trim().length < 2) {
      errors.birthCity = 'Birth city is required';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errors }));
      return;
    }

    const cityKey = form.birthCity.trim().toLowerCase();
    const coords = CITY_COORDS[cityKey] ?? { lat: 12.9716, lon: 77.5946 };

    setIsComputingAstro(true);
    try {
      const chart = computeSiderealMoonChart({
        dob: form.birthDate,
        birthTime: form.birthTime,
        timezone: 'Asia/Kolkata',
        latitude: coords.lat,
        longitude: coords.lon,
      });

      const record = chart as unknown as Record<string, unknown>;
      const computedRashi =
        typeof record.rashi === 'string' &&
        (RASHI_VALUES as readonly string[]).includes(record.rashi)
          ? (record.rashi as FormState['rashi'])
          : form.rashi;
      const computedNakshatra =
        typeof record.nakshatra === 'string' &&
        (NAKSHATRA_VALUES as readonly string[]).includes(record.nakshatra)
          ? (record.nakshatra as FormState['nakshatra'])
          : form.nakshatra;
      const computedPada =
        record.pada === 1 ||
        record.pada === 2 ||
        record.pada === 3 ||
        record.pada === 4
          ? String(record.pada)
          : form.pada;
      const computedLon =
        typeof record.moonLongitudeDeg === 'number'
          ? record.moonLongitudeDeg.toFixed(2)
          : form.moonLongitudeDeg;

      setForm((prev) => ({
        ...prev,
        rashi: computedRashi,
        nakshatra: computedNakshatra,
        pada: computedPada,
        moonLongitudeDeg: computedLon,
      }));

      setAstroNotice(
        `Computed ${computedRashi} • ${computedNakshatra} (Pada ${computedPada})${
          computedLon ? ` • Moon ${computedLon}°` : ''
        }${CITY_COORDS[cityKey] ? '' : ' (used Bengaluru default coordinates)'}`
      );
    } catch (err) {
      setAstroNotice(
        err instanceof Error
          ? `Could not compute chart: ${err.message}`
          : 'Could not compute chart from birth details.'
      );
    } finally {
      setIsComputingAstro(false);
    }
  }

  function validateStep(targetStep: number): boolean {
    const errors: Record<string, string> = {};

    if (targetStep === 1) {
      if (form.name.trim().length < 2) errors.name = 'Full name is required';
      const ageNum = Number(form.age);
      if (!ageNum || ageNum < 18 || ageNum > 75) {
        errors.age = 'Age must be between 18 and 75';
      }
      if (form.city.trim().length < 2) errors.city = 'Current city is required';
      if (form.education.trim().length < 2) {
        errors.education = 'Education is required';
      }
      if (form.profession.trim().length < 2) {
        errors.profession = 'Profession is required';
      }

      const { cleaned, digits } = normalizePhone(form.phone);
      if (!cleaned || digits.length < 10) {
        errors.phone = 'Mobile number is required (at least 10 digits)';
      }
    }

    if (targetStep === 2) {
      if (form.gotra.trim().length < 2 || form.gotra === 'Other') {
        errors.gotra = 'Gotra is required for Sagotra checks';
      }
      if (form.astroMode === 'BIRTH_DETAILS') {
        if (!form.birthDate) errors.birthDate = 'Date of birth is required';
        if (!form.birthTime) errors.birthTime = 'Time of birth is required';
        if (form.birthCity.trim().length < 2) {
          errors.birthCity = 'Birth city is required';
        }
      }
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  function handleNext() {
    setSubmitError('');
    if (validateStep(step)) {
      setStep((s) => Math.min(4, s + 1));
    }
  }

  function handleBack() {
    setSubmitError('');
    setStep((s) => Math.max(1, s - 1));
  }

  async function handleFinalSubmit() {
    setFieldErrors({});
    setSubmitError('');

    if (!authUserId) {
      setSubmitError('Please sign in or create an account above before saving.');
      return;
    }

    const { cleaned: cleanedPhone, digits: phoneDigits } = normalizePhone(
      form.phone
    );
    if (!cleanedPhone || phoneDigits.length < 10) {
      setFieldErrors({
        phone: 'Mobile number is required (at least 10 digits)',
      });
      setSubmitError(
        'Mobile number is required. Go back to Step 1 and enter at least 10 digits.'
      );
      return;
    }

    const normalizedGender: 'MALE' | 'FEMALE' =
      form.gender.toUpperCase() === 'FEMALE' ? 'FEMALE' : 'MALE';

    setIsSubmitting(true);

    try {
      const parsed = profileOnboardingSchema.safeParse({
        name: form.name,
        gender: normalizedGender,
        age: form.age,
        city: form.city,
        education: form.education,
        profession: form.profession,
        creatorRole: form.creatorRole,
        bio: form.bio,
        subSect: form.subSect,
        gotra: form.gotra,
        manglikStatus: form.manglikStatus,
        astroMode: form.astroMode,
        birthDate: form.birthDate || undefined,
        birthTime: form.birthTime || undefined,
        birthCity: form.birthCity || undefined,
        timeAccuracy: form.timeAccuracy,
        rashi: form.rashi,
        nakshatra: form.nakshatra,
        pada: form.pada,
        moonLongitudeDeg: form.moonLongitudeDeg || undefined,
        photoVisibility: form.photoVisibility,
      });

      if (!parsed.success) {
        const errors: Record<string, string> = {};
        for (const issue of parsed.error.issues) {
          const key = String(issue.path[0] ?? 'form');
          if (!errors[key]) errors[key] = issue.message;
        }
        setFieldErrors(errors);
        setSubmitError('Please fix the highlighted validation errors.');
        return;
      }

      const d = parsed.data;
      const rashi: Rashi = (d.rashi ?? 'VRISHABHA') as Rashi;
      const nakshatra: Nakshatra = (d.nakshatra ?? 'ROHINI') as Nakshatra;

      const astro: ProfileAstroData = {
        profileId: 'pending',
        gender: normalizedGender,
        subSect: d.subSect,
        gotra: d.gotra.trim(),
        rashi,
        nakshatra,
        pada: (d.pada ?? 1) as 1 | 2 | 3 | 4,
        manglikStatus: d.manglikStatus,
        ...(d.moonLongitudeDeg !== undefined
          ? { moonLongitudeDeg: d.moonLongitudeDeg }
          : {}),
      };

      const profileId = await createProfile({
        profile: {
          name: d.name.trim(),
          age: d.age,
          city: d.city.trim(),
          education: d.education.trim(),
          profession: d.profession.trim(),
          bio: d.bio?.trim() || 'Profile created via onboarding wizard.',
          astro,
        },
        email: (authEmailSignedIn || form.email || '').trim() || undefined,
        phone: cleanedPhone,
        photoVisibility: d.photoVisibility,
      });

      clearLegacyDrafts();
      router.push(`/matches?seeker=${profileId}`);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : typeof err === 'object' && err !== null && 'message' in err
            ? String((err as { message: unknown }).message)
            : 'Could not save profile. Please try again.';
      setSubmitError(message);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="min-h-screen bg-stone-50 text-stone-900">
      <div className="mx-auto max-w-4xl px-6 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-700">
              Profile Registration
            </p>
            <h1 className="text-2xl font-bold text-stone-900">
              Create Your Matrimony Profile
            </h1>
          </div>
          <Link
            href="/matches"
            className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            Go to Match Workbench
          </Link>
        </div>

        {/* Progress Stepper */}
        <nav aria-label="Onboarding steps" className="mb-8">
          <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {STEPS.map((s) => {
              const active = step === s.id;
              const completed = step > s.id;
              return (
                <li
                  key={s.id}
                  className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    active
                      ? 'border-amber-700 bg-amber-50 text-amber-900'
                      : completed
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : 'border-stone-200 bg-white text-stone-500'
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                      active
                        ? 'bg-amber-700 text-white'
                        : completed
                          ? 'bg-emerald-600 text-white'
                          : 'bg-stone-200 text-stone-600'
                    }`}
                  >
                    {completed ? '✓' : s.id}
                  </span>
                  <span className="truncate">{s.title}</span>
                </li>
              );
            })}
          </ol>
        </nav>

        <div className="rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
          {/* STEP 1: Identity & Contact */}
          {step === 1 && (
            <section className="space-y-4">
              <h2 className="border-b border-stone-100 pb-2 text-lg font-semibold">
                Step 1: Identity &amp; Background
              </h2>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium">
                    Full Name <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => updateField('name', e.target.value)}
                    placeholder="e.g., Siddharth Kulkarni"
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  {fieldErrors.name && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.name}</p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-medium">
                      Gender <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={form.gender}
                      onChange={(e) =>
                        updateField('gender', e.target.value as 'MALE' | 'FEMALE')
                      }
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="MALE">Male</option>
                      <option value="FEMALE">Female</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-sm font-medium">
                      Age <span className="text-rose-600">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min={18}
                      max={75}
                      value={form.age}
                      onChange={(e) => updateField('age', e.target.value)}
                      className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                    />
                    {fieldErrors.age && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors.age}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-medium">
                    Current City <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => updateField('city', e.target.value)}
                    placeholder="e.g., Bengaluru"
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  {fieldErrors.city && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.city}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium">Profile Created By</label>
                  <select
                    value={form.creatorRole}
                    onChange={(e) =>
                      updateField(
                        'creatorRole',
                        e.target.value as 'SELF' | 'PARENT' | 'SIBLING'
                      )
                    }
                    className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="SELF">Self</option>
                    <option value="PARENT">Parent</option>
                    <option value="SIBLING">Sibling</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium">
                    Education <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.education}
                    onChange={(e) => updateField('education', e.target.value)}
                    placeholder="e.g., B.E. / M.Tech"
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  {fieldErrors.education && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.education}</p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium">
                    Profession <span className="text-rose-600">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={form.profession}
                    onChange={(e) => updateField('profession', e.target.value)}
                    placeholder="e.g., Software Engineer"
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  {fieldErrors.profession && (
                    <p className="mt-1 text-xs text-rose-600">
                      {fieldErrors.profession}
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-sm font-medium">
                    Email (kept private until mutual acceptance)
                  </label>
                  <input
                    type="email"
                    value={authEmailSignedIn ?? form.email}
                    readOnly={Boolean(authEmailSignedIn)}
                    onChange={(e) => updateField('email', e.target.value)}
                    placeholder="name@example.com"
                    className={`mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm ${
                      authEmailSignedIn ? 'bg-stone-100 text-stone-600' : ''
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium">
                    Mobile Number <span className="text-rose-600">*</span>{' '}
                    <span className="text-xs font-normal text-stone-500">
                      (private until unlocked)
                    </span>
                  </label>
                  <input
                    type="tel"
                    required
                    minLength={10}
                    value={form.phone}
                    onChange={(e) => updateField('phone', e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                  />
                  {fieldErrors.phone && (
                    <p className="mt-1 text-xs text-rose-600">{fieldErrors.phone}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium">Short Bio</label>
                <textarea
                  rows={3}
                  value={form.bio}
                  onChange={(e) => updateField('bio', e.target.value)}
                  placeholder="Family background, values, interests..."
                  className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
            </section>
          )}

          {/* STEP 2: Lineage & Kundali */}
          {step === 2 && (
            <section className="space-y-6">
              <div className="space-y-4">
                <h2 className="border-b border-stone-100 pb-2 text-lg font-semibold">
                  Step 2: Lineage &amp; Horoscope Details
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div>
                    <label className="block text-sm font-medium">
                      Sub-Sect <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={form.subSect}
                      onChange={(e) =>
                        updateField(
                          'subSect',
                          e.target.value as (typeof SUB_SECT_VALUES)[number]
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    >
                      {SUB_SECT_VALUES.map((sect) => (
                        <option key={sect} value={sect}>
                          {sect}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium">
                      Gotra <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={
                        (GOTRA_VALUES as readonly string[]).includes(form.gotra)
                          ? form.gotra
                          : form.gotra
                            ? 'Other'
                            : ''
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        updateField('gotra', val === 'Other' ? 'Other' : val);
                      }}
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="">Select Gotra</option>
                      {GOTRA_VALUES.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                    {form.gotra === 'Other' && (
                      <input
                        type="text"
                        onChange={(e) => updateField('gotra', e.target.value)}
                        placeholder="Enter your Gotra"
                        className="mt-2 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                      />
                    )}
                    {fieldErrors.gotra && (
                      <p className="mt-1 text-xs text-rose-600">{fieldErrors.gotra}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-sm font-medium">
                      Manglik Status <span className="text-rose-600">*</span>
                    </label>
                    <select
                      value={form.manglikStatus}
                      onChange={(e) =>
                        updateField(
                          'manglikStatus',
                          e.target.value as (typeof MANGLIK_VALUES)[number]
                        )
                      }
                      className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    >
                      {MANGLIK_VALUES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 pb-2">
                  <h3 className="text-sm font-semibold text-stone-800">
                    Kundali Input Mode
                  </h3>
                  <div className="inline-flex rounded-lg border border-stone-200 bg-stone-50 p-1 text-xs font-medium">
                    <button
                      type="button"
                      onClick={() => updateField('astroMode', 'MANUAL_KUNDALI')}
                      className={`rounded-md px-3 py-1 transition ${
                        form.astroMode === 'MANUAL_KUNDALI'
                          ? 'bg-amber-700 text-white'
                          : 'text-stone-700 hover:bg-stone-200'
                      }`}
                    >
                      Manual Rashi / Nakshatra
                    </button>
                    <button
                      type="button"
                      onClick={() => updateField('astroMode', 'BIRTH_DETAILS')}
                      className={`rounded-md px-3 py-1 transition ${
                        form.astroMode === 'BIRTH_DETAILS'
                          ? 'bg-amber-700 text-white'
                          : 'text-stone-700 hover:bg-stone-200'
                      }`}
                    >
                      Compute from Birth Time
                    </button>
                  </div>
                </div>

                {form.astroMode === 'BIRTH_DETAILS' ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-sm font-medium">
                          Date of Birth <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="date"
                          value={form.birthDate}
                          onChange={(e) => updateField('birthDate', e.target.value)}
                          className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                        />
                        {fieldErrors.birthDate && (
                          <p className="mt-1 text-xs text-rose-600">
                            {fieldErrors.birthDate}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-sm font-medium">
                          Time of Birth (24h){' '}
                          <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="time"
                          value={form.birthTime}
                          onChange={(e) => updateField('birthTime', e.target.value)}
                          className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                        />
                        {fieldErrors.birthTime && (
                          <p className="mt-1 text-xs text-rose-600">
                            {fieldErrors.birthTime}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-sm font-medium">
                          Birth City <span className="text-rose-600">*</span>
                        </label>
                        <input
                          type="text"
                          value={form.birthCity}
                          onChange={(e) => updateField('birthCity', e.target.value)}
                          placeholder="e.g., Dharwad"
                          className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                        />
                        {fieldErrors.birthCity && (
                          <p className="mt-1 text-xs text-rose-600">
                            {fieldErrors.birthCity}
                          </p>
                        )}
                      </div>
                      <div>
                        <label className="block text-sm font-medium">Time Accuracy</label>
                        <select
                          value={form.timeAccuracy}
                          onChange={(e) =>
                            updateField(
                              'timeAccuracy',
                              e.target.value as 'EXACT' | 'APPROXIMATE' | 'UNKNOWN'
                            )
                          }
                          className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                        >
                          <option value="EXACT">Exact (from birth record)</option>
                          <option value="APPROXIMATE">Approximate (±15–30 min)</option>
                          <option value="UNKNOWN">Unknown</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                      <div className="text-xs text-stone-700">
                        {astroNotice ? (
                          <span className="font-semibold text-amber-950">
                            {astroNotice}
                          </span>
                        ) : (
                          <span>
                            Current chart: <strong>{form.rashi}</strong> /{' '}
                            <strong>{form.nakshatra}</strong> (Pada {form.pada})
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={handleComputeFromBirthDetails}
                        disabled={isComputingAstro}
                        className="rounded-lg bg-stone-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                      >
                        {isComputingAstro
                          ? 'Computing...'
                          : 'Compute Rashi & Nakshatra'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                    <div>
                      <label className="block text-sm font-medium">
                        Rashi <span className="text-rose-600">*</span>
                      </label>
                      <select
                        value={form.rashi}
                        onChange={(e) =>
                          updateField(
                            'rashi',
                            e.target.value as (typeof RASHI_VALUES)[number]
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                      >
                        {RASHI_VALUES.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium">
                        Nakshatra <span className="text-rose-600">*</span>
                      </label>
                      <select
                        value={form.nakshatra}
                        onChange={(e) =>
                          updateField(
                            'nakshatra',
                            e.target.value as (typeof NAKSHATRA_VALUES)[number]
                          )
                        }
                        className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                      >
                        {NAKSHATRA_VALUES.map((n) => (
                          <option key={n} value={n}>
                            {n}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium">
                        Pada (1–4) <span className="text-rose-600">*</span>
                      </label>
                      <select
                        value={form.pada}
                        onChange={(e) => updateField('pada', e.target.value)}
                        className="mt-1 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                      >
                        {[1, 2, 3, 4].map((p) => (
                          <option key={p} value={String(p)}>
                            {p}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium">
                        Moon Lon° (optional)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        max="360"
                        value={form.moonLongitudeDeg}
                        onChange={(e) => updateField('moonLongitudeDeg', e.target.value)}
                        placeholder="e.g., 45.2"
                        className="mt-1 w-full rounded-lg border border-stone-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* STEP 3: Photos & Privacy */}
          {step === 3 && (
            <section className="space-y-4">
              <h2 className="border-b border-stone-100 pb-2 text-lg font-semibold">
                Step 3: Photos &amp; Privacy Controls
              </h2>
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800">
                    <span>Upload Photos</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      multiple
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
                  </label>
                  <p className="mt-1 text-xs text-stone-500">
                    JPEG, PNG, or WebP • Max 5 MB each • Up to {MAX_PHOTOS} photos
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-stone-700">
                    Photo Visibility
                  </label>
                  <select
                    value={form.photoVisibility}
                    onChange={(e) =>
                      updateField(
                        'photoVisibility',
                        e.target.value as FormState['photoVisibility']
                      )
                    }
                    className="mt-1 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm"
                  >
                    <option value="PUBLIC_IN_APP">Visible to registered members</option>
                    <option value="BLURRED_UNTIL_SHORTLIST">
                      Blurred until shortlisted
                    </option>
                    <option value="MATCH_ONLY">Approved matches only</option>
                  </select>
                </div>
              </div>

              {photoError && <p className="text-xs text-rose-600">{photoError}</p>}

              {photos.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                  {photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="relative overflow-hidden rounded-lg border border-stone-200 bg-stone-100"
                    >
                      <img
                        src={photo.previewUrl}
                        alt="Profile upload preview"
                        className="h-32 w-full object-cover"
                      />
                      <div className="flex items-center justify-between gap-1 bg-white px-2 py-1 text-[11px]">
                        <button
                          type="button"
                          onClick={() => setPrimaryPhoto(photo.id)}
                          className={`font-medium ${
                            photo.isPrimary
                              ? 'text-amber-700'
                              : 'text-stone-500 hover:text-stone-800'
                          }`}
                        >
                          {photo.isPrimary ? 'Primary' : 'Make Primary'}
                        </button>
                        <button
                          type="button"
                          onClick={() => removePhoto(photo.id)}
                          className="text-rose-600 hover:underline"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* STEP 4: Review & Activate */}
          {step === 4 && (
            <section className="space-y-4">
              <h2 className="border-b border-stone-100 pb-2 text-lg font-semibold">
                Step 4: Review &amp; Confirm Profile
              </h2>
              <div className="grid grid-cols-1 gap-4 rounded-lg bg-stone-50 p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase text-stone-500">
                    Identity
                  </p>
                  <p className="mt-1 font-semibold">{form.name || '—'}</p>
                  <p className="text-stone-600">
                    {form.gender} • {form.age} yrs • {form.city}
                  </p>
                  <p className="text-stone-600">
                    {form.education} • {form.profession}
                  </p>
                  <p className="mt-1 text-stone-700">
                    Phone: <strong>{form.phone || 'Missing (required)'}</strong>
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase text-stone-500">
                    Lineage &amp; Kundali
                  </p>
                  <p className="mt-1 font-semibold">
                    {form.subSect} • Gotra: {form.gotra || '—'}
                  </p>
                  <p className="text-stone-600">
                    {form.astroMode === 'MANUAL_KUNDALI'
                      ? `${form.rashi} / ${form.nakshatra} (Pada ${form.pada})`
                      : `Birth: ${form.birthDate} ${form.birthTime} (${form.birthCity}) → ${form.rashi} / ${form.nakshatra} (Pada ${form.pada})`}
                  </p>
                  <p className="text-stone-600">
                    Manglik: {form.manglikStatus} • Photos: {photos.length} (
                    {form.photoVisibility})
                  </p>
                </div>
              </div>

              <p className="text-xs text-stone-500">
                Contact details ({authEmailSignedIn || form.email || 'no email'} /{' '}
                {form.phone || 'no phone'}) remain hidden until a match invitation is
                mutually accepted.
              </p>

              {/* Email/Password Auth Gate */}
              {!authUserId ? (
                <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-amber-950">
                      {authMode === 'SIGN_UP'
                        ? 'Create an account to save'
                        : 'Sign in to save'}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setAuthError('');
                        setAuthMode((m) =>
                          m === 'SIGN_UP' ? 'SIGN_IN' : 'SIGN_UP'
                        );
                      }}
                      className="text-xs font-medium text-amber-900 underline"
                    >
                      {authMode === 'SIGN_UP'
                        ? 'Already have an account? Sign in'
                        : 'New here? Create account'}
                    </button>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <input
                      type="email"
                      value={authEmail || form.email}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      placeholder="Email address"
                      className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                    <input
                      type="password"
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      placeholder="Password (min 6 chars)"
                      className="rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={handleEmailAuth}
                    disabled={isSigningIn}
                    className="rounded-lg bg-stone-900 px-4 py-2 text-xs font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                  >
                    {isSigningIn
                      ? 'Please wait...'
                      : authMode === 'SIGN_UP'
                        ? 'Create Account & Continue'
                        : 'Sign In & Continue'}
                  </button>

                  {authError && (
                    <p className="text-xs text-rose-600">{authError}</p>
                  )}
                </div>
              ) : (
                <p className="text-xs font-medium text-emerald-700">
                  ✓ Ready to save profile as {authEmailSignedIn}.
                </p>
              )}

              {submitError && (
                <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                  {submitError}
                </p>
              )}
            </section>
          )}

          {/* Wizard Navigation Footer */}
          <div className="mt-6 flex items-center justify-between border-t border-stone-100 pt-4">
            <button
              type="button"
              onClick={handleBack}
              disabled={step === 1 || isSubmitting}
              className="rounded-lg border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Back
            </button>

            {step < 4 ? (
              <button
                type="button"
                onClick={handleNext}
                className="rounded-lg bg-amber-700 px-6 py-2 text-sm font-semibold text-white hover:bg-amber-800"
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinalSubmit}
                disabled={isSubmitting || !authUserId}
                className="rounded-lg bg-emerald-700 px-6 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting
                  ? 'Saving...'
                  : 'Create Profile & View Matches'}
              </button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}