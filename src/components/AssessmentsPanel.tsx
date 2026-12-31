import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Globe2, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  PolarAngleAxis,
  PolarGrid,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DashboardPayload } from '../types.ts';
import { authFetch } from '../lib/firebase.ts';

interface SharedProps {
  dashboard: DashboardPayload;
  isPreview: boolean;
  language: string;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

// ==================== PERSONALITY & BEHAVIOURAL ====================

export function PersonalityPanel({ dashboard, isPreview, language, onRefresh, onNotify }: SharedProps) {
  const [questions, setQuestions] = useState<Array<{
    id: number;
    questionCode: string;
    category: string;
    dimension: string;
    questionType: string;
    prompt: string;
    options: Array<{ label: string; value: string; score: number }>;
  }>>([]);
  const [answers, setAnswers] = useState<Record<number, { value: string; score: number }>>({});
  const [translated, setTranslated] = useState<Record<string, { text: string; options: string[] }>>({});
  const [translating, setTranslating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'personality' | 'behavioural' | 'workplace'>('all');

  useEffect(() => {
    if (isPreview) return;
    authFetch('/api/assessments/personality')
      .then((r) => r.json())
      .then((d) => {
        setQuestions(d.questions || []);
        const map: Record<number, { value: string; score: number }> = {};
        for (const resp of d.responses || []) {
          map[resp.questionId] = { value: resp.responseValue, score: resp.scoreNumeric };
        }
        setAnswers(map);
      })
      .catch(() => {});
  }, [isPreview]);

  const handleTranslateVisible = async () => {
    if (language === 'en' || isPreview) return;
    setTranslating(true);
    try {
      const subset = questions.filter((q) => categoryFilter === 'all' || q.category === categoryFilter).slice(0, 6);
      const nextMap: Record<string, { text: string; options: string[] }> = { ...translated };
      for (const q of subset) {
        if (nextMap[`${q.questionCode}:${language}`]) continue;
        const res = await authFetch('/api/translations/translate-question', {
          method: 'POST',
          body: JSON.stringify({
            resourceKey: `pq:${q.questionCode}`,
            targetLanguage: language,
            prompt: q.prompt,
            options: q.options.map((o) => o.label),
          }),
        });
        const data = await res.json();
        if (res.ok && data.translation) {
          nextMap[`${q.questionCode}:${language}`] = {
            text: data.translation.translatedText,
            options: data.translation.translatedOptions || [],
          };
        }
      }
      setTranslated(nextMap);
      onNotify('Questions translated and cached.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Translation failed', true);
    } finally {
      setTranslating(false);
    }
  };

  const handleSave = async () => {
    if (isPreview) return onNotify('Sign in to save assessment responses.', true);
    setSaving(true);
    try {
      const payload = Object.entries(answers).map(([qId, a]) => ({
        questionId: Number(qId),
        responseValue: a.value,
        scoreNumeric: a.score,
      }));
      const res = await authFetch('/api/assessments/personality', {
        method: 'POST',
        body: JSON.stringify({ answers: payload, languageUsed: language }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      await onRefresh();
      onNotify('Personality & behavioural responses saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', true);
    } finally {
      setSaving(false);
    }
  };

  const radarData = dashboard.personalitySummary.dimensions.slice(0, 10).map((d) => ({
    dimension: d.dimension.length > 14 ? `${d.dimension.slice(0, 12)}..` : d.dimension,
    score: d.score,
  }));

  const visibleQs = questions.filter((q) => categoryFilter === 'all' || q.category === categoryFilter);

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-xl font-bold text-[#0F172A]">Personality &amp; Behavioural Assessment</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Exploratory, non-clinical career assessment · Advisory only, never used to reject candidates
            </p>
          </div>
          {!isPreview && (
            <div className="flex items-center gap-2">
              {language !== 'en' && (
                <button
                  onClick={handleTranslateVisible}
                  disabled={translating}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Globe2 className="w-3.5 h-3.5" />
                  <span>{translating ? 'Translating...' : 'Translate Questions'}</span>
                </button>
              )}
              <button
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                {saving ? 'Saving...' : 'Save Responses'}
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-6 h-72">
            {radarData.length >= 3 ? (
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData}>
                  <PolarGrid stroke="#CBD5E1" />
                  <PolarAngleAxis dataKey="dimension" tick={{ fontSize: 10.5, fill: '#334155' }} />
                  <Radar name="Profile" dataKey="score" stroke="#1E3A8A" fill="#1E3A8A" fillOpacity={0.18} />
                  <Tooltip formatter={(v) => [`${v}%`, 'Score']} />
                </RadarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
                Answer at least 3 questions below to generate your radar profile.
              </div>
            )}
          </div>
          <div className="lg:col-span-6 space-y-4">
            <div className="p-4 rounded-lg bg-[#F6F8FA] border border-slate-200 text-xs text-slate-600">
              <strong className="text-[#0F172A]">Consistency Check:</strong> {dashboard.personalitySummary.consistencyStatus}
              <div className="mt-1">Answered: <span className="font-mono tabular-nums font-medium">{dashboard.personalitySummary.totalAnswered} / {dashboard.personalitySummary.totalQuestions}</span></div>
            </div>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <div className="font-semibold text-[#15803D] mb-1">Notable Strengths</div>
                <p className="text-slate-600">{dashboard.personalitySummary.strengths.join(', ') || 'Complete more items to view'}</p>
              </div>
              <div>
                <div className="font-semibold text-[#B45309] mb-1">Developing Areas</div>
                <p className="text-slate-600">{dashboard.personalitySummary.developmentAreas.join(', ') || 'Balanced profile'}</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {!isPreview && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-wrap items-center gap-2 mb-5">
            {(['all', 'personality', 'behavioural', 'workplace'] as const).map((cat) => (
              <button
                key={cat}
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${categoryFilter === cat ? 'bg-[#1E3A8A] text-white' : 'bg-slate-100 text-slate-600 hover:text-slate-900'}`}
              >
                {cat === 'all' ? 'All Items' : cat.charAt(0).toUpperCase() + cat.slice(1)}
              </button>
            ))}
          </div>

          <div className="divide-y divide-slate-100">
            {visibleQs.map((q, idx) => {
              const tr = translated[`${q.questionCode}:${language}`];
              const promptText = tr?.text || q.prompt;
              const currentVal = answers[q.id]?.value;
              return (
                <div key={q.id} className="py-4">
                  <div className="text-xs text-slate-500 mb-1">
                    {idx + 1}. {q.dimension} · {q.questionType.toUpperCase()}
                  </div>
                  <p className="text-sm font-medium text-[#0F172A] mb-3">{promptText}</p>
                  <div className="flex flex-wrap gap-2">
                    {q.options.map((opt, optIdx) => {
                      const label = tr?.options?.[optIdx] || opt.label;
                      const selected = currentVal === opt.value;
                      return (
                        <button
                          key={opt.value}
                          onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: { value: opt.value, score: opt.score } }))}
                          className={`px-3 py-1.5 text-xs rounded-lg border transition-colors cursor-pointer text-left ${selected ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'}`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// ==================== ADAPTIVE SUBJECT KNOWLEDGE ====================

export function KnowledgePanel({ dashboard, isPreview, language, onRefresh, onNotify }: SharedProps) {
  const [qualification, setQualification] = useState(dashboard.educations[0]?.qualification || 'B.E./B.Tech');
  const [specialization, setSpecialization] = useState(dashboard.educations[0]?.specialization || 'Mechanical Engineering');
  const [difficulty, setDifficulty] = useState('fundamental');
  const [format, setFormat] = useState<'mcq' | 'descriptive' | 'scenario' | 'numerical' | 'case_study'>('mcq');
  const [banks, setBanks] = useState<Array<{ id: number; specialization: string; title: string; qualification: string }>>([]);
  const [questions, setQuestions] = useState<Array<{
    id: number;
    subjectArea: string;
    topic?: string;
    difficulty: string;
    format: string;
    prompt: string;
    options: string[];
    markingRubric?: string;
    prerequisiteTopic?: string;
    maxScore: number;
    isAiGenerated: boolean;
  }>>([]);
  const [selectedQId, setSelectedQId] = useState<number | null>(null);
  const [submittedText, setSubmittedText] = useState('');
  const [generating, setGenerating] = useState(false);
  const [grading, setGrading] = useState(false);
  const [lastFeedback, setLastFeedback] = useState<{
    score: number;
    maxScore: number;
    feedback: string;
    nextDifficulty: string;
    prerequisiteGap?: string | null;
    rubric?: Array<{ criterion: string; earned: number; max: number; note: string }>;
  } | null>(null);

  const loadBank = async (spec = specialization) => {
    if (isPreview) return;
    const res = await authFetch(`/api/assessments/knowledge?specialization=${encodeURIComponent(spec)}`);
    const d = await res.json();
    if (res.ok) {
      setBanks(d.banks || []);
      setQuestions(d.questions || []);
      if (d.questions?.[0] && !selectedQId) setSelectedQId(d.questions[0].id);
    }
  };

  useEffect(() => {
    loadBank(specialization);
  }, [isPreview, specialization]);

  const handleGenerateAdaptive = async () => {
    if (isPreview) return onNotify('Sign in to generate adaptive questions.', true);
    setGenerating(true);
    try {
      const res = await authFetch('/api/assessments/knowledge/generate', {
        method: 'POST',
        body: JSON.stringify({
          qualification,
          specialization,
          difficulty,
          format,
          prerequisiteFocus: lastFeedback?.prerequisiteGap || undefined,
          languageCode: language,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Generation failed');
      setQuestions((prev) => [d.question, ...prev]);
      setSelectedQId(d.question.id);
      setSubmittedText('');
      onNotify(`Generated ${difficulty} ${format} question for ${specialization}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to generate question', true);
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmitAnswer = async () => {
    if (!selectedQId || !submittedText.trim()) return onNotify('Please enter or select an answer.', true);
    setGrading(true);
    try {
      const res = await authFetch('/api/assessments/knowledge/submit', {
        method: 'POST',
        body: JSON.stringify({
          questionId: selectedQId,
          submittedAnswer: submittedText,
          languageCode: language,
        }),
      });
      const d = await res.json();
      if (!res.ok) throw new Error(d.error || 'Evaluation failed');
      setLastFeedback({
        score: d.attempt.score,
        maxScore: d.attempt.maxScore,
        feedback: d.attempt.aiFeedback || '',
        nextDifficulty: d.nextSuggestedDifficulty,
        prerequisiteGap: d.prerequisiteGapToCheck,
        rubric: d.attempt.rubricBreakdown,
      });
      setDifficulty(d.nextSuggestedDifficulty || difficulty);
      setSubmittedText('');
      await onRefresh();
      onNotify(`Evaluated: ${d.attempt.score}/${d.attempt.maxScore}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Evaluation failed', true);
    } finally {
      setGrading(false);
    }
  };

  const activeQ = questions.find((q) => q.id === selectedQId) || null;
  const k = dashboard.knowledgeSummary;
  const depthChart = [
    { level: 'Fundamentals', score: k.fundamentals ?? 0 },
    { level: 'Intermediate', score: k.intermediate ?? 0 },
    { level: 'Advanced', score: k.advanced ?? 0 },
    { level: 'Practical', score: k.practical ?? 0 },
    { level: 'Analytical', score: k.analytical ?? 0 },
    { level: 'Domain', score: k.domainExpertise ?? 0 },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h1 className="text-xl font-bold text-[#0F172A]">Subject Knowledge Depth Assessment</h1>
        <p className="text-xs text-slate-500 mt-0.5 mb-5">
          Measures actual subject mastery independently of degree title or self-reported confidence
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={depthChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="level" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip formatter={(v) => [`${v}%`, 'Measured Score']} />
                <Bar dataKey="score" fill="#1E3A8A" radius={[4, 4, 0, 0]} barSize={32} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="lg:col-span-5 space-y-3 text-sm">
            <div className="p-4 rounded-lg bg-[#F6F8FA] border border-slate-200">
              <div className="text-xs text-slate-500">Overall Knowledge Score</div>
              <div className="font-mono tabular-nums text-2xl font-semibold text-[#0F172A] mt-1">
                {k.overallScore !== null ? `${k.overallScore}%` : 'Unassessed'}
              </div>
              <div className="text-xs text-slate-500 mt-1">{k.totalAttempts} graded attempts</div>
            </div>
            <div className="text-xs space-y-1.5">
              <div><span className="font-semibold text-[#15803D]">Strong Subjects:</span> {k.strongSubjects.join(', ') || 'None yet'}</div>
              <div><span className="font-semibold text-[#B45309]">Weak Subjects:</span> {k.weakSubjects.join(', ') || 'None identified'}</div>
              <div><span className="font-semibold text-[#B91C1C]">Missing Prerequisites:</span> {k.missingFoundations.join(', ') || 'None flagged'}</div>
            </div>
          </div>
        </div>
      </div>

      {!isPreview && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A]">Adaptive Exam Controls</h2>
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Qualification</span>
              <select value={qualification} onChange={(e) => setQualification(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                {['Class 12', 'Diploma', 'B.E./B.Tech', 'B.Sc.', 'B.Com.', 'BBA', 'BCA', 'M.E./M.Tech', 'MBA', 'MCA'].map((q) => (
                  <option key={q} value={q}>{q}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Specialization</span>
              <select value={specialization} onChange={(e) => setSpecialization(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                <option value="Mechanical Engineering">Mechanical Engineering</option>
                <option value="Computer Science">Computer Science</option>
                <option value="Electronics and Communication">Electronics and Communication</option>
                <option value="PCM">Class 12 PCM Foundation</option>
                {banks.filter((b) => !['Mechanical Engineering', 'Computer Science', 'Electronics and Communication', 'PCM'].includes(b.specialization)).map((b) => (
                  <option key={b.id} value={b.specialization}>{b.specialization}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Difficulty</span>
                <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs bg-white">
                  {['fundamental', 'intermediate', 'advanced', 'practical', 'analytical', 'industry', 'emerging'].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-xs font-medium text-slate-600">Format</span>
                <select value={format} onChange={(e) => setFormat(e.target.value as typeof format)} className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-2 text-xs bg-white">
                  <option value="mcq">MCQ</option>
                  <option value="descriptive">Descriptive</option>
                  <option value="scenario">Scenario</option>
                  <option value="numerical">Numerical</option>
                  <option value="case_study">Case Study</option>
                </select>
              </label>
            </div>
            <button
              onClick={handleGenerateAdaptive}
              disabled={generating}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg disabled:opacity-50 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{generating ? 'Generating Question...' : 'Generate Adaptive Question'}</span>
            </button>

            <div className="pt-3 border-t border-slate-100">
              <div className="text-xs font-medium text-slate-500 mb-2">Question Bank ({questions.length})</div>
              <ul className="space-y-1 max-h-60 overflow-y-auto">
                {questions.map((q) => (
                  <li key={q.id}>
                    <button
                      onClick={() => { setSelectedQId(q.id); setSubmittedText(''); setLastFeedback(null); }}
                      className={`w-full text-left px-2.5 py-2 rounded-md text-xs transition-colors cursor-pointer ${selectedQId === q.id ? 'bg-blue-50 text-[#1E3A8A] font-medium' : 'text-slate-600 hover:bg-slate-50'}`}
                    >
                      <div className="truncate">{q.subjectArea} · {q.difficulty}</div>
                      <div className="text-[11px] text-slate-400 truncate">{q.prompt}</div>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            {activeQ ? (
              <>
                <div className="text-xs text-slate-500">
                  {activeQ.subjectArea} · {activeQ.difficulty} · {activeQ.format.toUpperCase()} · Max {activeQ.maxScore} marks
                  {activeQ.isAiGenerated && ' · AI-Generated'}
                </div>
                <p className="text-base font-medium text-[#0F172A] leading-relaxed">{activeQ.prompt}</p>
                {activeQ.markingRubric && activeQ.format !== 'mcq' && (
                  <div className="text-xs text-slate-600 bg-[#F6F8FA] border border-slate-200 rounded-lg p-3">
                    <strong>Transparent Marking Rubric:</strong> {activeQ.markingRubric}
                  </div>
                )}

                {activeQ.format === 'mcq' && activeQ.options?.length > 0 ? (
                  <div className="space-y-2">
                    {activeQ.options.map((opt) => (
                      <button
                        key={opt}
                        onClick={() => setSubmittedText(opt)}
                        className={`w-full text-left px-4 py-3 text-sm rounded-lg border transition-colors cursor-pointer ${submittedText === opt ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A] font-medium' : 'border-slate-200 hover:bg-slate-50 text-slate-700'}`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                ) : (
                  <textarea
                    rows={5}
                    value={submittedText}
                    onChange={(e) => setSubmittedText(e.target.value)}
                    placeholder="Write your technical explanation, derivation, or scenario analysis here..."
                    className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm"
                  />
                )}

                <button
                  onClick={handleSubmitAnswer}
                  disabled={grading}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0F172A] hover:bg-slate-800 rounded-lg disabled:opacity-50 cursor-pointer"
                >
                  {grading ? 'Evaluating...' : 'Submit & Evaluate Answer'}
                </button>

                {lastFeedback && (
                  <div className="p-4 rounded-lg border border-slate-200 bg-[#F6F8FA] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold text-[#0F172A]">Evaluation Result</span>
                      <span className="font-mono tabular-nums text-sm font-bold text-[#1E3A8A]">
                        {lastFeedback.score} / {lastFeedback.maxScore}
                      </span>
                    </div>
                    <p className="text-xs text-slate-700 leading-relaxed">{lastFeedback.feedback}</p>
                    {lastFeedback.rubric && lastFeedback.rubric.length > 0 && (
                      <ul className="text-xs text-slate-600 space-y-1 pt-2 border-t border-slate-200">
                        {lastFeedback.rubric.map((r, i) => (
                          <li key={i} className="flex justify-between gap-4">
                            <span>{r.criterion} — {r.note}</span>
                            <span className="font-mono tabular-nums shrink-0">{r.earned}/{r.max}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="text-xs text-slate-500 pt-1">
                      Adaptive next difficulty suggestion: <strong>{lastFeedback.nextDifficulty}</strong>
                      {lastFeedback.prerequisiteGap && ` · Check prerequisite: ${lastFeedback.prerequisiteGap}`}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="text-sm text-slate-500">Select a question from the bank or click Generate Adaptive Question.</div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ==================== APTITUDE TEST ====================

export function AptitudePanel({ dashboard, isPreview, language, onRefresh, onNotify }: SharedProps) {
  const [questions, setQuestions] = useState<Array<{ id: number; domain: string; difficulty: string; prompt: string; options: string[] }>>([]);
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isPreview) return;
    authFetch('/api/assessments/aptitude')
      .then((r) => r.json())
      .then((d) => {
        setQuestions(d.questions || []);
        const map: Record<number, string> = {};
        for (const resp of d.responses || []) map[resp.questionId] = resp.selectedAnswer;
        setAnswers(map);
      })
      .catch(() => {});
  }, [isPreview]);

  const handleSubmit = async () => {
    if (isPreview) return;
    setSubmitting(true);
    try {
      const payload = Object.entries(answers).map(([qId, selectedAnswer]) => ({
        questionId: Number(qId),
        selectedAnswer,
      }));
      const res = await authFetch('/api/assessments/aptitude', {
        method: 'POST',
        body: JSON.stringify({ answers: payload, languageUsed: language }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      await onRefresh();
      onNotify('Aptitude test graded and saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to submit aptitude test', true);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
          <div>
            <h1 className="text-xl font-bold text-[#0F172A]">Aptitude &amp; Cognitive Reasoning Assessment</h1>
            <p className="text-xs text-slate-500 mt-0.5">Quantitative · Logical · Verbal · Spatial · Abstract · Attention · Decision-Making · Scientific</p>
          </div>
          {!isPreview && (
            <button onClick={handleSubmit} disabled={submitting} className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] hover:bg-[#1E40AF] rounded-lg cursor-pointer whitespace-nowrap shrink-0">
              {submitting ? 'Grading...' : 'Submit & Grade Aptitude'}
            </button>
          )}
        </div>

        <div className="h-64">
          {dashboard.aptitudeSummary.domains.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dashboard.aptitudeSummary.domains}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="domain" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip formatter={(v) => [`${v}%`, 'Accuracy']} />
                <Bar dataKey="score" fill="#0F766E" radius={[4, 4, 0, 0]} barSize={30} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-lg">
              Submit answers below to see domain-by-domain performance.
            </div>
          )}
        </div>
      </div>

      {!isPreview && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 divide-y divide-slate-100">
          {questions.map((q, idx) => (
            <div key={q.id} className="py-4">
              <div className="text-xs text-slate-500 mb-1">
                {idx + 1}. {q.domain.replace(/_/g, ' ')} · {q.difficulty}
              </div>
              <p className="text-sm font-medium text-[#0F172A] mb-3">{q.prompt}</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {q.options.map((opt) => (
                  <button
                    key={opt}
                    onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                    className={`px-3.5 py-2 text-xs text-left rounded-lg border cursor-pointer transition-colors ${answers[q.id] === opt ? 'border-[#1E3A8A] bg-blue-50 text-[#1E3A8A] font-medium' : 'border-slate-200 hover:bg-slate-50 text-slate-700'}`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ==================== SKILLS & EVIDENCE ====================

export function SkillsPanel({ dashboard, isPreview, onRefresh, onNotify }: SharedProps) {
  const [skillName, setSkillName] = useState('');
  const [category, setCategory] = useState<'technical' | 'soft' | 'domain_tool'>('technical');
  const [selfLevel, setSelfLevel] = useState(65);
  const [assessedLevel, setAssessedLevel] = useState('');
  const [source, setSource] = useState<'self_declared' | 'knowledge_verified' | 'project_demonstrated' | 'professionally_verified'>('self_declared');
  const [evidence, setEvidence] = useState('');

  const handleAdd = async () => {
    if (isPreview) return onNotify('Sign in to add skills.', true);
    if (!skillName.trim()) return onNotify('Enter a skill name.', true);
    try {
      const res = await authFetch('/api/candidate/skills', {
        method: 'POST',
        body: JSON.stringify({
          skillName,
          category,
          selfReportedLevel: selfLevel,
          assessedLevel: assessedLevel ? Number(assessedLevel) : null,
          assessmentSource: source,
          evidenceNotes: evidence,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      setSkillName('');
      setAssessedLevel('');
      setEvidence('');
      await onRefresh();
      onNotify('Skill added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add skill', true);
    }
  };

  const chartData = dashboard.skills.slice(0, 10).map((s) => ({
    name: s.skillName.length > 14 ? `${s.skillName.slice(0, 12)}..` : s.skillName,
    selfReported: s.selfReportedLevel,
    assessed: s.assessedLevel ?? 0,
  }));

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-xl p-6">
        <h1 className="text-xl font-bold text-[#0F172A]">Skills &amp; Competency Evidence</h1>
        <p className="text-xs text-slate-500 mt-0.5 mb-4">Explicitly separates self-declared skills from verified project, knowledge-test, or professional evidence</p>

        {chartData.length > 0 && (
          <div className="h-64 mb-6">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 10.5, fill: '#475569' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="selfReported" name="Self-Declared" fill="#94A3B8" radius={[3, 3, 0, 0]} />
                <Bar dataKey="assessed" name="Assessed / Verified" fill="#1E3A8A" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="text-xs text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2 pr-4 font-medium">Skill</th>
                <th className="py-2 pr-4 font-medium">Category</th>
                <th className="py-2 pr-4 font-medium text-right">Self-Declared</th>
                <th className="py-2 pr-4 font-medium text-right">Assessed</th>
                <th className="py-2 pr-4 font-medium">Evidence Tier</th>
                <th className="py-2 font-medium text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {dashboard.skills.map((s) => (
                <tr key={s.id}>
                  <td className="py-2.5 pr-4 font-medium text-[#0F172A]">{s.skillName}</td>
                  <td className="py-2.5 pr-4 text-slate-600">{s.category.replace(/_/g, ' ')}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{s.selfReportedLevel}%</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-[#1E3A8A]">
                    {s.assessedLevel !== null ? `${s.assessedLevel}%` : 'Unassessed'}
                  </td>
                  <td className={`py-2.5 pr-4 text-xs font-medium ${s.verified ? 'text-[#15803D]' : 'text-slate-500'}`}>
                    {s.assessmentSource.replace(/_/g, ' ')}
                  </td>
                  <td className="py-2.5 text-right">
                    {!isPreview && (
                      <button
                        onClick={async () => { await authFetch(`/api/candidate/skills/${s.id}`, { method: 'DELETE' }); await onRefresh(); }}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4 inline" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {!isPreview && (
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-sm font-semibold text-[#0F172A] mb-3">Add Skill &amp; Supporting Evidence</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input value={skillName} onChange={(e) => setSkillName(e.target.value)} placeholder="Skill (e.g. SolidWorks, SQL)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
            <select value={category} onChange={(e) => setCategory(e.target.value as typeof category)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="technical">Technical Skill</option>
              <option value="domain_tool">Domain Tool / Software</option>
              <option value="soft">Soft Skill</option>
            </select>
            <select value={source} onChange={(e) => setSource(e.target.value as typeof source)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="self_declared">1. Self-declared</option>
              <option value="knowledge_verified">2. Knowledge-test verified</option>
              <option value="project_demonstrated">3. Project-demonstrated</option>
              <option value="professionally_verified">4. Professionally verified</option>
            </select>
            <input type="number" value={selfLevel} onChange={(e) => setSelfLevel(Number(e.target.value))} placeholder="Self % (0–100)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums" />
            <input type="number" value={assessedLevel} onChange={(e) => setAssessedLevel(e.target.value)} placeholder="Assessed % (optional)" className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums" />
            <input value={evidence} onChange={(e) => setEvidence(e.target.value)} placeholder="Project link / cert / evidence note" className="rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <button onClick={handleAdd} className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer">
            <Plus className="w-3.5 h-3.5" />
            <span>Add Skill Record</span>
          </button>
        </div>
      )}
    </div>
  );
}

// ==================== CAREER PREFERENCES ====================

const ALL_INDUSTRIES = ['IT and Software', 'Core Engineering', 'Aerospace', 'Automotive', 'Manufacturing', 'Banking and Finance', 'Government', 'Healthcare', 'Education', 'Research and Development', 'Entrepreneurship', 'Management', 'Defence'];
const ALL_ROLES = ['Technical Engineer', 'Software Developer', 'Data Analyst', 'Research Engineer', 'Project Manager', 'Business Analyst', 'Design Engineer', 'Operations Manager', 'Teaching Professional', 'Government Officer', 'Entrepreneur', 'Consultant'];
const ALL_ENVS = ['Office', 'Field-based', 'Laboratory', 'Remote', 'Hybrid', 'Industrial'];
const DEFAULT_PRIORITIES = ['Salary', 'Job security', 'Career growth', 'Work-life balance', 'Innovation', 'Social impact', 'Leadership', 'International opportunities', 'Learning opportunities'];

export function PreferencesPanel({ dashboard, isPreview, onRefresh, onNotify }: SharedProps) {
  const pref = dashboard.preferences;
  const [industries, setIndustries] = useState<string[]>(pref?.industryPreferences ?? []);
  const [roles, setRoles] = useState<string[]>(pref?.rolePreferences ?? []);
  const [envs, setEnvs] = useState<string[]>(pref?.workEnvironments ?? []);
  const [priorities, setPriorities] = useState<string[]>(pref?.careerPrioritiesRanked?.length ? pref.careerPrioritiesRanked : DEFAULT_PRIORITIES);
  const [sector, setSector] = useState(pref?.sectorPreference ?? 'both');
  const [relocate, setRelocate] = useState(pref?.relocate ?? true);
  const [higherEd, setHigherEd] = useState(pref?.higherEducation ?? false);
  const [salMin, setSalMin] = useState(pref?.salaryExpectationMin ? String(pref.salaryExpectationMin) : '');
  const [salMax, setSalMax] = useState(pref?.salaryExpectationMax ? String(pref.salaryExpectationMax) : '');
  const [saving, setSaving] = useState(false);

  const toggle = (list: string[], setList: (v: string[]) => void, item: string) => {
    setList(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const movePriority = (idx: number, dir: -1 | 1) => {
    const next = [...priorities];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setPriorities(next);
  };

  const handleSave = async () => {
    if (isPreview) return onNotify('Sign in to save career preferences.', true);
    setSaving(true);
    try {
      const res = await authFetch('/api/candidate/preferences', {
        method: 'PUT',
        body: JSON.stringify({
          industryPreferences: industries,
          rolePreferences: roles,
          workEnvironments: envs,
          careerPrioritiesRanked: priorities,
          sectorPreference: sector,
          relocate,
          higherEducation: higherEd,
          salaryExpectationMin: salMin ? Number(salMin) : null,
          salaryExpectationMax: salMax ? Number(salMax) : null,
        }),
      });
      if (!res.ok) throw new Error((await res.json()).error);
      await onRefresh();
      onNotify('Career preferences saved. Recalculate Job Compatibility to reflect updates.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed', true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-[#0F172A]">Career Interests &amp; Job Preferences</h1>
          <p className="text-xs text-slate-500 mt-0.5">Select preferred industries, roles, work environments, and rank your career priorities</p>
        </div>
        {!isPreview && (
          <button onClick={handleSave} disabled={saving} className="px-4 py-2 text-xs font-semibold text-white bg-[#1E3A8A] rounded-lg cursor-pointer">
            {saving ? 'Saving...' : 'Save Preferences'}
          </button>
        )}
      </div>

      <div>
        <h2 className="text-sm font-semibold text-[#0F172A] mb-2">Industry Preferences</h2>
        <div className="flex flex-wrap gap-2">
          {ALL_INDUSTRIES.map((i) => (
            <button key={i} onClick={() => !isPreview && toggle(industries, setIndustries, i)} className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${industries.includes(i) ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]' : 'bg-white text-slate-700 border-slate-200'}`}>
              {i}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-[#0F172A] mb-2">Role Preferences</h2>
        <div className="flex flex-wrap gap-2">
          {ALL_ROLES.map((r) => (
            <button key={r} onClick={() => !isPreview && toggle(roles, setRoles, r)} className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${roles.includes(r) ? 'bg-[#1E3A8A] text-white border-[#1E3A8A]' : 'bg-white text-slate-700 border-slate-200'}`}>
              {r}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h2 className="text-sm font-semibold text-[#0F172A] mb-2">Work Environment</h2>
        <div className="flex flex-wrap gap-2">
          {ALL_ENVS.map((env) => (
            <button key={env} onClick={() => !isPreview && toggle(envs, setEnvs, env)} className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${envs.includes(env) ? 'bg-[#0F172A] text-white border-[#0F172A]' : 'bg-white text-slate-700 border-slate-200'}`}>
              {env}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-slate-100">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A] mb-2">Ranked Career Priorities (1 = highest)</h2>
          <ol className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
            {priorities.map((p, idx) => (
              <li key={p} className="px-3 py-2 flex items-center justify-between text-xs">
                <span><strong className="font-mono mr-2">{idx + 1}.</strong>{p}</span>
                {!isPreview && (
                  <span className="flex items-center gap-1">
                    <button onClick={() => movePriority(idx, -1)} className="p-1 text-slate-400 hover:text-[#0F172A] cursor-pointer"><ArrowUp className="w-3.5 h-3.5" /></button>
                    <button onClick={() => movePriority(idx, 1)} className="p-1 text-slate-400 hover:text-[#0F172A] cursor-pointer"><ArrowDown className="w-3.5 h-3.5" /></button>
                  </span>
                )}
              </li>
            ))}
          </ol>
        </div>

        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Sector Preference</span>
              <select value={sector} onChange={(e) => setSector(e.target.value)} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
                <option value="both">Both Public &amp; Private</option>
                <option value="private">Private Sector</option>
                <option value="government">Government / PSU</option>
              </select>
            </label>
            <div className="space-y-2 pt-4 text-xs text-slate-700">
              <label className="flex items-center gap-2"><input type="checkbox" checked={relocate} onChange={(e) => setRelocate(e.target.checked)} /> Willing to relocate</label>
              <label className="flex items-center gap-2"><input type="checkbox" checked={higherEd} onChange={(e) => setHigherEd(e.target.checked)} /> Open to higher studies</label>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Expected Min (Annual ₹)</span>
              <input type="number" value={salMin} onChange={(e) => setSalMin(e.target.value)} placeholder="500000" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums" />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Expected Max (Annual ₹)</span>
              <input type="number" value={salMax} onChange={(e) => setSalMax(e.target.value)} placeholder="900000" className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono tabular-nums" />
            </label>
          </div>
        </div>
      </div>
    </div>
  );
}
