import { useState } from 'react';
import { ArrowRight, BookOpenCheck, Compass, Globe2, GraduationCap, ShieldCheck } from 'lucide-react';
import { SUPPORTED_LANGUAGES, t } from '../lib/i18n.ts';

interface LandingViewProps {
  language: string;
  onLanguageChange: (lang: string) => void;
  onSignIn: () => Promise<void>;
  onOpenDemoPreview: () => void;
  loadingAuth: boolean;
  authError: string | null;
}

export function LandingView({
  language,
  onLanguageChange,
  onSignIn,
  onOpenDemoPreview,
  loadingAuth,
  authError,
}: LandingViewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-[#F6F8FA] text-[#0F172A] flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a href="#top" className="text-xl font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0 font-display">
            CareerIQ
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600">
            <a href="#capabilities" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">Capabilities</a>
            <a href="#class12" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">Class 12 Guide</a>
            <a href="#methodology" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">Methodology</a>
            <a href="#institutions" className="hover:text-[#0F172A] transition-colors whitespace-nowrap shrink-0">Institutions</a>
          </nav>

          <button
            onClick={onSignIn}
            disabled={loadingAuth}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 disabled:opacity-60 cursor-pointer"
          >
            {loadingAuth ? 'Signing in...' : t(language, 'signInGoogle')}
          </button>
        </div>
      </header>

      <main id="top" className="flex-1">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 py-14 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="flex items-center gap-3 text-xs font-medium text-slate-500 mb-4">
                <span>Multilingual Career Intelligence</span>
                <span aria-hidden="true">·</span>
                <span>Class 12 to Experienced Professionals</span>
              </div>

              <h1 className="text-4xl lg:text-[52px] font-bold tracking-tight leading-[1.1] text-[#0F172A] mb-6">
                Evidence-based career clarity beyond degrees and guesswork
              </h1>

              <p className="text-base lg:text-lg text-slate-600 leading-relaxed mb-8 max-w-xl">
                Evaluate actual subject knowledge depth, aptitude, non-clinical personality dimensions, verified skills, and career preferences. Compare against real job roles and Class 12 degree pathways with transparent scoring.
              </p>

              {authError && (
                <div className="mb-6 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
                  {authError}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-4 mb-8">
                <button
                  onClick={onSignIn}
                  disabled={loadingAuth}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t(language, 'signInGoogle')}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  onClick={onOpenDemoPreview}
                  className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold text-[#0F172A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t(language, 'previewSample')}</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-sm text-slate-600">
                <Globe2 className="w-4 h-4 text-slate-400 shrink-0" />
                <label htmlFor="landing-lang" className="text-xs font-medium text-slate-500">Language</label>
                <select
                  id="landing-lang"
                  value={language}
                  onChange={(e) => onLanguageChange(e.target.value)}
                  className="text-xs font-medium text-[#0F172A] bg-white border border-slate-300 rounded-md px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-[#1E3A8A]"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.nativeLabel} ({l.label})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-72 sm:h-96 lg:h-full min-h-[340px] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                {!imgFailed ? (
                  <img
                    src="/src/assets/images/hero_career_studio_1798709175059.jpg"
                    alt="Modern CareerIQ career guidance studio interior"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-gradient-to-br from-slate-200 via-slate-100 to-blue-50 flex items-center justify-center p-8 text-center">
                    <div>
                      <Compass className="w-10 h-10 text-[#1E3A8A] mx-auto mb-3" />
                      <p className="font-display font-semibold text-slate-900">CareerIQ Advisory Studio</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Full-width 4-column metric/framework strip */}
          <div className="mt-12 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-slate-200 pt-8">
            <div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">6 Languages</div>
              <div className="text-xs text-slate-500 mt-1">English · தமிழ் · हिन्दी · తెలుగు · മലയാളം · ಕನ್ನಡ</div>
            </div>
            <div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">7 Factors</div>
              <div className="text-xs text-slate-500 mt-1">Transparent weighted compatibility model</div>
            </div>
            <div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">18 Degrees</div>
              <div className="text-xs text-slate-500 mt-1">Class 12 eligibility & suitability catalogue</div>
            </div>
            <div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A]">14+ Roles</div>
              <div className="text-xs text-slate-500 mt-1">Structured across Core Eng, IT, Finance & Govt</div>
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section id="capabilities" className="bg-white border-y border-slate-200 py-16">
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl mb-12">
              <p className="text-xs font-medium text-[#1E3A8A] mb-2">Assessment Architecture</p>
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0F172A]">
                Built like an intelligent counsellor, not a static quiz
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
              <div className="p-6 rounded-xl border border-slate-200 bg-[#F6F8FA]">
                <BookOpenCheck className="w-5 h-5 text-[#1E3A8A] mb-4" />
                <h3 className="font-display font-semibold text-base text-[#0F172A] mb-2">
                  Adaptive Subject Depth Exam
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Never assumes knowledge from a degree title. Progresses from fundamentals to practical and industry scenarios, grading descriptive answers against explicit marking rubrics.
                </p>
              </div>
              <div className="p-6 rounded-xl border border-slate-200 bg-[#F6F8FA]">
                <Compass className="w-5 h-5 text-[#1E3A8A] mb-4" />
                <h3 className="font-display font-semibold text-base text-[#0F172A] mb-2">
                  Transparent Job Compatibility
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Separates qualification eligibility from measured competence. Missing dimensions display as Unknown rather than zero, with confidence coverage shown next to every score.
                </p>
              </div>
              <div className="p-6 rounded-xl border border-slate-200 bg-[#F6F8FA]">
                <ShieldCheck className="w-5 h-5 text-[#1E3A8A] mb-4" />
                <h3 className="font-display font-semibold text-base text-[#0F172A] mb-2">
                  Ethical &amp; Non-Clinical Guardrails
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Personality assessments are strictly advisory and never reject candidates. Explicit consent is required before document parsing, and users retain full account deletion control.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Class 12 Highlight */}
        <section id="class12" className="max-w-7xl mx-auto px-6 py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 text-xs font-medium text-[#1E3A8A] mb-3">
                <GraduationCap className="w-4 h-4" />
                <span>School-to-Career Pathway Module</span>
              </div>
              <h2 className="text-2xl lg:text-3xl font-bold tracking-tight text-[#0F172A] mb-4">
                Class 12 to Undergraduate Degree &amp; Career Planning
              </h2>
              <p className="text-sm lg:text-base text-slate-600 leading-relaxed mb-6 max-w-2xl">
                Supports PCM, PCB, PCMB, Commerce, Arts &amp; Humanities, and Vocational streams. Independently checks verified admission eligibility, entrance examinations (JEE, NEET, CUET, CLAT), side-by-side degree comparisons, and 7-stage career roadmaps for employment, higher studies, government service, research, entrepreneurship, or global study.
              </p>
              <button
                onClick={onOpenDemoPreview}
                className="inline-flex items-center gap-2 text-sm font-semibold text-[#1E3A8A] hover:text-[#1E40AF] cursor-pointer"
              >
                <span>Inspect sample Class 12 &amp; graduate report</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
            <div id="methodology" className="lg:col-span-5 p-6 rounded-xl bg-white border border-slate-200">
              <h3 className="font-display font-semibold text-sm text-[#0F172A] mb-4">
                Initial Job Compatibility Weights
              </h3>
              <dl className="space-y-2.5 text-sm">
                {[
                  ['Subject Knowledge Depth', '20%'],
                  ['Technical & Professional Skills', '20%'],
                  ['Educational Qualification', '15%'],
                  ['Career Interest & Preference', '15%'],
                  ['Aptitude & Reasoning', '10%'],
                  ['Personality & Work-Style (Advisory)', '10%'],
                  ['Experience & Practical Exposure', '10%'],
                ].map(([label, val]) => (
                  <div key={label} className="flex items-center justify-between border-b border-slate-100 pb-2 last:border-b-0 last:pb-0">
                    <dt className="text-slate-600">{label}</dt>
                    <dd className="font-mono tabular-nums font-medium text-[#0F172A]">{val}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>
        </section>

        {/* Institutions Strip */}
        <section id="institutions" className="bg-white border-t border-slate-200 py-12">
          <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                Multi-Tenant Institutional Readiness
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Role-based dashboards for Super Administrators, Institution Admins, Placement Officers, and Career Counsellors with department-level analytics and privacy isolation.
              </p>
            </div>
            <button
              onClick={onSignIn}
              className="px-4 py-2.5 text-sm font-semibold text-white bg-[#0F172A] hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Open Platform Workspace
            </button>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-[#F6F8FA] py-6">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-500">
          <span>CareerIQ · AI Career Intelligence &amp; Guidance Platform</span>
          <span>{t(language, 'disclaimer')}</span>
        </div>
      </footer>
    </div>
  );
}
