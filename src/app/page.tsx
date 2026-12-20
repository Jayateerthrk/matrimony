import Link from 'next/link';

const WORKFLOW_STEPS = [
  {
    step: '1',
    title: 'Register & Activate',
    description:
      'Create your profile with basic details, creator role (Self, Parent, or Sibling), and contact verification.',
  },
  {
    step: '2',
    title: 'Complete Profile & Kundali',
    description:
      'Add sub-sect, Gotra, education, profession, photos, and birth details or manual Rashi/Nakshatra/Pada.',
  },
  {
    step: '3',
    title: 'View Compatible Matches',
    description:
      'Run deterministic Ashtakoota scoring with Gotra separation, dosha exceptions, and Manglik rules.',
  },
  {
    step: '4',
    title: 'Send & Receive Invitations',
    description:
      'Shortlist profiles with full rule audit logs and send match invitations privately within the portal.',
  },
  {
    step: '5',
    title: 'Mutual Acceptance',
    description:
      'Contact details and unblurred photos unlock only after both families mutually accept the proposal.',
  },
];

const BENEFITS = [
  {
    title: 'Verified & Fresh Profiles',
    detail:
      'Profiles require contact verification and stay active on an activity cycle so stale listings are filtered out.',
  },
  {
    title: 'Deterministic Kundali Matching',
    detail:
      'Transparent 36-point Ashtakoota breakdown with configurable Sagotra exclusion, Guna thresholds, and dosha exceptions.',
  },
  {
    title: 'Privacy-First Controls',
    detail:
      'Gotra, birth details, phone numbers, and photos remain protected until mutual acceptance.',
  },
  {
    title: 'Family-Friendly Audit Logs',
    detail:
      'Every match card shows exactly which rules passed, failed, or triggered a classical Vedic exception.',
  },
];

export default function OverviewPage() {
  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      {/* Hero Section */}
      <section className="border-b border-stone-200 bg-gradient-to-b from-amber-50/70 to-white">
        <div className="mx-auto max-w-6xl px-6 py-16 text-center sm:py-20">
          <p className="inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-800">
            Community Matrimony Platform
          </p>
          <h1 className="mx-auto mt-4 max-w-3xl text-3xl font-bold tracking-tight text-stone-900 sm:text-5xl">
            Trusted Brahmin Matrimony with Transparent Kundali Matching
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base text-stone-600 sm:text-lg">
            Register profiles, configure family compatibility rules, and evaluate Ashtakoota
            matches with clear audit logs and privacy controls.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <Link
              href="/onboarding"
              className="rounded-lg bg-amber-700 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-amber-800"
            >
              Register Profile
            </Link>
            <Link
              href="/"
              className="rounded-lg border border-stone-300 bg-white px-6 py-3 text-sm font-semibold text-stone-800 hover:bg-stone-50"
            >
              Open Match Workbench
            </Link>
          </div>
        </div>
      </section>

      {/* 5-Step Workflow */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-6 py-16">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-stone-900">How It Works</h2>
          <p className="mt-2 text-sm text-stone-600">
            A structured five-step process designed for individuals and families.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {WORKFLOW_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-xl border border-stone-200 bg-white p-5 shadow-sm"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-700 text-sm font-bold text-white">
                {item.step}
              </span>
              <h3 className="mt-4 text-sm font-semibold text-stone-900">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-stone-600">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Benefits Strip */}
      <section
        id="benefits"
        className="border-t border-stone-200 bg-white py-16"
      >
        <div className="mx-auto max-w-6xl px-6">
          <div className="text-center">
            <h2 className="text-2xl font-bold text-stone-900">Why Use This Portal</h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2">
            {BENEFITS.map((benefit) => (
              <div
                key={benefit.title}
                className="rounded-xl border border-stone-200 bg-stone-50 p-5"
              >
                <h3 className="text-base font-semibold text-stone-900">
                  {benefit.title}
                </h3>
                <p className="mt-1.5 text-sm text-stone-600">{benefit.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-stone-200 bg-stone-100 py-8 text-center text-xs text-stone-500">
        Brahmin Matrimony MVP • Local Development Build
      </footer>
    </div>
  );
}