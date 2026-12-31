import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  BookOpenCheck,
  Briefcase,
  Building2,
  Compass,
  FileText,
  Globe2,
  GraduationCap,
  LayoutDashboard,
  Lightbulb,
  LogOut,
  Map,
  Menu,
  ShieldCheck,
  SlidersHorizontal,
  User as UserIcon,
  Wrench,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import { SUPPORTED_LANGUAGES, t } from './lib/i18n.ts';
import type { DashboardPayload, InstitutionItem } from './types.ts';
import { LandingView } from './components/LandingView.tsx';
import { OverviewPanel, ProfilePanel } from './components/OverviewAndProfile.tsx';
import {
  AptitudePanel,
  KnowledgePanel,
  PersonalityPanel,
  PreferencesPanel,
  SkillsPanel,
} from './components/AssessmentsPanel.tsx';
import {
  CareersPanel,
  CompatibilityPanel,
  ReportPanel,
  RoadmapPanel,
} from './components/MatchingAndRoadmap.tsx';
import { Class12Panel, InstitutionsPanel } from './components/Class12AndInstitutions.tsx';
import { AdminConsole } from './components/AdminConsole.tsx';

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [isPreview, setIsPreview] = useState(false);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [institutions, setInstitutions] = useState<InstitutionItem[]>([]);
  const [adminClaimAvailable, setAdminClaimAvailable] = useState(false);
  const [language, setLanguage] = useState('en');
  const [activeTab, setActiveTab] = useState('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [loadingDash, setLoadingDash] = useState(false);
  const [cloning, setCloning] = useState(false);
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);

  const notify = (msg: string, isError = false) => {
    setToast({ msg, isError });
    window.setTimeout(() => setToast(null), 4500);
  };

  const fetchAuthenticatedDashboard = async () => {
    setLoadingDash(true);
    try {
      const [meRes, dashRes, instRes] = await Promise.all([
        authFetch('/api/me'),
        authFetch('/api/candidate/dashboard'),
        fetch('/api/institutions'),
      ]);
      const meData = await meRes.json();
      const dashData = await dashRes.json();
      const instData = await instRes.json();
      if (!dashRes.ok) throw new Error(dashData.error || 'Failed to load workspace');
      setDashboard(dashData.dashboard);
      setAdminClaimAvailable(Boolean(meData.adminClaimAvailable));
      if (meData.user?.preferredLanguage) setLanguage(meData.user.preferredLanguage);
      setInstitutions(instData.institutions || []);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load dashboard data', true);
    } finally {
      setLoadingDash(false);
    }
  };

  const openDemoPreview = async () => {
    setLoadingDash(true);
    try {
      const res = await fetch('/api/public/demo-overview');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to load sample report');
      setDashboard(data.dashboard);
      setInstitutions(data.institutions || []);
      setIsPreview(true);
      setActiveTab('overview');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load sample preview', true);
    } finally {
      setLoadingDash(false);
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      setAuthReady(true);
      if (u) {
        setIsPreview(false);
        await fetchAuthenticatedDashboard();
      } else if (!isPreview) {
        setDashboard(null);
      }
    });
    return () => unsub();
  }, []);

  const handleSignIn = async () => {
    setAuthError(null);
    setLoadingAuth(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or failed. Please try again.');
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleSignOut = async () => {
    if (isPreview) {
      setIsPreview(false);
      setDashboard(null);
      return;
    }
    await logOut();
    setDashboard(null);
    setActiveTab('overview');
  };

  const handleLanguageChange = async (lang: string) => {
    setLanguage(lang);
    if (firebaseUser && !isPreview) {
      try {
        await authFetch('/api/me/preferences', {
          method: 'PUT',
          body: JSON.stringify({ preferredLanguage: lang }),
        });
      } catch {
        // non-blocking
      }
    }
  };

  const handleCloneSample = async () => {
    setCloning(true);
    try {
      const res = await authFetch('/api/me/clone-sample', { method: 'POST' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setDashboard(d.dashboard);
      notify('Sample assessment profile loaded into your account. Explore any module freely.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load sample', true);
    } finally {
      setCloning(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F6F8FA] flex items-center justify-center text-sm text-slate-600">
        Loading CareerIQ...
      </div>
    );
  }

  if (!firebaseUser && !isPreview) {
    return (
      <LandingView
        language={language}
        onLanguageChange={handleLanguageChange}
        onSignIn={handleSignIn}
        onOpenDemoPreview={openDemoPreview}
        loadingAuth={loadingAuth}
        authError={authError}
      />
    );
  }

  const navItems = [
    { id: 'overview', label: t(language, 'overview'), icon: LayoutDashboard },
    { id: 'profile', label: t(language, 'profile'), icon: UserIcon },
    { id: 'class12', label: t(language, 'class12'), icon: GraduationCap },
    { id: 'personality', label: t(language, 'personality'), icon: Compass },
    { id: 'knowledge', label: t(language, 'knowledge'), icon: BookOpenCheck },
    { id: 'aptitude', label: t(language, 'aptitude'), icon: Lightbulb },
    { id: 'skills', label: t(language, 'skills'), icon: Wrench },
    { id: 'preferences', label: t(language, 'preferences'), icon: SlidersHorizontal },
    { id: 'compatibility', label: t(language, 'compatibility'), icon: Briefcase },
    { id: 'careers', label: t(language, 'careers'), icon: Compass },
    { id: 'roadmap', label: t(language, 'roadmap'), icon: Map },
    { id: 'report', label: t(language, 'report'), icon: FileText },
    { id: 'institutions', label: t(language, 'institutions'), icon: Building2 },
    { id: 'admin', label: t(language, 'admin'), icon: ShieldCheck },
    { id: 'privacy', label: t(language, 'privacy'), icon: ShieldCheck },
  ];

  const renderContent = () => {
    if (loadingDash && !dashboard) {
      return (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-sm text-slate-500">
          Loading assessment workspace...
        </div>
      );
    }
    if (!dashboard) return null;

    const shared = {
      dashboard,
      isPreview,
      language,
      onRefresh: fetchAuthenticatedDashboard,
      onNotify: notify,
    };

    switch (activeTab) {
      case 'overview':
        return (
          <OverviewPanel
            dashboard={dashboard}
            isPreview={isPreview}
            onNavigate={setActiveTab}
            onCloneSample={handleCloneSample}
            cloning={cloning}
          />
        );
      case 'profile':
      case 'education':
        return <ProfilePanel {...shared} />;
      case 'class12':
        return <Class12Panel {...shared} />;
      case 'personality':
        return <PersonalityPanel {...shared} />;
      case 'knowledge':
        return <KnowledgePanel {...shared} />;
      case 'aptitude':
        return <AptitudePanel {...shared} />;
      case 'skills':
        return <SkillsPanel {...shared} />;
      case 'preferences':
        return <PreferencesPanel {...shared} />;
      case 'compatibility':
        return <CompatibilityPanel {...shared} />;
      case 'careers':
        return <CareersPanel {...shared} />;
      case 'roadmap':
        return <RoadmapPanel {...shared} />;
      case 'report':
        return <ReportPanel {...shared} />;
      case 'institutions':
        return <InstitutionsPanel institutions={institutions} />;
      case 'admin':
        return isPreview ? (
          <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-600">
            Sign in with Google to access the role-based Admin &amp; Institutional Analytics Console.
          </div>
        ) : (
          <AdminConsole
            role={dashboard.user.role}
            adminClaimAvailable={adminClaimAvailable}
            onClaimed={fetchAuthenticatedDashboard}
            onNotify={notify}
          />
        );
      case 'privacy':
        return (
          <PrivacyPanel
            dashboard={dashboard}
            isPreview={isPreview}
            onRefresh={fetchAuthenticatedDashboard}
            onSignedOut={handleSignOut}
            onNotify={notify}
          />
        );
      default:
        return <OverviewPanel dashboard={dashboard} isPreview={isPreview} onNavigate={setActiveTab} onCloneSample={handleCloneSample} cloning={cloning} />;
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F8FA] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200 z-20">
        <div className="h-16 px-6 flex items-center border-b border-slate-200">
          <button onClick={() => setActiveTab('overview')} className="text-lg font-bold tracking-tight text-[#0F172A] font-display cursor-pointer">
            CareerIQ
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id || (activeTab === 'education' && item.id === 'profile');
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap truncate ${active ? 'bg-blue-50 text-[#1E3A8A]' : 'text-slate-600 hover:bg-slate-50 hover:text-[#0F172A]'}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 space-y-3">
          {dashboard && (
            <div className="text-xs text-slate-600">
              <div className="flex justify-between mb-1">
                <span>{t(language, 'completion')}</span>
                <span className="font-mono tabular-nums font-semibold text-[#0F172A]">{dashboard.completionPercentage}%</span>
              </div>
              <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-[#1E3A8A]" style={{ width: `${dashboard.completionPercentage}%` }} />
              </div>
            </div>
          )}
          <button onClick={handleSignOut} className="w-full flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors cursor-pointer">
            <LogOut className="w-4 h-4" />
            <span>{isPreview ? 'Exit Preview' : t(language, 'signOut')}</span>
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/40" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 bg-white h-full flex flex-col border-r border-slate-200 z-10">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200">
              <span className="font-bold font-display text-[#0F172A]">CareerIQ</span>
              <button onClick={() => setMobileMenuOpen(false)} className="p-1 text-slate-500">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => { setActiveTab(item.id); setMobileMenuOpen(false); }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-xs font-medium rounded-lg ${activeTab === item.id ? 'bg-blue-50 text-[#1E3A8A]' : 'text-slate-600'}`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        <header className="sticky top-0 z-10 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-2 text-slate-600 rounded-lg hover:bg-slate-100">
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm font-medium text-slate-500 truncate">
              CareerIQ / <span className="text-[#0F172A] font-semibold">{navItems.find((n) => n.id === activeTab)?.label || 'Overview'}</span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="flex items-center gap-1.5">
              <Globe2 className="w-4 h-4 text-slate-400 hidden sm:block" />
              <select
                value={language}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="text-xs font-medium text-[#0F172A] border border-slate-300 rounded-md px-2 py-1.5 bg-white"
              >
                {SUPPORTED_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>{l.nativeLabel}</option>
                ))}
              </select>
            </div>
            {isPreview && (
              <button onClick={handleSignIn} className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg whitespace-nowrap shrink-0 cursor-pointer">
                {t(language, 'signInGoogle')}
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
          {toast && (
            <div className={`mb-5 px-4 py-3 rounded-lg text-sm border ${toast.isError ? 'bg-red-50 border-red-200 text-red-800' : 'bg-emerald-50 border-emerald-200 text-emerald-900'}`}>
              {toast.msg}
            </div>
          )}
          {renderContent()}
        </main>

        <footer className="px-4 lg:px-8 py-4 border-t border-slate-200 text-[11px] text-slate-500 bg-white/70">
          {t(language, 'disclaimer')}
        </footer>
      </div>
    </div>
  );
}

function PrivacyPanel({
  dashboard,
  isPreview,
  onRefresh,
  onSignedOut,
  onNotify,
}: {
  dashboard: DashboardPayload;
  isPreview: boolean;
  onRefresh: () => Promise<void>;
  onSignedOut: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}) {
  const [consent, setConsent] = useState(dashboard.user.consentGiven);
  const [parentConsent, setParentConsent] = useState(Boolean(dashboard.user.parentViewConsent));
  const [confirmDelete, setConfirmDelete] = useState(false);

  const saveConsent = async () => {
    if (isPreview) return;
    try {
      const res = await authFetch('/api/me/preferences', {
        method: 'PUT',
        body: JSON.stringify({ consentGiven: consent, parentViewConsent: parentConsent }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      await onRefresh();
      onNotify('Consent and privacy preferences updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update consent', true);
    }
  };

  const handleDelete = async () => {
    if (isPreview) return;
    try {
      const res = await authFetch('/api/me/account', { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      onNotify('Account and associated assessment records deleted.');
      await onSignedOut();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete account', true);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-[#0F172A]">Consent, Ethics &amp; Data Privacy</h1>
        <p className="text-xs text-slate-500 mt-0.5">Aligned with transparent consent and DPDP data retention controls</p>
      </div>

      <div className="space-y-4 text-sm text-slate-700">
        <label className="flex items-start gap-3 p-4 rounded-lg border border-slate-200 bg-[#F6F8FA] cursor-pointer">
          <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1" disabled={isPreview} />
          <div>
            <div className="font-semibold text-[#0F172A]">Assessment &amp; Resume Processing Consent</div>
            <p className="text-xs text-slate-600 mt-0.5">
              I consent to CareerIQ processing my uploaded resumes, academic details, and responses strictly for generating exploratory career guidance reports. Extracted profile data is never saved without my review.
            </p>
          </div>
        </label>

        <label className="flex items-start gap-3 p-4 rounded-lg border border-slate-200 bg-[#F6F8FA] cursor-pointer">
          <input type="checkbox" checked={parentConsent} onChange={(e) => setParentConsent(e.target.checked)} className="mt-1" disabled={isPreview} />
          <div>
            <div className="font-semibold text-[#0F172A]">Optional Parent / Guardian Read-Only Access (Class 12 Students)</div>
            <p className="text-xs text-slate-600 mt-0.5">
              Allows a designated guardian to review degree options and roadmaps without controlling or altering assessment results.
            </p>
          </div>
        </label>

        {!isPreview && (
          <button onClick={saveConsent} className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer">
            Save Consent Settings
          </button>
        )}
      </div>

      {!isPreview && (
        <div className="pt-6 border-t border-slate-200 space-y-3">
          <h2 className="text-sm font-semibold text-[#B91C1C]">Delete Account &amp; All Assessment Data</h2>
          <p className="text-xs text-slate-600">
            Permanently deletes your profile, documents, assessment responses, compatibility scores, and generated roadmaps from PostgreSQL.
          </p>
          {!confirmDelete ? (
            <button onClick={() => setConfirmDelete(true)} className="px-4 py-2 text-xs font-semibold text-[#B91C1C] border border-red-200 bg-red-50 rounded-lg cursor-pointer">
              Request Account Deletion
            </button>
          ) : (
            <div className="flex items-center gap-3">
              <button onClick={handleDelete} className="px-4 py-2 text-xs font-semibold text-white bg-[#B91C1C] rounded-lg cursor-pointer">
                Confirm Permanent Deletion
              </button>
              <button onClick={() => setConfirmDelete(false)} className="px-4 py-2 text-xs font-medium text-slate-600 border border-slate-300 rounded-lg cursor-pointer">
                Cancel
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
