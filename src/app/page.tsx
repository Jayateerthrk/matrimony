import Link from 'next/link';

const COMMUNITIES = [
  {
    name: 'Madhwa',
    subtitle: 'Traditional & modern families across Karnataka & beyond',
    href: '/matches?sub_sect=MADHWA',
  },
  {
    name: 'Smartha',
    subtitle: 'Profiles with Gotra, Rashi & Nakshatra details',
    href: '/matches?sub_sect=SMARTHA',
  },
  {
    name: 'Sri Vaishnava',
    subtitle: 'Thoughtful matches rooted in shared values & culture',
    href: '/matches?sub_sect=SRI_VAISHNAVA',
  },
];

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
    <div className="min-h-screen bg-[#FFFDF9] text-slate-900">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-slate-200 bg-gradient-to-b from-[#EFF6FF] via-[#F8FAFC] to-[#FFFDF9]">
        <div className="mx-auto max-w-6xl px-6 py-16 lg:py-20">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#1E3A5F]/15 bg-white px-3.5 py-1 text-xs font-semibold uppercase tracking-wider text-[#1E3A5F] shadow-sm">
                <span className="h-2 w-2 rounded-full bg-[#D97706]" />
                Community Matrimony Platform
              </div>

              <h1 className="mt-5 font-serif text-4xl font-semibold leading-tight tracking-tight text-[#0F2942] sm:text-5xl">
                Trusted Brahmin Matrimony with Transparent Kundali Matching
              </h1>

              <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
                Register profiles, configure family compatibility rules, and evaluate
                Ashtakoota matches with clear audit logs and privacy controls.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <Link
                  href="/onboarding"
                  className="inline-flex items-center justify-center rounded-xl bg-[#D97706] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all hover:bg-[#B45309] hover:shadow"
                >
                  Register Profile
                </Link>
                <Link
                  href="/matches"
                  className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-[#1E3A5F] transition-colors hover:border-[#1E3A5F]/40 hover:bg-slate-50"
                >
                  Open Match Workbench
                </Link>
                <Link
                  href="/login"
                  className="text-sm font-semibold text-[#1E3A5F] underline-offset-4 hover:text-[#D97706] hover:underline"
                >
                  Sign In
                </Link>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-lg shadow-slate-200/60">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div>
                    <h2 className="font-serif text-lg font-semibold text-[#0F2942]">
                      Governance &amp; Kundali Engine
                    </h2>
                    <p className="text-xs text-slate-500">
                      Self, Parent &amp; Sibling onboarding
                    </p>
                  </div>
                  <span className="rounded-full bg-[#EFF6FF] px-3 py-1 text-xs font-semibold text-[#1E3A5F]">
                    36-Pt Ashtakoota
                  </span>
                </div>

                <dl className="mt-5 space-y-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Sub-sects
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-slate-900">
                      Madhwa · Smartha · Sri Vaishnava
                    </dd>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                      Rule Transparency
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-slate-900">
                      Gotra Separation · Dosha Exceptions · Manglik Rules
                    </dd>
                  </div>
                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5">
                    <dt className="text-[11px] font-medium uppercase tracking-wider text-amber-800">
                      Contact Unlock
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-amber-900">
                      Mutual acceptance + ₹100 membership unlock
                    </dd>
                  </div>
                </dl>

                <Link
                  href="/profile"
                  className="mt-6 flex w-full items-center justify-center rounded-xl bg-[#1E3A5F] px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#0F2942]"
                >
                  Go to My Profile →
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Community Tiles */}
      <section className="mx-auto max-w-6xl px-6 pt-14 pb-4">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <h2 className="font-serif text-2xl font-semibold text-[#0F2942]">
              Browse by Sub-Sect
            </h2>
            <p className="text-sm text-slate-600">
              Jump straight into filtered profiles in the match workbench.
            </p>
          </div>
          <Link
            href="/matches"
            className="text-sm font-semibold text-[#1E3A5F] hover:text-[#D97706]"
          >
            All matches →
          </Link>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-3">
          {COMMUNITIES.map((item) => (
            <Link
              key={item.name}
              href={item.href}
              className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:border-[#1E3A5F]/35 hover:shadow-md"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#EFF6FF] font-serif text-base font-semibold text-[#1E3A5F] transition-colors group-hover:bg-[#1E3A5F] group-hover:text-white">
                {item.name[0]}
              </div>
              <h3 className="mt-3.5 font-serif text-lg font-semibold text-[#0F2942]">
                {item.name}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-slate-600">
                {item.subtitle}
              </p>
              <span className="mt-3 inline-flex items-center text-xs font-semibold text-[#D97706]">
                Browse {item.name} →
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 5-Step Workflow */}
      <section id="how-it-works" className="mx-auto max-w-6xl px-6 py-16">
        <div className="text-center">
          <h2 className="font-serif text-2xl font-semibold text-[#0F2942] sm:text-3xl">
            How It Works
          </h2>
          <p className="mt-2 text-sm text-slate-600">
            A structured five-step process designed for individuals and families.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {WORKFLOW_STEPS.map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-shadow hover:shadow-md"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1E3A5F] text-sm font-bold text-white">
                {item.step}
              </span>
              <h3 className="mt-4 font-serif text-sm font-semibold text-[#0F2942]">
                {item.title}
              </h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Benefits Strip */}
      <section
        id="benefits"
        className="border-t border-slate-200 bg-white py-16"
      >
        <div className="mx-auto max-w-6xl px-6">
          <div className="text-center">
            <h2 className="font-serif text-2xl font-semibold text-[#0F2942] sm:text-3xl">
              Why Use This Portal
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2">
            {BENEFITS.map((benefit) => (
              <div
                key={benefit.title}
                className="rounded-2xl border border-slate-200 bg-[#F8FAFC] p-6 shadow-sm"
              >
                <div className="h-1 w-10 rounded-full bg-[#D97706]" />
                <h3 className="mt-3 font-serif text-base font-semibold text-[#0F2942]">
                  {benefit.title}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                  {benefit.detail}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-[#0F2942] py-8 text-center text-xs text-slate-300">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6">
          <div className="flex flex-wrap items-center justify-center gap-3 sm:justify-start">
            <span>Brahmin Matrimony · Governance &amp; Kundali Portal</span>
            <span className="hidden text-slate-500 sm:inline">•</span>
            <a
              href="tel:+919901077522"
              className="font-medium text-amber-300 hover:underline"
            >
              Contact: +91 99010 77522
            </a>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5">
            <Link href="/onboarding" className="hover:text-amber-300">
              Onboarding
            </Link>
            <Link href="/matches" className="hover:text-amber-300">
              Matches
            </Link>
            <Link href="/profile" className="hover:text-amber-300">
              Profile
            </Link>
            <Link href="/forgot-password" className="hover:text-amber-300">
              Reset Password
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}