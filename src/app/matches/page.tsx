'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { MOCK_PROFILES, MockMatrimonyProfile } from '@/data/mock-profiles';
import { fetchAllProfiles } from '@/lib/supabase/profiles';
import { evaluateMatch } from '@/lib/kundali/rules';
import {
  AshtakootBreakdown,
  MatchEvaluationResult,
  MatchRuleConfig,
  RuleAuditItem,
} from '@/lib/kundali/types';

type InvitationStatus = 'NONE' | 'INVITED' | 'ACCEPTED';
type VerdictType = 'RECOMMENDED' | 'CONDITIONAL' | 'REJECTED';

const DEFAULT_RULE_CONFIG: MatchRuleConfig = {
  excludeSameGotra: true,
  allowedSubSects: [],
  minGunaScore: 18,
  rejectNadiDosha: true,
  allowNadiExceptions: true,
  rejectBhakootDosha: true,
  allowBhakootExceptions: true,
  manglikPreference: 'COMPATIBLE_ONLY',
};

const KUTA_ITEMS: Array<{
  key: Exclude<keyof AshtakootBreakdown, 'total'>;
  label: string;
  maxScore: number;
}> = [
  { key: 'varna', label: 'VARNA', maxScore: 1 },
  { key: 'vashya', label: 'VASHYA', maxScore: 2 },
  { key: 'tara', label: 'TARA', maxScore: 3 },
  { key: 'yoni', label: 'YONI', maxScore: 4 },
  { key: 'grahaMaitri', label: 'GRAHA MAITRI', maxScore: 5 },
  { key: 'gana', label: 'GANA', maxScore: 6 },
  { key: 'bhakoot', label: 'BHAKOOT', maxScore: 7 },
  { key: 'nadi', label: 'NADI', maxScore: 8 },
];

function getVerdict(
  result: MatchEvaluationResult,
  minGunaScore: number
): VerdictType {
  if (!result.passedHardRules) return 'REJECTED';
  if (result.breakdown.total >= minGunaScore) return 'RECOMMENDED';
  return 'CONDITIONAL';
}

