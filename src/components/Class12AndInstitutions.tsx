import { useState } from 'react';
import { ExternalLink, GraduationCap, RefreshCw, Sparkles } from 'lucide-react';
import type { DashboardPayload, InstitutionItem } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';

interface Class12Props {
  dashboard: DashboardPayload;
  isPreview: boolean;
  language: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

const STREAM_SUBJECTS: Record<string, string[]> = {
  PCM: ['Mathematics', 'Physics', 'Chemistry', 'Computer Science', 'English'],
  PCB: ['Biology', 'Physics', 'Chemistry', 'English'],
  PCMB: ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'English'],
  Commerce_Math: ['Accountancy', 'Business Studies', 'Economics', 'Mathematics', 'English'],
  Commerce_NoMath: ['Accountancy', 'Business Studies', 'Economics', 'English'],
  Arts_Humanities: ['History', 'Political Science', 'Economics', 'Psychology', 'English'],
  Vocational: ['Applied Trade', 'Mathematics', 'Communication Skills'],
};

function eligibilityColor(status: string): string {
  if (status === 'eligible') return 'text-[#15803D]';
  if (status === 'potentially_eligible') return 'text-[#B45309]';
  if (status === 'not_eligible') return 'text-[#B91C1C]';
  return 'text-slate-500';
}

