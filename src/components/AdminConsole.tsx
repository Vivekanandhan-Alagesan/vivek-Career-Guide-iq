import { useEffect, useState } from 'react';
import { Download, Plus, ShieldAlert } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { authFetch } from '../lib/firebase.ts';
import type { WeightsConfig } from '../types.ts';

interface AdminConsoleProps {
  role: string;
  adminClaimAvailable: boolean;
  onClaimed: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

interface AdminOverviewData {
  stats: { totalCandidates: number; withCompatibility: number; totalJobRoles: number; totalDegrees: number; totalInstitutions: number };
  candidates: Array<{
    id: number;
    fullName: string;
    email: string;
    role: string;
    institutionName: string;
    department: string;
    preferredLanguage: string;
    consentGiven: boolean;
    isDemo: boolean;
    knowledgeScore: number | null;
    aptitudeScore: number | null;
    topCompatibilityScore: number | null;
    completedAssessments: number;
  }>;
  departmentAnalytics: Array<{ department: string; candidates: number; avgTopCompatibility: number }>;
  weights: WeightsConfig;
  jobRoles: Array<{ id: number; title: string; industry: string; requiredQualification: string; requiredSpecialization: string; sector: string }>;
  institutions: Array<{ id: number; name: string; institutionType: string; state: string; accreditation: string }>;
  resources: Array<{ id: number; title: string; category: string; provider: string; languageCode: string }>;
}

const ADMIN_ALLOWED = ['super_admin', 'institution_admin', 'placement_officer', 'counsellor'];

export function AdminConsole({ role, adminClaimAvailable, onClaimed, onNotify }: AdminConsoleProps) {
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [weights, setWeights] = useState<WeightsConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [newRoleTitle, setNewRoleTitle] = useState('');
  const [newRoleIndustry, setNewRoleIndustry] = useState('Core Engineering');
  const [newRoleSpec, setNewRoleSpec] = useState('Mechanical Engineering');
  const [newInstName, setNewInstName] = useState('');
  const [newInstState, setNewInstState] = useState('');

  const loadOverview = async () => {
    setLoading(true);
    try {
      const res = await authFetch('/api/admin/overview');
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      setData(d);
      setWeights(d.weights);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to load admin console', true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (ADMIN_ALLOWED.includes(role)) {
      loadOverview();
    }
  }, [role]);

  const handleClaim = async () => {
    setClaiming(true);
    try {
      const res = await authFetch('/api/admin/claim', { method: 'POST' });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      await onClaimed();
      onNotify('Super Administrator access claimed for this account.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Claim failed', true);
    } finally {
      setClaiming(false);
    }
  };