function VerdictBadge({ verdict }: { verdict: VerdictType }) {
  const styles: Record<VerdictType, string> = {
    RECOMMENDED: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    CONDITIONAL: 'bg-amber-100 text-amber-900 border-amber-300',
    REJECTED: 'bg-rose-100 text-rose-900 border-rose-300',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${styles[verdict]}`}
    >
      {verdict}
    </span>
  );
}

export default function MatchesPage() {
  const [profiles, setProfiles] = useState<MockMatrimonyProfile[]>(MOCK_PROFILES);
  const [seekerId, setSeekerId] = useState<string>(MOCK_PROFILES[0]?.id ?? '');
  const [selectedCandidateId, setSelectedCandidateId] = useState<string>('');
  const [ruleConfig, setRuleConfig] =
    useState<MatchRuleConfig>(DEFAULT_RULE_CONFIG);
  const [onlyCompatible, setOnlyCompatible] = useState<boolean>(false);
  const [shortlist, setShortlist] = useState<string[]>([]);
  const [invitations, setInvitations] = useState<
    Record<string, InvitationStatus>
  >({});
  const [isLoadingProfiles, setIsLoadingProfiles] = useState<boolean>(true);
  const [dataSourceNotice, setDataSourceNotice] = useState<string>('');

  useEffect(() => {
    let active = true;

    async function loadProfiles() {
      setIsLoadingProfiles(true);
      const params = new URLSearchParams(window.location.search);
      const seekerParam = params.get('seeker');

      try {
        const dbProfiles = await fetchAllProfiles();
        if (!active) return;

        const merged =
          dbProfiles.length > 0 ? dbProfiles : MOCK_PROFILES;

        setProfiles(merged);
        setDataSourceNotice(
          dbProfiles.length > 0
            ? `Loaded ${dbProfiles.length} live profile(s) from Supabase.`
            : 'Supabase profiles table is empty — showing local demo candidates.'
        );

        if (seekerParam && merged.some((p) => p.id === seekerParam)) {
          setSeekerId(seekerParam);
        } else if (merged.length > 0) {
          setSeekerId((current) =>
            merged.some((p) => p.id === current) ? current : merged[0].id
          );
        }
      } catch (err) {
        if (!active) return;
        setProfiles(MOCK_PROFILES);
        setDataSourceNotice(
          err instanceof Error
            ? `Supabase fallback active: ${err.message}`
            : 'Supabase fallback active: showing mock profiles.'
        );
        if (seekerParam && MOCK_PROFILES.some((p) => p.id === seekerParam)) {
          setSeekerId(seekerParam);
        }
      } finally {
        if (active) setIsLoadingProfiles(false);
      }
    }

    loadProfiles();
    return () => {
      active = false;
    };
  }, []);

  const seeker = useMemo(
    () => profiles.find((p) => p.id === seekerId) ?? profiles[0],
    [profiles, seekerId]
  );

  const evaluations = useMemo(() => {
    if (!seeker) return [];
    const candidates = profiles.filter(
      (p) => p.id !== seeker.id && p.astro.gender !== seeker.astro.gender
    );

    const scored = candidates.map((candidate) => {
      const result = evaluateMatch(seeker.astro, candidate.astro, ruleConfig);
      const verdict = getVerdict(result, ruleConfig.minGunaScore);
      return { candidate, result, verdict };
    });

    const filtered = onlyCompatible
      ? scored.filter((item) => item.verdict !== 'REJECTED')
      : scored;

    return filtered.sort(
      (a, b) => b.result.breakdown.total - a.result.breakdown.total
    );
  }, [profiles, seeker, ruleConfig, onlyCompatible]);

  useEffect(() => {
    if (evaluations.length === 0) {
      setSelectedCandidateId('');
      return;
    }
    if (
      !evaluations.some((item) => item.candidate.id === selectedCandidateId)
    ) {
      setSelectedCandidateId(evaluations[0].candidate.id);
    }
  }, [evaluations, selectedCandidateId]);

  const activeMatch =
    evaluations.find((item) => item.candidate.id === selectedCandidateId) ??
    evaluations[0];

  function toggleShortlist(profileId: string) {
    setShortlist((prev) =>
      prev.includes(profileId)
        ? prev.filter((id) => id !== profileId)
        : [...prev, profileId]
    );
  }

  function advanceInvitation(profileId: string) {
    setInvitations((prev) => {
      const current = prev[profileId] ?? 'NONE';
      const next: InvitationStatus =
        current === 'NONE'
          ? 'INVITED'
          : current === 'INVITED'
            ? 'ACCEPTED'
            : 'ACCEPTED';
      return { ...prev, [profileId]: next };
    });
  }

  function isContactUnlocked(profileId: string) {
    return invitations[profileId] === 'ACCEPTED';
  }

  function isPhotoBlurred(profileId: string) {
    if (invitations[profileId] === 'ACCEPTED') return false;
    return !shortlist.includes(profileId);
  }

  return (
    <main className="min-h-screen bg-stone-50 text-stone-900">
      <div className="mx-auto max-w-7xl px-6 py-8">
        {dataSourceNotice && (
          <div className="mb-4 rounded-lg border border-stone-200 bg-white px-4 py-2 text-xs text-stone-600">
            {isLoadingProfiles ? 'Syncing profiles...' : dataSourceNotice}
          </div>
        )}

        {/* Top Controls */}
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4 rounded-xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-end gap-4">
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                Active Seeker Profile
              </label>
              <select
                value={seeker?.id ?? ''}
                onChange={(e) => setSeekerId(e.target.value)}
                className="mt-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm font-medium"
              >
                {profiles.map((profile) => (
                  <option key={profile.id} value={profile.id}>
                    {profile.name} ({profile.astro.gender}, {profile.age} •{' '}
                    {profile.astro.subSect} / {profile.astro.gotra})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                Min Guna Threshold
              </label>
              <input
                type="number"
                min={0}
                max={36}
                step={0.5}
                value={ruleConfig.minGunaScore}
                onChange={(e) =>
                  setRuleConfig((prev) => ({
                    ...prev,
                    minGunaScore: Number(e.target.value) || 0,
                  }))
                }
                className="mt-1 w-28 rounded-lg border border-stone-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-stone-500">
                Manglik Preference
              </label>
              <select
                value={ruleConfig.manglikPreference}
                onChange={(e) =>
                  setRuleConfig((prev) => ({
                    ...prev,
                    manglikPreference: e.target
                      .value as MatchRuleConfig['manglikPreference'],
                  }))
                }
                className="mt-1 rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="ANY">Any</option>
                <option value="COMPATIBLE_ONLY">Compatible Only</option>
                <option value="STRICT_NON_MANGLIK">Strict Non-Manglik</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                checked={ruleConfig.excludeSameGotra}
                onChange={(e) =>
                  setRuleConfig((prev) => ({
                    ...prev,
                    excludeSameGotra: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-stone-300 text-amber-700"
              />
              Exclude Same Gotra
            </label>

            <label className="flex cursor-pointer items-center gap-2 pb-2 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                checked={onlyCompatible}
                onChange={(e) => setOnlyCompatible(e.target.checked)}
                className="h-4 w-4 rounded border-stone-300 text-amber-700"
              />
              Hide Rejected
            </label>
          </div>

          <Link
            href="/onboarding"
            className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-800"
          >
            + Add New Profile
          </Link>
        </div>

        {/* Main Workbench Grid */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Candidate List */}
          <section className="space-y-3 lg:col-span-5">
            <div className="flex items-center justify-between">
              <h1 className="text-lg font-bold text-stone-900">
                Match Workbench ({evaluations.length})
              </h1>
              <span className="text-xs text-stone-500">
                Shortlisted: {shortlist.length}
              </span>
            </div>

            {evaluations.length === 0 ? (
              <div className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-600">
                No opposite-gender candidates match the current filter. Try
                unchecking <strong>Hide Rejected</strong> or lowering the Guna
                threshold.
              </div>
            ) : (
              evaluations.map(({ candidate, result, verdict }) => {
                const isSelected = activeMatch?.candidate.id === candidate.id;
                const invStatus = invitations[candidate.id] ?? 'NONE';
                const blurred = isPhotoBlurred(candidate.id);

                return (
                  <button
                    key={candidate.id}
                    type="button"
                    onClick={() => setSelectedCandidateId(candidate.id)}
                    className={`w-full rounded-xl border p-4 text-left transition ${
                      isSelected
                        ? 'border-amber-700 bg-amber-50/50 shadow-sm'
                        : 'border-stone-200 bg-white hover:border-stone-300'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-stone-200 text-xs font-bold text-stone-700 ${
                            blurred ? 'blur-[2px] select-none' : ''
                          }`}
                        >
                          {candidate.name
                            .split(' ')
                            .map((part) => part[0])
                            .slice(0, 2)
                            .join('')}
                        </div>
                        <div>
                          <div className="font-semibold text-stone-900">
                            {candidate.name}
                          </div>
                          <div className="text-xs text-stone-600">
                            {candidate.age} yrs • {candidate.city} •{' '}
                            {candidate.astro.subSect}
                          </div>
                          <div className="mt-0.5 text-[11px] text-stone-500">
                            Gotra: {candidate.astro.gotra} •{' '}
                            {candidate.astro.nakshatra} (Pada{' '}
                            {candidate.astro.pada})
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <VerdictBadge verdict={verdict} />
                        <div className="mt-1 text-sm font-bold text-stone-900">
                          {result.breakdown.total} / 36
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                      {result.doshas.nadiDosha && (
                        <span className="rounded bg-rose-100 px-2 py-0.5 font-medium text-rose-800">
                          Nadi Dosha
                        </span>
                      )}
                      {result.doshas.bhakootDosha && (
                        <span className="rounded bg-rose-100 px-2 py-0.5 font-medium text-rose-800">
                          Bhakoot Dosha
                        </span>
                      )}
                      {result.doshas.manglikMismatch && (
                        <span className="rounded bg-amber-100 px-2 py-0.5 font-medium text-amber-800">
                          Manglik Mismatch
                        </span>
                      )}
                      {shortlist.includes(candidate.id) && (
                        <span className="rounded bg-amber-100 px-2 py-0.5 font-medium text-amber-900">
                          Shortlisted
                        </span>
                      )}
                      {invStatus !== 'NONE' && (
                        <span className="rounded bg-stone-100 px-2 py-0.5 font-medium text-stone-700">
                          Invite: {invStatus}
                        </span>
                      )}
                      <span className="text-stone-400">
                        {blurred ? 'Photo blurred' : 'Photo clear'}
                      </span>
                    </div>
                  </button>
                );
              })
            )}
          </section>

          {/* Detailed Evaluation & Privacy Gate */}
          <section className="lg:col-span-7">
            {activeMatch ? (
              <div className="space-y-5 rounded-xl border border-stone-200 bg-white p-6 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-stone-100 pb-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl font-bold text-stone-900">
                        {activeMatch.candidate.name}
                      </h2>
                      <VerdictBadge verdict={activeMatch.verdict} />
                    </div>
                    <p className="mt-1 text-sm text-stone-600">
                      {activeMatch.candidate.education} •{' '}
                      {activeMatch.candidate.profession} •{' '}
                      {activeMatch.candidate.city}
                    </p>
                    <p className="mt-1 text-xs text-stone-500">
                      Manglik: {activeMatch.candidate.astro.manglikStatus} •
                      Rashi: {activeMatch.candidate.astro.rashi} • Nakshatra:{' '}
                      {activeMatch.candidate.astro.nakshatra} (Pada{' '}
                      {activeMatch.candidate.astro.pada})
                    </p>
                  </div>

                  <div className="text-right">
                    <div className="text-xs font-semibold uppercase text-stone-500">
                      Ashtakoota Score
                    </div>
                    <div className="text-2xl font-bold text-amber-800">
                      {activeMatch.result.breakdown.total} / 36
                    </div>
                  </div>
                </div>

                <p className="text-sm leading-relaxed text-stone-700">
                  {activeMatch.candidate.bio}
                </p>

                {/* Privacy Gate: Shortlist + Invitation -> Contact Unlock */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-stone-50 p-4">
                  <div className="text-xs text-stone-600">
                    {isContactUnlocked(activeMatch.candidate.id) ? (
                      <span className="font-semibold text-emerald-800">
                        Mutual acceptance complete — family contact details are
                        unlocked.
                      </span>
                    ) : (
                      <span>
                        Contact details and full photos remain gated until
                        mutual acceptance.
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => toggleShortlist(activeMatch.candidate.id)}
                      className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-100"
                    >
                      {shortlist.includes(activeMatch.candidate.id)
                        ? 'Shortlisted ✓'
                        : 'Shortlist'}
                    </button>

                    <button
                      type="button"
                      onClick={() => advanceInvitation(activeMatch.candidate.id)}
                      disabled={
                        invitations[activeMatch.candidate.id] === 'ACCEPTED'
                      }
                      className="rounded-lg bg-amber-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-amber-800 disabled:bg-emerald-700"
                    >
                      {invitations[activeMatch.candidate.id] === 'ACCEPTED'
                        ? 'Accepted (Unlocked)'
                        : invitations[activeMatch.candidate.id] === 'INVITED'
                          ? 'Simulate Mutual Accept'
                          : 'Send Invitation'}
                    </button>
                  </div>
                </div>

                {/* Kuta Breakdown */}
                <div>
                  <h3 className="mb-2.5 text-sm font-semibold text-stone-900">
                    Ashtakoota Breakdown
                  </h3>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {KUTA_ITEMS.map(({ key, label, maxScore }) => (
                      <div
                        key={key}
                        className="rounded-lg border border-stone-200 bg-stone-50 p-3"
                      >
                        <div className="text-[11px] font-semibold text-stone-500">
                          {label}
                        </div>
                        <div className="mt-1 text-base font-bold text-stone-900">
                          {activeMatch.result.breakdown[key]}{' '}
                          <span className="text-xs font-normal text-stone-500">
                            / {maxScore}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Rule Audit Log */}
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-stone-900">
                    Rule &amp; Exception Audit Log
                  </h3>
                  <ul className="space-y-1.5 text-xs">
                    {activeMatch.result.auditLog.map(
                      (item: RuleAuditItem, idx: number) => (
                        <li
                          key={`${item.rule}-${idx}`}
                          className={`rounded-lg border px-3 py-2 ${
                            item.passed
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                              : 'border-rose-200 bg-rose-50 text-rose-900'
                          }`}
                        >
                          <span className="font-semibold">
                            [{item.passed ? 'PASS' : 'FAIL'}] {item.rule}:
                          </span>{' '}
                          {item.reason}
                          {item.exceptionApplied && (
                            <span className="ml-2 rounded bg-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                              Exception Applied
                            </span>
                          )}
                        </li>
                      )
                    )}
                  </ul>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-stone-200 bg-white p-6 text-sm text-stone-600">
                Select a candidate to inspect Kundali scoring and audit details.
              </div>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}