export function Class12Panel({ dashboard, isPreview, language, onRefresh, onNotify }: Class12Props) {
  const c12 = dashboard.class12Profile;
  const [board, setBoard] = useState(c12?.educationBoard || 'CBSE');
  const [stateName, setStateName] = useState(c12?.state || 'Tamil Nadu');
  const [stream, setStream] = useState(c12?.stream || 'PCM');
  const [overallPct, setOverallPct] = useState(c12?.overallPercentage ? String(c12.overallPercentage) : '');
  const [marks, setMarks] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(c12?.subjectMarks || {})) out[k] = String(v);
    return out;
  });
  const [examName, setExamName] = useState(c12?.entranceExams?.[0]?.name || 'JEE Main');
  const [examScore, setExamScore] = useState(c12?.entranceExams?.[0]?.scoreOrPercentile || '');
  const [curiosityText, setCuriosityText] = useState((c12?.curiosityAreas || []).join(', '));
  const [budget, setBudget] = useState(c12?.budgetPreference || 'flexible');
  const [ambition, setAmbition] = useState(c12?.longTermAmbition || '');
  const [saving, setSaving] = useState(false);
  const [comparingIds, setComparingIds] = useState<number[]>([]);
  const [pathwayTrack, setPathwayTrack] = useState('employment');
  const [generatingPathway, setGeneratingPathway] = useState<number | null>(null);

  const subjectFields = STREAM_SUBJECTS[stream] || STREAM_SUBJECTS.PCM;

  const handleSaveAndMatch = async () => {
    if (isPreview) return onNotify('Sign in to evaluate your own Class 12 degree pathways.', true);
    setSaving(true);
    try {
      const numericMarks: Record<string, number> = {};
      for (const s of subjectFields) {
        if (marks[s] !== undefined && marks[s] !== '') {
          numericMarks[s] = Math.min(100, Math.max(0, Number(marks[s])));
        }
      }
      const res1 = await authFetch('/api/class12/profile', {
        method: 'PUT',
        body: JSON.stringify({
          educationBoard: board,
          state: stateName,
          stream,
          overallPercentage: overallPct ? Number(overallPct) : null,
          subjectMarks: numericMarks,
          entranceExams: examName ? [{ name: examName, status: examScore ? 'completed' : 'preparing', scoreOrPercentile: examScore }] : [],
          favouriteSubjects: subjectFields.slice(0, 3),
          curiosityAreas: curiosityText.split(',').map((s) => s.trim()).filter(Boolean),
          budgetPreference: budget,
          longTermAmbition: ambition,
        }),
      });
      if (!res1.ok) throw new Error((await res1.json()).error);

      const res2 = await authFetch('/api/class12/compute-degrees', { method: 'POST' });
      if (!res2.ok) throw new Error((await res2.json()).error);
      await onRefresh();
      onNotify('Evaluated Class 12 degree eligibility and suitability scores.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to compute degrees', true);
    } finally {
      setSaving(false);
    }
  };

  const handleGeneratePathway = async (degreeId: number) => {
    if (isPreview) return onNotify('Sign in to generate a personalized 7-stage degree pathway.', true);
    setGeneratingPathway(degreeId);
    try {
      const res = await authFetch('/api/class12/pathway/generate', {
        method: 'POST',
        body: JSON.stringify({ degreeId, trackType: pathwayTrack, languageCode: language }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      await onRefresh();
      onNotify(`Generated 7-stage ${pathwayTrack.replace(/_/g, ' ')} pathway.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to generate pathway', true);
    } finally {
      setGeneratingPathway(null);
    }
  };

  const toggleCompare = (id: number) => {
    setComparingIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev,
    );
  };

  const comparedDegrees = dashboard.degreeMatches.filter((m) => comparingIds.includes(m.degreeId));

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1E3A8A] mb-1">
              <GraduationCap className="w-4 h-4" />
              <span>Module 21 · School-to-Career Guidance</span>
            </div>
            <h1 className="text-xl font-bold text-[#0F172A]">Class 12 to Undergraduate Degree Pathways</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Verified admission eligibility is displayed separately from exploratory suitability scores. High suitability never guarantees admission.
            </p>
          </div>
          {!isPreview && (
            <button onClick={handleSaveAndMatch} disabled={saving} className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg cursor-pointer whitespace-nowrap shrink-0">
              <RefreshCw className={`w-3.5 h-3.5 ${saving ? 'animate-spin' : ''}`} />
              <span>{saving ? 'Matching...' : 'Save & Match Degrees'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Education Board</span>
            <select value={board} onChange={(e) => setBoard(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="CBSE">CBSE</option>
              <option value="ISC">ISC</option>
              <option value="Tamil Nadu State Board">Tamil Nadu State Board</option>
              <option value="State Board (Other)">State Board (Other)</option>
              <option value="IB / Cambridge">IB / Cambridge</option>
              <option value="NIOS">NIOS</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">State</span>
            <input value={stateName} onChange={(e) => setStateName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Academic Stream</span>
            <select value={stream} onChange={(e) => setStream(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="PCM">Science with Mathematics (PCM)</option>
              <option value="PCB">Science with Biology (PCB)</option>
              <option value="PCMB">Science with Math &amp; Bio (PCMB)</option>
              <option value="Commerce_Math">Commerce with Mathematics</option>
              <option value="Commerce_NoMath">Commerce without Mathematics</option>
              <option value="Arts_Humanities">Arts &amp; Humanities</option>
              <option value="Vocational">Vocational Stream</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Overall Percentage (%)</span>
            <input type="number" value={overallPct} onChange={(e) => setOverallPct(e.target.value)} placeholder="e.g. 88.5" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums" />
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3 mt-4">
          {subjectFields.map((subj) => (
            <label key={subj} className="block">
              <span className="text-xs text-slate-600">{subj} Marks</span>
              <input
                type="number"
                value={marks[subj] ?? ''}
                onChange={(e) => setMarks((prev) => ({ ...prev, [subj]: e.target.value }))}
                placeholder="0–100"
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm font-mono tabular-nums"
              />
            </label>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mt-4">
          <input value={examName} onChange={(e) => setExamName(e.target.value)} placeholder="Entrance exam (e.g. JEE/NEET/CUET)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={examScore} onChange={(e) => setExamScore(e.target.value)} placeholder="Score / Percentile (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={curiosityText} onChange={(e) => setCuriosityText(e.target.value)} placeholder="Interests: coding, medicine, law" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <select value={budget} onChange={(e) => setBudget(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
            <option value="flexible">Budget: Flexible</option>
            <option value="government_low">Budget: Government / Low-fee</option>
            <option value="moderate">Budget: Moderate</option>
            <option value="scholarship_needed">Scholarship Priority</option>
          </select>
        </div>
        <input value={ambition} onChange={(e) => setAmbition(e.target.value)} placeholder="Long-term goal or career curiosity (optional)" className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
      </div>

      {/* Matched Degrees */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <h2 className="text-base font-semibold text-[#0F172A]">
            {dashboard.degreeMatches.length > 0 ? `Degree Suitability & Eligibility (${dashboard.degreeMatches.length})` : `Degree Catalogue (${dashboard.degrees.length})`}
          </h2>
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Pathway Track:</span>
            <select value={pathwayTrack} onChange={(e) => setPathwayTrack(e.target.value)} className="border border-slate-300 rounded-md px-2.5 py-1.5 bg-white text-xs">
              <option value="employment">Employment after Graduation</option>
              <option value="higher_studies">Higher Studies</option>
              <option value="government">Government Service</option>
              <option value="research">Research &amp; Academia</option>
              <option value="entrepreneurship">Entrepreneurship</option>
              <option value="international">International Education</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {(dashboard.degreeMatches.length > 0 ? dashboard.degreeMatches.slice(0, 12) : dashboard.degrees.slice(0, 8).map((d) => ({ degree: d, degreeId: d.id, suitabilityScore: null, eligibilityStatus: 'insufficient_info', eligibilityNote: 'Enter Class 12 marks above to evaluate eligibility.', supportingReasons: [], potentialDifficulties: [] }))).map((item) => (
            <div key={item.degreeId} className="p-5 rounded-xl border border-slate-200 bg-[#F6F8FA] space-y-2.5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] text-slate-500">
                    {item.degree.category.replace(/_/g, ' ')} · {item.degree.durationYears} yrs · Verified {item.degree.verifiedDate || '2026-12'}
                  </div>
                  <h3 className="text-sm font-bold text-[#0F172A] mt-0.5">{item.degree.degreeName}</h3>
                </div>
                {item.suitabilityScore !== null && (
                  <div className="text-right shrink-0">
                    <div className="font-mono tabular-nums text-sm font-bold text-[#1E3A8A]">{item.suitabilityScore.toFixed(1)}%</div>
                    <div className="text-[10px] text-slate-500">Suitability</div>
                  </div>
                )}
              </div>

              <div className={`text-xs font-semibold ${eligibilityColor(item.eligibilityStatus)}`}>
                Eligibility: {item.eligibilityStatus.replace(/_/g, ' ')}
              </div>
              <p className="text-xs text-slate-600">{item.eligibilityNote}</p>

              <div className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-200">
                <div><strong>Entrance Exams:</strong> {(item.degree.entranceExams || []).join(', ')}</div>
                <div><strong>Careers:</strong> {(item.degree.careerOptions || []).slice(0, 4).join(', ')}</div>
                {item.degree.regulatoryNote && <div className="text-[#B45309]"><strong>Licensing Note:</strong> {item.degree.regulatoryNote}</div>}
              </div>

              <div className="flex items-center gap-2 pt-2">
                {dashboard.degreeMatches.length > 0 && (
                  <button
                    onClick={() => toggleCompare(item.degreeId)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md border cursor-pointer ${comparingIds.includes(item.degreeId) ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-white text-slate-700 border-slate-300'}`}
                  >
                    {comparingIds.includes(item.degreeId) ? 'Selected to Compare' : 'Compare'}
                  </button>
                )}
                {!isPreview && (
                  <button
                    onClick={() => handleGeneratePathway(item.degreeId)}
                    disabled={generatingPathway === item.degreeId}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#1E3A8A] rounded-md cursor-pointer disabled:opacity-50"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{generatingPathway === item.degreeId ? 'Building...' : 'Build 7-Stage Roadmap'}</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Side-by-Side Degree Comparison */}
      {comparedDegrees.length >= 2 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 overflow-x-auto">
          <h2 className="text-base font-semibold text-[#0F172A] mb-3">Side-by-Side Degree Comparison</h2>
          <table className="w-full text-xs text-left">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-4">Dimension</th>
                {comparedDegrees.map((c) => <th key={c.degreeId} className="py-2 pr-4 font-semibold text-[#0F172A]">{c.degree.degreeName}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              <tr><td className="py-2 pr-4 font-medium">Duration</td>{comparedDegrees.map((c) => <td key={c.degreeId} className="py-2 pr-4">{c.degree.durationYears} years</td>)}</tr>
              <tr><td className="py-2 pr-4 font-medium">Eligibility</td>{comparedDegrees.map((c) => <td key={c.degreeId} className={`py-2 pr-4 font-medium ${eligibilityColor(c.eligibilityStatus)}`}>{c.eligibilityStatus.replace(/_/g, ' ')}</td>)}</tr>
              <tr><td className="py-2 pr-4 font-medium">Suitability</td>{comparedDegrees.map((c) => <td key={c.degreeId} className="py-2 pr-4 font-mono tabular-nums">{c.suitabilityScore.toFixed(1)}%</td>)}</tr>
              <tr><td className="py-2 pr-4 font-medium">Entrance Exams</td>{comparedDegrees.map((c) => <td key={c.degreeId} className="py-2 pr-4">{c.degree.entranceExams.join(', ')}</td>)}</tr>
              <tr><td className="py-2 pr-4 font-medium">Core Subjects</td>{comparedDegrees.map((c) => <td key={c.degreeId} className="py-2 pr-4">{c.degree.curriculumHighlights.join(', ')}</td>)}</tr>
              <tr><td className="py-2 pr-4 font-medium">Higher Studies</td>{comparedDegrees.map((c) => <td key={c.degreeId} className="py-2 pr-4">{c.degree.higherEducationOptions.join(', ')}</td>)}</tr>
              <tr><td className="py-2 pr-4 font-medium">Fee Guidance</td>{comparedDegrees.map((c) => <td key={c.degreeId} className="py-2 pr-4">{c.degree.feeGuidanceNote}</td>)}</tr>
            </tbody>
          </table>
        </div>
      )}

      {/* Generated 7-Stage Pathways */}
      {dashboard.degreeRoadmaps.length > 0 && (
        <div className="space-y-4">
          {dashboard.degreeRoadmaps.map((pw) => (
            <div key={pw.id} className="bg-white border border-slate-200 rounded-xl p-6">
              <div className="text-xs text-slate-500">Track: {pw.trackType.replace(/_/g, ' ')} · AI Pathway Roadmap</div>
              <h2 className="text-base font-bold text-[#0F172A] mb-3">{pw.degreeName} — 7-Stage Plan</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {pw.stages.map((st) => (
                  <div key={st.stage} className="p-3.5 rounded-lg bg-[#F6F8FA] border border-slate-200 text-xs space-y-1.5">
                    <div className="font-semibold text-[#0F172A]">Stage {st.stage}: {st.title}</div>
                    <p className="text-slate-600">{st.focus}</p>
                    <div className="text-slate-500"><strong>Actions:</strong> {st.actions.join('; ')}</div>
                  </div>
                ))}
              </div>
              {pw.licensingNote && <p className="text-xs text-[#B45309] mt-3"><strong>Note:</strong> {pw.licensingNote}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function InstitutionsPanel({ institutions }: { institutions: InstitutionItem[] }) {
  const [query, setQuery] = useState('');
  const filtered = institutions.filter(
    (i) =>
      i.name.toLowerCase().includes(query.toLowerCase()) ||
      (i.state || '').toLowerCase().includes(query.toLowerCase()),
  );

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Verified Institution Directory</h1>
          <p className="text-xs text-slate-500 mt-0.5">Reference directory with affiliation, programmes &amp; official portal links — verify current fees &amp; cutoffs directly</p>
        </div>
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search institution or state..." className="text-xs border border-slate-300 rounded-lg px-3 py-2 w-60" />
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead className="text-xs text-slate-500 border-b border-slate-200">
            <tr>
              <th className="py-2 pr-4 font-medium">Institution</th>
              <th className="py-2 pr-4 font-medium">Location</th>
              <th className="py-2 pr-4 font-medium">Accreditation</th>
              <th className="py-2 pr-4 font-medium">Programmes</th>
              <th className="py-2 pr-4 font-medium">Verified</th>
              <th className="py-2 font-medium text-right">Official Site</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((inst) => (
              <tr key={inst.id}>
                <td className="py-3 pr-4">
                  <div className="font-semibold text-[#0F172A]">{inst.name}</div>
                  <div className="text-xs text-slate-500">{inst.institutionType} · {inst.affiliation}</div>
                </td>
                <td className="py-3 pr-4 text-xs text-slate-600">{inst.state}, {inst.country}</td>
                <td className="py-3 pr-4 text-xs text-slate-600">{inst.accreditation || '—'}</td>
                <td className="py-3 pr-4 text-xs text-slate-600">{(inst.courses || []).join(', ')}</td>
                <td className="py-3 pr-4 text-xs font-mono tabular-nums text-slate-500">{inst.lastVerifiedDate || '—'}</td>
                <td className="py-3 text-right">
                  {inst.website && /^https?:\/\//i.test(inst.website) ? (
                    <a href={inst.website} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-[#1E3A8A] hover:underline">
                      <span>Visit</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
