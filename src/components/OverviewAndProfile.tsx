import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileUp,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardPayload } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';

interface OverviewProps {
  dashboard: DashboardPayload;
  isPreview: boolean;
  onNavigate: (tab: string) => void;
  onCloneSample: () => Promise<void>;
  cloning: boolean;
}

export function OverviewPanel({
  dashboard,
  isPreview,
  onNavigate,
  onCloneSample,
  cloning,
}: OverviewProps) {
  const modules = [
    { key: 'profile', label: 'My Profile', tab: 'profile' },
    { key: 'personality', label: 'Personality Assessment', tab: 'personality' },
    { key: 'education', label: 'Education Background', tab: 'education' },
    { key: 'knowledge', label: 'Subject Knowledge Exam', tab: 'knowledge' },
    { key: 'aptitude', label: 'Aptitude & Reasoning', tab: 'aptitude' },
    { key: 'skills', label: 'Skills & Evidence', tab: 'skills' },
    { key: 'preferences', label: 'Career Preferences', tab: 'preferences' },
    { key: 'compatibility', label: 'Job Compatibility', tab: 'compatibility' },
    { key: 'recommendations', label: 'Recommended Careers', tab: 'careers' },
    { key: 'roadmap', label: 'Learning Roadmap', tab: 'roadmap' },
  ];

  const pending = modules.filter((m) => !dashboard.completedModules[m.key]);
  const topRolesChart = dashboard.compatibility.slice(0, 6).map((c) => ({
    name: c.jobTitle.length > 22 ? `${c.jobTitle.slice(0, 20)}..` : c.jobTitle,
    score: c.overallScore,
  }));

  const topScore = dashboard.compatibility[0]?.overallScore ?? null;
  const kScore = dashboard.knowledgeSummary.overallScore;
  const aScore = dashboard.aptitudeSummary.overallScore;

  return (
    <div className="space-y-6">
      {/* Header summary strip */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="flex items-center gap-4 min-w-0">
          {dashboard.profile?.avatarUrl ? (
            <img
              src={dashboard.profile.avatarUrl}
              alt={dashboard.user.fullName}
              referrerPolicy="no-referrer"
              className="w-14 h-14 rounded-full object-cover border border-slate-200 shrink-0"
            />
          ) : (
            <div className="w-14 h-14 rounded-full bg-slate-100 border border-slate-200 flex items-center justify-center text-lg font-bold text-[#1E3A8A] shrink-0">
              {(dashboard.user.fullName || 'C').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>{isPreview ? 'Sample Profile Preview (Read-Only)' : 'Candidate Workspace'}</span>
              <span aria-hidden="true">·</span>
              <span>{dashboard.user.institutionName || 'Independent Candidate'}</span>
              {dashboard.user.department && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{dashboard.user.department}</span>
                </>
              )}
            </div>
            <h1 className="text-xl lg:text-2xl font-bold text-[#0F172A] truncate mt-0.5">
              {dashboard.user.fullName || 'Welcome to CareerIQ'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!isPreview && dashboard.completionPercentage < 30 && (
            <button
              onClick={onCloneSample}
              disabled={cloning}
              className="px-4 py-2 text-xs font-semibold text-[#0F172A] bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              {cloning ? 'Loading Sample...' : 'Load Sample Assessment Data'}
            </button>
          )}
          <button
            onClick={() => onNavigate('report')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Download Career Report
          </button>
        </div>
      </div>

      {/* 4-column flat KPI strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Assessment Completion</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-2">
            {dashboard.completionPercentage}%
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-full mt-3 overflow-hidden">
            <div className="h-full bg-[#1E3A8A] transition-all" style={{ width: `${dashboard.completionPercentage}%` }} />
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Subject Knowledge</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-2">
            {kScore !== null ? `${kScore}%` : 'Unassessed'}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {dashboard.knowledgeSummary.totalAttempts} evaluated attempts
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Aptitude Score</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-2">
            {aScore !== null ? `${aScore}%` : 'Unassessed'}
          </div>
          <div className="text-xs text-slate-500 mt-2">
            {dashboard.aptitudeSummary.totalAnswered}/{dashboard.aptitudeSummary.totalQuestions} questions
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500">Top Job Match</div>
          <div className="font-mono tabular-nums text-2xl font-semibold text-[#15803D] mt-2">
            {topScore !== null ? `${topScore.toFixed(1)}%` : 'Pending'}
          </div>
          <div className="text-xs text-slate-500 mt-2 truncate">
            {dashboard.compatibility[0]?.jobTitle || 'Run compatibility check'}
          </div>
        </div>
      </div>

      {/* Main split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#0F172A]">Top Job Compatibility Snapshot</h2>
              <p className="text-xs text-slate-500 mt-0.5">Weighted scores across measured evidence dimensions</p>
            </div>
            <button
              onClick={() => onNavigate('compatibility')}
              className="text-xs font-semibold text-[#1E3A8A] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              View all {dashboard.compatibility.length}
            </button>
          </div>
          {topRolesChart.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topRolesChart} layout="vertical" margin={{ left: 10, right: 20, top: 5, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" horizontal={false} />
                  <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                  <YAxis type="category" dataKey="name" width={145} tick={{ fontSize: 11, fill: '#334155' }} />
                  <Tooltip formatter={(val) => [`${Number(val).toFixed(1)}%`, 'Compatibility']} />
                  <Bar dataKey="score" fill="#1E3A8A" radius={[0, 4, 4, 0]} barSize={20} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-52 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-lg p-6">
              <p className="text-sm font-medium text-slate-700">No job matches computed yet</p>
              <p className="text-xs text-slate-500 mt-1 mb-4">Complete assessments or load sample data to inspect compatibility rankings.</p>
              <button
                onClick={() => onNavigate('compatibility')}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer"
              >
                Open Compatibility Engine
              </button>
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-[#0F172A] mb-1">Pending Modules &amp; Next Steps</h2>
          <p className="text-xs text-slate-500 mb-4">
            {pending.length === 0 ? 'All core assessment modules are complete.' : `${pending.length} modules ready for completion`}
          </p>
          <ul className="divide-y divide-slate-100">
            {modules.slice(0, 8).map((m) => {
              const done = Boolean(dashboard.completedModules[m.key]);
              return (
                <li key={m.key}>
                  <button
                    onClick={() => onNavigate(m.tab)}
                    className="w-full py-2.5 flex items-center justify-between text-left hover:bg-slate-50 px-2 rounded-md transition-colors cursor-pointer"
                  >
                    <span className="text-sm text-slate-700 font-medium">{m.label}</span>
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${done ? 'text-[#15803D]' : 'text-slate-500'}`}>
                      {done ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Done</span>
                        </>
                      ) : (
                        <>
                          <span>Start</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>

      {/* Recent Assessment History */}
      {dashboard.history.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-[#0F172A] mb-3">Recent Assessment Activity</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 pr-4 font-medium">Module</th>
                  <th className="py-2 pr-4 font-medium">Event</th>
                  <th className="py-2 pr-4 font-medium text-right">Score</th>
                  <th className="py-2 font-medium text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {dashboard.history.slice(0, 6).map((h) => (
                  <tr key={h.id}>
                    <td className="py-2.5 pr-4 font-medium text-[#0F172A]">{h.moduleName}</td>
                    <td className="py-2.5 pr-4 text-slate-600">{h.eventType.replace(/_/g, ' ')}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-700">
                      {h.scoreSnapshot !== null ? `${Number(h.scoreSnapshot).toFixed(1)}` : '—'}
                    </td>
                    <td className="py-2.5 text-right text-xs text-slate-500 font-mono tabular-nums">
                      {new Date(h.createdAt).toLocaleDateString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

interface ProfileProps {
  dashboard: DashboardPayload;
  isPreview: boolean;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export function ProfilePanel({ dashboard, isPreview, onRefresh, onNotify }: ProfileProps) {
  const [fullName, setFullName] = useState(dashboard.user.fullName || '');
  const [age, setAge] = useState(dashboard.profile?.age ? String(dashboard.profile.age) : '');
  const [gender, setGender] = useState(dashboard.profile?.gender || '');
  const [location, setLocation] = useState(dashboard.profile?.location || '');
  const [phone, setPhone] = useState(dashboard.profile?.phone || '');
  const [careerStage, setCareerStage] = useState(dashboard.profile?.careerStage || 'college_student');
  const [employmentStatus, setEmploymentStatus] = useState(dashboard.profile?.employmentStatus || 'student');
  const [languagesText, setLanguagesText] = useState((dashboard.profile?.languagesKnown || []).join(', '));
  const [certText, setCertText] = useState((dashboard.profile?.certifications || []).join(', '));
  const [bio, setBio] = useState(dashboard.profile?.bio || '');
  const [saving, setSaving] = useState(false);

  // Education form
  const [eduQual, setEduQual] = useState('B.E./B.Tech');
  const [eduInst, setEduInst] = useState('');
  const [eduUniv, setEduUniv] = useState('');
  const [eduSpec, setEduSpec] = useState('Mechanical Engineering');
  const [eduYear, setEduYear] = useState('2025');
  const [eduScoreType, setEduScoreType] = useState('CGPA');
  const [eduScoreVal, setEduScoreVal] = useState('');

  // Experience form
  const [expComp, setExpComp] = useState('');
  const [expRole, setExpRole] = useState('');
  const [expDomain, setExpDomain] = useState('');
  const [expStart, setExpStart] = useState('');
  const [expEnd, setExpEnd] = useState('');
  const [expDesc, setExpDesc] = useState('');

  // Document extraction
  const [docType, setDocType] = useState('resume');
  const [extracting, setExtracting] = useState(false);

  const handleSaveProfile = async () => {
    if (isPreview) return onNotify('Sign in with Google to save your personal profile.', true);
    setSaving(true);
    try {
      const res = await authFetch('/api/candidate/profile', {
        method: 'PUT',
        body: JSON.stringify({
          fullName,
          age: age ? Number(age) : null,
          gender,
          location,
          phone,
          careerStage,
          employmentStatus,
          languagesKnown: languagesText.split(',').map((s) => s.trim()).filter(Boolean),
          certifications: certText.split(',').map((s) => s.trim()).filter(Boolean),
          bio,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed');
      await onRefresh();
      onNotify('Profile saved successfully.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save profile', true);
    } finally {
      setSaving(false);
    }
  };

  const handleAddEdu = async () => {
    if (isPreview) return onNotify('Sign in to add education details.', true);
    if (!eduInst.trim()) return onNotify('Institution name is required.', true);
    try {
      const res = await authFetch('/api/candidate/education', {
        method: 'POST',
        body: JSON.stringify({
          qualification: eduQual,
          institution: eduInst,
          university: eduUniv,
          specialization: eduSpec,
          graduationYear: eduYear ? Number(eduYear) : null,
          scoreType: eduScoreType,
          scoreValue: eduScoreVal,
          isPrimary: dashboard.educations.length === 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setEduInst('');
      setEduUniv('');
      setEduScoreVal('');
      await onRefresh();
      onNotify('Education record added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add education', true);
    }
  };

  const handleDeleteEdu = async (id: number) => {
    if (isPreview) return;
    await authFetch(`/api/candidate/education/${id}`, { method: 'DELETE' });
    await onRefresh();
  };

  const handleAddExp = async () => {
    if (isPreview) return onNotify('Sign in to add experience.', true);
    if (!expComp.trim() || !expRole.trim()) return onNotify('Company and role title are required.', true);
    try {
      const res = await authFetch('/api/candidate/experience', {
        method: 'POST',
        body: JSON.stringify({
          company: expComp,
          roleTitle: expRole,
          domain: expDomain,
          startDate: expStart,
          endDate: expEnd,
          description: expDesc,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      setExpComp('');
      setExpRole('');
      setExpDomain('');
      setExpDesc('');
      await onRefresh();
      onNotify('Work experience added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add experience', true);
    }
  };

  const handleUploadExtract = async (file: File | null) => {
    if (!file) return;
    if (isPreview) return onNotify('Sign in to upload and extract resumes.', true);
    if (!dashboard.user.consentGiven) {
      return onNotify('Please enable data processing consent in Consent & Privacy before uploading documents.', true);
    }
    setExtracting(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('docType', docType);
      const res = await authFetch('/api/candidate/documents/extract', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Extraction failed');
      await onRefresh();
      onNotify('Document extracted! Review and confirm before adding details to your profile.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Document extraction failed', true);
    } finally {
      setExtracting(false);
    }
  };

  const handleConfirmDoc = async (docId: number) => {
    try {
      const res = await authFetch(`/api/candidate/documents/${docId}/confirm`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      await onRefresh();
      onNotify('Extracted details confirmed and merged into your profile.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to confirm document', true);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h1 className="text-xl font-bold text-[#0F172A]">My Profile &amp; Resume</h1>
            <p className="text-sm text-slate-500 mt-0.5">Personal background, educational records, experience, and document extraction</p>
          </div>
          <button
            onClick={handleSaveProfile}
            disabled={saving || isPreview}
            className="px-4 py-2 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
          >
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Full Name</span>
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Age</span>
            <input type="number" value={age} onChange={(e) => setAge(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Gender (Optional)</span>
            <input value={gender} onChange={(e) => setGender(e.target.value)} placeholder="Prefer not to specify" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Location</span>
            <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="City, State" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Phone</span>
            <input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Career Stage</span>
            <select value={careerStage} onChange={(e) => setCareerStage(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="class_12_student">Class 12 / School Student</option>
              <option value="college_student">College Student</option>
              <option value="graduate">Recent Graduate</option>
              <option value="fresher">Fresher / Job Seeker</option>
              <option value="postgraduate">Postgraduate Student</option>
              <option value="experienced">Experienced Professional</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Employment Status</span>
            <select value={employmentStatus} onChange={(e) => setEmploymentStatus(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="student">Student</option>
              <option value="fresher">Fresher seeking role</option>
              <option value="employed">Employed</option>
              <option value="career_break">Returning / Career switch</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Languages Known (comma-separated)</span>
            <input value={languagesText} onChange={(e) => setLanguagesText(e.target.value)} placeholder="English, Tamil, Hindi" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Certifications (comma-separated)</span>
            <input value={certText} onChange={(e) => setCertText(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </label>
        </div>
        <label className="block mt-4">
          <span className="text-xs font-medium text-slate-600">Career Summary / Bio</span>
          <textarea rows={2} value={bio} onChange={(e) => setBio(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
        </label>
      </div>

      {/* Document Upload + AI Extraction */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">Resume &amp; Document Upload (AI Extraction)</h2>
            <p className="text-xs text-slate-500 mt-0.5">Upload PDF, DOCX, or TXT (max 8 MB). Extracted data always requires your confirmation before updating your profile.</p>
          </div>
          <div className="flex items-center gap-3">
            <select value={docType} onChange={(e) => setDocType(e.target.value)} className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white">
              <option value="resume">Resume</option>
              <option value="certificate">Academic Certificate</option>
              <option value="marksheet">Mark Sheet</option>
              <option value="project">Project Document</option>
              <option value="certification">Certification</option>
            </select>
            <label className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-[#0F172A] hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0">
              {extracting ? <Upload className="w-3.5 h-3.5" /> : <FileUp className="w-3.5 h-3.5" />}
              <span>{extracting ? 'Extracting...' : 'Upload & Extract'}</span>
              <input
                type="file"
                accept=".pdf,.docx,.txt"
                disabled={extracting || isPreview}
                className="hidden"
                onChange={(e) => handleUploadExtract(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
        </div>

        {dashboard.documents.length === 0 ? (
          <div className="text-xs text-slate-500 py-4 border-t border-slate-100">
            No documents uploaded yet. Make sure consent is enabled in Consent &amp; Privacy before uploading.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 border-t border-slate-100">
            {dashboard.documents.map((doc) => (
              <div key={doc.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-medium text-[#0F172A]">{doc.fileName}</div>
                  <div className="text-xs text-slate-500">
                    {doc.docType} · {(doc.fileSize / 1024).toFixed(1)} KB · {doc.extractionConfirmed ? 'Confirmed & merged' : 'Awaiting your confirmation'}
                  </div>
                </div>
                {!doc.extractionConfirmed && !isPreview && (
                  <button
                    onClick={() => handleConfirmDoc(doc.id)}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-green-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Confirm &amp; Apply to Profile
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Education Records */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-[#0F172A] mb-4">Educational Qualifications</h2>
        <div className="divide-y divide-slate-100 mb-5">
          {dashboard.educations.map((ed) => (
            <div key={ed.id} className="py-3 flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold text-[#0F172A]">
                  {ed.qualification} — {ed.specialization}
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {ed.institution}{ed.university ? ` · ${ed.university}` : ''}{ed.graduationYear ? ` · ${ed.graduationYear}` : ''}{ed.scoreValue ? ` · ${ed.scoreValue} ${ed.scoreType}` : ''}
                </div>
              </div>
              {!isPreview && (
                <button onClick={() => handleDeleteEdu(ed.id)} className="p-2 text-slate-400 hover:text-red-600 cursor-pointer" title="Remove">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-4 border-t border-slate-100">
          <select value={eduQual} onChange={(e) => setEduQual(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
            {['Class 12', 'Diploma', 'B.E./B.Tech', 'B.Sc.', 'B.Com.', 'BBA', 'BCA', 'M.E./M.Tech', 'M.Sc.', 'MBA', 'MCA', 'Other'].map((q) => (
              <option key={q} value={q}>{q}</option>
            ))}
          </select>
          <input value={eduSpec} onChange={(e) => setEduSpec(e.target.value)} placeholder="Specialization" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={eduInst} onChange={(e) => setEduInst(e.target.value)} placeholder="Institution / College" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={eduUniv} onChange={(e) => setEduUniv(e.target.value)} placeholder="University / Board" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input type="number" value={eduYear} onChange={(e) => setEduYear(e.target.value)} placeholder="Grad Year" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums" />
          <select value={eduScoreType} onChange={(e) => setEduScoreType(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
            <option value="CGPA">CGPA</option>
            <option value="Percentage">Percentage</option>
          </select>
          <input value={eduScoreVal} onChange={(e) => setEduScoreVal(e.target.value)} placeholder="Score (e.g. 8.3)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums" />
          <button
            onClick={handleAddEdu}
            disabled={isPreview}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Education</span>
          </button>
        </div>
      </div>

      {/* Work Experience */}
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="text-base font-semibold text-[#0F172A] mb-4">Work Experience &amp; Internships</h2>
        <div className="divide-y divide-slate-100 mb-5">
          {dashboard.experiences.map((ex) => (
            <div key={ex.id} className="py-3">
              <div className="text-sm font-semibold text-[#0F172A]">{ex.roleTitle} — {ex.company}</div>
              <div className="text-xs text-slate-500 mt-0.5">{ex.domain} · {ex.startDate} to {ex.isCurrent ? 'Present' : ex.endDate}</div>
              {ex.description && <p className="text-xs text-slate-600 mt-1">{ex.description}</p>}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-4 border-t border-slate-100">
          <input value={expComp} onChange={(e) => setExpComp(e.target.value)} placeholder="Company" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={expRole} onChange={(e) => setExpRole(e.target.value)} placeholder="Role Title" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input value={expDomain} onChange={(e) => setExpDomain(e.target.value)} placeholder="Domain" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input type="date" value={expStart} onChange={(e) => setExpStart(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <input type="date" value={expEnd} onChange={(e) => setExpEnd(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          <button onClick={handleAddExp} disabled={isPreview} className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-sm font-semibold text-white bg-[#1E3A8A] rounded-lg disabled:opacity-50 cursor-pointer">
            <Plus className="w-4 h-4" />
            <span>Add Experience</span>
          </button>
        </div>
      </div>
    </div>
  );
}