  const handleSaveWeights = async () => {
    if (!weights) return;
    try {
      const res = await authFetch('/api/admin/weights', {
        method: 'PUT',
        body: JSON.stringify(weights),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      onNotify('Compatibility weights saved.');
      await loadOverview();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save weights', true);
    }
  };

  const handleExportCsv = async () => {
    try {
      const res = await authFetch('/api/admin/export-csv');
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'careeriq-candidates.csv';
      a.click();
      URL.revokeObjectURL(url);
      onNotify('Exported candidate assessment CSV.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'CSV export failed', true);
    }
  };

  const handleAddRole = async () => {
    if (!newRoleTitle.trim()) return;
    try {
      const res = await authFetch('/api/admin/job-roles', {
        method: 'POST',
        body: JSON.stringify({
          title: newRoleTitle,
          industry: newRoleIndustry,
          requiredQualification: 'B.E./B.Tech',
          requiredSpecialization: newRoleSpec,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      setNewRoleTitle('');
      await loadOverview();
      onNotify('Job role added to compatibility catalogue.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add job role', true);
    }
  };

  const handleAddInst = async () => {
    if (!newInstName.trim()) return;
    try {
      const res = await authFetch('/api/admin/institutions', {
        method: 'POST',
        body: JSON.stringify({ name: newInstName, state: newInstState, institutionType: 'college' }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      setNewInstName('');
      setNewInstState('');
      await loadOverview();
      onNotify('Institution added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add institution', true);
    }
  };

  if (!ADMIN_ALLOWED.includes(role)) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl">
        <ShieldAlert className="w-7 h-7 text-[#1E3A8A] mb-3" />
        <h1 className="text-xl font-bold text-[#0F172A]">Administrator &amp; Institutional Console</h1>
        <p className="text-sm text-slate-600 mt-2 leading-relaxed">
          Role-based access controls protect candidate records and analytics. Current account role: <strong className="text-[#0F172A]">{role}</strong>.
        </p>
        {adminClaimAvailable ? (
          <div className="mt-5 p-4 rounded-lg bg-[#F6F8FA] border border-slate-200 space-y-3">
            <p className="text-xs text-slate-600">
              No Super Administrator has been claimed yet on this deployment. You may claim one-time Super Administrator access for this signed-in account. Once claimed, this setup option locks permanently.
            </p>
            <button onClick={handleClaim} disabled={claiming} className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer">
              {claiming ? 'Claiming...' : 'Claim Initial Super Administrator Access'}
            </button>
          </div>
        ) : (
          <p className="text-xs text-slate-500 mt-4">
            Contact your platform Super Administrator to request Institution Admin, Placement Officer, or Career Counsellor permissions.
          </p>
        )}
      </div>
    );
  }

  if (loading || !data) {
    return <div className="bg-white border border-slate-200 rounded-xl p-8 text-sm text-slate-500">Loading institutional analytics...</div>;
  }

  const weightTotal = weights ? Object.values(weights).reduce((a, b) => a + Number(b), 0) : 100;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Institutional &amp; Platform Admin Console</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Role: {role.replace(/_/g, ' ')} · Raw personality answers remain confidential and are not exposed here
          </p>
        </div>
        <button onClick={handleExportCsv} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg cursor-pointer whitespace-nowrap shrink-0">
          <Download className="w-3.5 h-3.5" />
          <span>Export Candidates CSV</span>
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          ['Candidates', data.stats.totalCandidates],
          ['With Matches', data.stats.withCompatibility],
          ['Job Roles', data.stats.totalJobRoles],
          ['Degree Catalogue', data.stats.totalDegrees],
          ['Institutions', data.stats.totalInstitutions],
        ].map(([label, val]) => (
          <div key={String(label)} className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">{label}</div>
            <div className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-1">{val}</div>
          </div>
        ))}
      </div>

      {/* Department Analytics Chart + Weights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-sm font-semibold text-[#0F172A] mb-4">Department-Wise Avg. Top Compatibility</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.departmentAnalytics}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="department" tick={{ fontSize: 10.5, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Bar dataKey="avgTopCompatibility" name="Avg Match %" fill="#1E3A8A" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#0F172A]">Job Compatibility Weights</h2>
            <span className={`font-mono tabular-nums text-xs font-semibold ${Math.abs(weightTotal - 100) < 0.5 ? 'text-[#15803D]' : 'text-[#B91C1C]'}`}>
              Total: {weightTotal}%
            </span>
          </div>
          {weights && (
            <div className="grid grid-cols-2 gap-3 text-xs">
              {(Object.keys(weights) as Array<keyof WeightsConfig>).map((k) => (
                <label key={k} className="block">
                  <span className="capitalize text-slate-600">{k} (%)</span>
                  <input
                    type="number"
                    value={weights[k]}
                    disabled={role !== 'super_admin'}
                    onChange={(e) => setWeights({ ...weights, [k]: Number(e.target.value) })}
                    className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 font-mono tabular-nums"
                  />
                </label>
              ))}
            </div>
          )}
          {role === 'super_admin' && (
            <button onClick={handleSaveWeights} className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer">
              Save Scoring Weights
            </button>
          )}
        </div>
      </div>

      {/* Candidate Directory */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 overflow-x-auto">
        <h2 className="text-sm font-semibold text-[#0F172A] mb-3">Registered Candidates ({data.candidates.length})</h2>
        <table className="w-full text-xs text-left">
          <thead className="border-b border-slate-200 text-slate-500">
            <tr>
              <th className="py-2 pr-3">Candidate</th>
              <th className="py-2 pr-3">Institution / Dept</th>
              <th className="py-2 pr-3">Language</th>
              <th className="py-2 pr-3 text-right">Knowledge</th>
              <th className="py-2 pr-3 text-right">Aptitude</th>
              <th className="py-2 pr-3 text-right">Top Match</th>
              <th className="py-2">Consent</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {data.candidates.map((c) => (
              <tr key={c.id}>
                <td className="py-2.5 pr-3">
                  <div className="font-medium text-[#0F172A]">{c.fullName} {c.isDemo ? '(Sample)' : ''}</div>
                  <div className="text-slate-500">{c.email}</div>
                </td>
                <td className="py-2.5 pr-3 text-slate-600">{c.institutionName} · {c.department}</td>
                <td className="py-2.5 pr-3 font-mono">{c.preferredLanguage.toUpperCase()}</td>
                <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{c.knowledgeScore !== null ? `${c.knowledgeScore}%` : '—'}</td>
                <td className="py-2.5 pr-3 text-right font-mono tabular-nums">{c.aptitudeScore !== null ? `${c.aptitudeScore}%` : '—'}</td>
                <td className="py-2.5 pr-3 text-right font-mono tabular-nums font-semibold text-[#1E3A8A]">{c.topCompatibilityScore !== null ? `${c.topCompatibilityScore.toFixed(1)}%` : '—'}</td>
                <td className={`py-2.5 font-medium ${c.consentGiven ? 'text-[#15803D]' : 'text-slate-400'}`}>{c.consentGiven ? 'Yes' : 'Pending'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Add Job Role & Institution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-semibold text-[#0F172A]">Add Job Role</h2>
          <input value={newRoleTitle} onChange={(e) => setNewRoleTitle(e.target.value)} placeholder="Job title" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <div className="grid grid-cols-2 gap-3">
            <input value={newRoleIndustry} onChange={(e) => setNewRoleIndustry(e.target.value)} placeholder="Industry" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <input value={newRoleSpec} onChange={(e) => setNewRoleSpec(e.target.value)} placeholder="Required Specialization" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <button onClick={handleAddRole} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>Add Job Role</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
          <h2 className="text-sm font-semibold text-[#0F172A]">Register Institution</h2>
          <input value={newInstName} onChange={(e) => setNewInstName(e.target.value)} placeholder="Institution name" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={newInstState} onChange={(e) => setNewInstState(e.target.value)} placeholder="State / Region" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button onClick={handleAddInst} className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F172A] rounded-lg cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>Add Institution</span>
          </button>
        </div>
      </div>
    </div>
  );
}
