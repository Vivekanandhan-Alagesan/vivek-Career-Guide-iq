import { useState } from 'react';
import { CheckSquare, Download, RefreshCw, Sparkles, Square } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CompatibilityResult, DashboardPayload } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';
import { exportCareerPdfReport } from '../lib/pdfReport.ts';

interface SharedProps {
  dashboard: DashboardPayload;
  isPreview: boolean;
  language: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

function scoreColorClass(score: number): string {
  if (score >= 80) return 'text-[#15803D]';
  if (score >= 70) return 'text-[#1E3A8A]';
  if (score >= 60) return 'text-[#B45309]';
  return 'text-[#B91C1C]';
}

// ==================== JOB COMPATIBILITY ====================

export function CompatibilityPanel({ dashboard, isPreview, onRefresh, onNotify }: SharedProps) {
  const [computing, setComputing] = useState(false);
  const [selected, setSelected] = useState<CompatibilityResult | null>(dashboard.compatibility[0] ?? null);
  const [search, setSearch] = useState('');

  const handleCompute = async () => {
    if (isPreview) return onNotify('Sign in to recalculate compatibility for your own profile.', true);
    setComputing(true);
    try {
      const res = await authFetch('/api/compatibility/compute', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await onRefresh();
      if (data.compatibility?.[0]) setSelected(data.compatibility[0]);
      onNotify(`Computed transparent compatibility scores across ${data.count} job roles.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to compute compatibility', true);
    } finally {
      setComputing(false);
    }
  };

  const filtered = dashboard.compatibility.filter(
    (c) =>
      c.jobTitle.toLowerCase().includes(search.toLowerCase()) ||
      c.industry.toLowerCase().includes(search.toLowerCase()),
  );
  const chartData = filtered.slice(0, 10).map((c) => ({
    name: c.jobTitle.length > 22 ? `${c.jobTitle.slice(0, 20)}..` : c.jobTitle,
    score: c.overallScore,
  }));

  const w = dashboard.weights;

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-xl font-bold text-[#0F172A]">AI Job Compatibility Engine</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Weights: Qual {w.education}% · Knowledge {w.knowledge}% · Skills {w.skills}% · Aptitude {w.aptitude}% · Personality {w.personality}% · Interest {w.interest}% · Exp {w.experience}%
            </p>
          </div>
          {!isPreview && (
            <button onClick={handleCompute} disabled={computing} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg cursor-pointer whitespace-nowrap shrink-0">
              <RefreshCw className={`w-3.5 h-3.5 ${computing ? 'animate-spin' : ''}`} />
              <span>{computing ? 'Calculating...' : 'Recalculate Compatibility'}</span>
            </button>
          )}
        </div>

        <p className="text-xs text-slate-600 mb-5">
          Missing assessment dimensions are shown as <strong>Unknown</strong> and excluded from the denominator—never penalized as zero. Personality never rejects a candidate.
        </p>

        {chartData.length > 0 && (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} layout="vertical" margin={{ left: 10, right: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis type="category" dataKey="name" width={160} tick={{ fontSize: 11, fill: '#334155' }} />
                <Tooltip formatter={(v) => [`${Number(v).toFixed(1)}%`, 'Overall Match']} />
                <Bar dataKey="score" fill="#1E3A8A" radius={[0, 4, 4, 0]} barSize={18} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 mb-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">Ranked Roles ({filtered.length})</h2>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter role or industry..."
              className="text-xs border border-slate-300 rounded-lg px-3 py-1.5 w-52"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-3 font-medium">Role</th>
                  <th className="py-2 pr-3 font-medium text-right">Overall</th>
                  <th className="py-2 pr-3 font-medium">Band</th>
                  <th className="py-2 font-medium text-right">Coverage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSelected(c)}
                    className={`cursor-pointer hover:bg-slate-50 ${selected?.id === c.id ? 'bg-blue-50/60' : ''}`}
                  >
                    <td className="py-2.5 pr-3">
                      <div className="font-medium text-[#0F172A]">{c.jobTitle}</div>
                      <div className="text-[11px] text-slate-500">{c.industry}</div>
                    </td>
                    <td className={`py-2.5 pr-3 text-right font-mono tabular-nums font-semibold ${scoreColorClass(c.overallScore)}`}>
                      {c.overallScore.toFixed(1)}%
                    </td>
                    <td className="py-2.5 pr-3 text-slate-700">{c.classification}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-slate-500">{c.measuredCoveragePct.toFixed(0)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          {selected ? (
            <>
              <div>
                <div className="text-xs text-slate-500">{selected.industry} · Confidence: {selected.confidenceLevel}</div>
                <h2 className="text-lg font-bold text-[#0F172A] mt-0.5">{selected.jobTitle}</h2>
                <div className={`font-mono tabular-nums text-3xl font-bold mt-2 ${scoreColorClass(selected.overallScore)}`}>
                  {selected.overallScore.toFixed(1)}%
                </div>
                <div className="text-xs font-medium text-slate-700">{selected.classification}</div>
              </div>

              <dl className="grid grid-cols-2 gap-2.5 text-xs pt-3 border-t border-slate-100">
                {[
                  ['Qualification', selected.qualificationScore],
                  ['Subject Knowledge', selected.knowledgeScore],
                  ['Technical Skills', selected.skillsScore],
                  ['Aptitude', selected.aptitudeScore],
                  ['Personality (Adv.)', selected.personalityScore],
                  ['Career Interest', selected.interestScore],
                  ['Experience', selected.experienceScore],
                ].map(([label, val]) => (
                  <div key={String(label)} className="flex justify-between p-2 rounded bg-[#F6F8FA]">
                    <dt className="text-slate-600">{label}</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#0F172A]">
                      {val !== null ? `${Number(val).toFixed(0)}%` : 'Unknown'}
                    </dd>
                  </div>
                ))}
              </dl>

              {selected.matchReasons?.length > 0 && (
                <div className="text-xs">
                  <div className="font-semibold text-[#15803D] mb-1">Why This Role Fits</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600">
                    {selected.matchReasons.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
              )}

              {selected.missingRequirements?.length > 0 && (
                <div className="text-xs">
                  <div className="font-semibold text-[#B45309] mb-1">Missing Requirements</div>
                  <ul className="list-disc pl-4 space-y-1 text-slate-600">
                    {selected.missingRequirements.map((r, i) => <li key={i}>{r}</li>)}
                  </ul>
                </div>
              )}

              {selected.salaryRangeMin && selected.salaryRangeMax && (
                <div className="text-[11px] text-slate-500 pt-2 border-t border-slate-100">
                  Indicative benchmark: ₹{(selected.salaryRangeMin / 100000).toFixed(1)}L – ₹{(selected.salaryRangeMax / 100000).toFixed(1)}L/yr · {selected.salarySourceNote}
                </div>
              )}
            </>
          ) : (
            <div className="text-sm text-slate-500">Select a role to inspect detailed score breakdown.</div>
          )}
        </div>
      </div>
    </div>
  );
}

// ==================== RECOMMENDED CAREERS ====================

export function CareersPanel({ dashboard, isPreview, language, onRefresh, onNotify }: SharedProps) {
  const [generating, setGenerating] = useState(false);
  const [tierFilter, setTierFilter] = useState<string>('all');

  const handleGenerate = async () => {
    if (isPreview) return onNotify('Sign in to generate personalized AI career recommendations.', true);
    setGenerating(true);
    try {
      const res = await authFetch('/api/recommendations/generate', {
        method: 'POST',
        body: JSON.stringify({ languageCode: language }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error);
      await onRefresh();
      onNotify('Generated AI career paths across all horizons.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Generation failed', true);
    } finally {
      setGenerating(false);
    }
  };

  const tiers = [
    { id: 'all', label: 'All Paths' },
    { id: 'immediate', label: 'Immediate' },
    { id: 'short_term', label: 'Short-Term (3–6 mo)' },
    { id: 'long_term', label: 'Long-Term (1–3 yr)' },
    { id: 'alternative', label: 'Alternative Paths' },
  ];

  const items = dashboard.recommendations.filter((r) => tierFilter === 'all' || r.pathTier === tierFilter);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">AI Career Path Recommendations</h1>
          <p className="text-xs text-slate-500 mt-0.5">Clearly labeled AI-generated career options with human counsellor review status</p>
        </div>
        {!isPreview && (
          <button onClick={handleGenerate} disabled={generating} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg cursor-pointer whitespace-nowrap shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{generating ? 'Analyzing...' : 'Generate AI Recommendations'}</span>
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {tiers.map((t) => (
          <button key={t.id} onClick={() => setTierFilter(t.id)} className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${tierFilter === t.id ? 'bg-[#0F172A] text-white' : 'bg-white border border-slate-200 text-slate-600'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No recommendations generated yet. Click <strong>Generate AI Recommendations</strong> to analyze your profile.
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {items.map((rec) => (
            <div key={rec.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <div className="text-xs text-slate-500">
                    {rec.pathTier.replace(/_/g, ' ').toUpperCase()} · {rec.preparationDuration || 'Flexible'} · AI Recommendation
                  </div>
                  <h2 className="text-base font-bold text-[#0F172A] mt-0.5">{rec.jobTitle}</h2>
                </div>
                {rec.compatibilityScore !== null && rec.compatibilityScore !== undefined && (
                  <div className="font-mono tabular-nums text-sm font-bold text-[#1E3A8A] shrink-0">
                    {rec.compatibilityScore.toFixed(1)}%
                  </div>
                )}
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">{rec.suitabilityReason}</p>
              <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
                <div>
                  <div className="font-semibold text-[#15803D] mb-1">Existing Strengths</div>
                  <p className="text-slate-600">{rec.strengths.join(', ') || '—'}</p>
                </div>
                <div>
                  <div className="font-semibold text-[#B45309] mb-1">Gaps to Close</div>
                  <p className="text-slate-600">{rec.knowledgeGaps.join(', ') || '—'}</p>
                </div>
              </div>
              <div className="text-xs text-slate-600 pt-2 border-t border-slate-100 space-y-1">
                <div><strong>Certifications:</strong> {rec.requiredCertifications.join(', ') || '—'}</div>
                <div><strong>Suggested Project:</strong> {rec.suggestedProjects[0] || '—'}</div>
                <div><strong>Progression:</strong> {rec.careerProgression.join(' → ') || '—'}</div>
              </div>
              <div className="text-[11px] text-slate-500 pt-1">
                Human Counsellor Review: <span className="font-medium text-slate-700">{(rec.counsellorReviewStatus || 'pending_review').replace(/_/g, ' ')}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ==================== LEARNING ROADMAP ====================

export function RoadmapPanel({ dashboard, isPreview, language, onRefresh, onNotify }: SharedProps) {
  const [targetRole, setTargetRole] = useState(
    dashboard.roadmaps[0]?.targetRoleTitle || dashboard.compatibility[0]?.jobTitle || 'Mechanical Design Engineer',
  );
  const [generating, setGenerating] = useState(false);

  const handleGenerate = async () => {
    if (isPreview) return onNotify('Sign in to generate your custom learning roadmap.', true);
    setGenerating(true);
    try {
      const res = await authFetch('/api/roadmap/generate', {
        method: 'POST',
        body: JSON.stringify({ targetRoleTitle: targetRole, languageCode: language }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      await onRefresh();
      onNotify(`Generated 7-phase learning roadmap for ${targetRole}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Roadmap generation failed', true);
    } finally {
      setGenerating(false);
    }
  };

  const progressMap = new Map(dashboard.progress.map((p) => [`${p.roadmapId}:${p.itemKey}`, p.completed]));

  const toggleItem = async (roadmapId: number, itemKey: string, itemTitle: string, itemType: string) => {
    if (isPreview) return onNotify('Sign in to track roadmap completion.', true);
    const next = !progressMap.get(`${roadmapId}:${itemKey}`);
    try {
      const res = await authFetch('/api/roadmap/progress', {
        method: 'POST',
        body: JSON.stringify({ roadmapId, itemKey, itemTitle, itemType, completed: next }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      await onRefresh();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update progress', true);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Personalized 7-Phase Learning Roadmap</h1>
          <p className="text-xs text-slate-500 mt-0.5">Foundation → Domain → Technical Skills → Projects → Certification → Interviews → Readiness</p>
        </div>
        {!isPreview && (
          <div className="flex items-center gap-2">
            <input value={targetRole} onChange={(e) => setTargetRole(e.target.value)} className="text-xs border border-slate-300 rounded-lg px-3 py-2 w-56" />
            <button onClick={handleGenerate} disabled={generating} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer whitespace-nowrap shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
              <span>{generating ? 'Building...' : 'Generate Roadmap'}</span>
            </button>
          </div>
        )}
      </div>

      <div className="space-y-4">
        {dashboard.roadmaps.map((rm) => (
          <div key={rm.id} className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h2 className="text-base font-semibold text-[#0F172A]">{rm.phaseTitle}</h2>
              <span className="text-xs font-mono tabular-nums text-slate-500">{rm.durationWeeks} weeks</span>
            </div>
            <p className="text-sm text-slate-600 mb-4">{rm.objective}</p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="font-semibold text-[#0F172A] mb-2">Weekly Objectives &amp; Milestones</div>
                <ul className="space-y-2">
                  {[...rm.weeklyObjectives, ...rm.projectMilestones].map((obj, idx) => {
                    const key = `obj-${idx}`;
                    const done = Boolean(progressMap.get(`${rm.id}:${key}`));
                    return (
                      <li key={key}>
                        <button onClick={() => toggleItem(rm.id, key, obj, 'milestone')} className="flex items-start gap-2 text-left text-slate-700 hover:text-[#0F172A] cursor-pointer">
                          {done ? <CheckSquare className="w-4 h-4 text-[#15803D] shrink-0 mt-0.5" /> : <Square className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />}
                          <span className={done ? 'line-through text-slate-400' : ''}>{obj}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
              <div className="space-y-2 text-slate-600">
                <div><strong className="text-[#0F172A]">Daily Activities:</strong> {rm.dailyActivities.join(' · ') || '—'}</div>
                <div><strong className="text-[#0F172A]">Assignments:</strong> {rm.assignments.join(' · ') || '—'}</div>
                <div><strong className="text-[#0F172A]">Resources:</strong> {rm.resources.map((r) => r.title).join(', ') || '—'}</div>
                <div><strong className="text-[#0F172A]">Checkpoint Test:</strong> {rm.assessmentTests.join(', ') || '—'}</div>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ==================== DOWNLOAD REPORT ====================

export function ReportPanel({ dashboard, isPreview, language, onRefresh, onNotify }: SharedProps) {
  const [exporting, setExporting] = useState(false);

  const handleDownloadPdf = async () => {
    setExporting(true);
    try {
      exportCareerPdfReport(dashboard, language);
      if (!isPreview) {
        await authFetch('/api/reports/save', {
          method: 'POST',
          body: JSON.stringify({
            reportType: 'career',
            languageCode: language,
            reportTitle: `CareerIQ Assessment Report — ${dashboard.user.fullName}`,
          }),
        });
        await onRefresh();
      }
      onNotify('PDF report downloaded successfully.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'PDF generation failed', true);
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Comprehensive Career Assessment Report</h1>
          <p className="text-xs text-slate-500 mt-0.5">Includes profile, knowledge depth, personality radar, aptitude, skills, top 10 job matches, recommendations, roadmap &amp; methodology</p>
        </div>
        <button onClick={handleDownloadPdf} disabled={exporting} className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg cursor-pointer whitespace-nowrap shrink-0">
          <Download className="w-4 h-4" />
          <span>{exporting ? 'Generating PDF...' : 'Download PDF Report'}</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-sm text-slate-700">
        <h2 className="text-base font-semibold text-[#0F172A]">Included Report Sections</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {[
            '01. Candidate Profile Summary',
            '02. Educational & Subject Knowledge Depth',
            '03. Personality Radar Chart (Non-Clinical)',
            '04. Aptitude & Reasoning Breakdown',
            '05. Skills: Self-Declared vs Assessed',
            '06. Career Interests & Preferences',
            '07. Top 10 Job Compatibility Table',
            '08. Strengths & Knowledge Gap Analysis',
            '09. Immediate / Short / Long / Alternative Paths',
            '10. 7-Phase Development Roadmap',
            '11. Class 12 Degree Matches (if populated)',
            '12. Scoring Methodology & Ethical Notice',
          ].map((s) => (
            <div key={s} className="p-3 rounded-lg bg-[#F6F8FA] border border-slate-200 font-medium text-slate-700">{s}</div>
          ))}
        </div>

        {dashboard.reports.length > 0 && (
          <div className="pt-4 border-t border-slate-100">
            <h3 className="text-sm font-semibold text-[#0F172A] mb-2">Previous Generated Reports</h3>
            <ul className="divide-y divide-slate-100 text-xs">
              {dashboard.reports.map((r) => (
                <li key={r.id} className="py-2 flex items-center justify-between">
                  <span className="font-medium text-slate-800">{r.reportTitle}</span>
                  <span className="text-slate-500 font-mono tabular-nums">{r.languageCode.toUpperCase()} · {new Date(r.generatedAt).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
