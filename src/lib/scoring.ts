export const SCORING_VERSION = 'v1.0-transparent';

export interface WeightsConfig {
  education: number;
  knowledge: number;
  skills: number;
  aptitude: number;
  personality: number;
  interest: number;
  experience: number;
}

export const DEFAULT_JOB_WEIGHTS: WeightsConfig = {
  education: 15,
  knowledge: 20,
  skills: 20,
  aptitude: 10,
  personality: 10,
  interest: 15,
  experience: 10,
};

export const DEFAULT_DEGREE_WEIGHTS = {
  eligibility: 20,
  knowledge: 20,
  aptitude: 15,
  interest: 20,
  personality: 10,
  environment: 10,
  goal: 5,
};

export function classifyCompatibility(score: number): string {
  if (score >= 90) return 'Excellent Match';
  if (score >= 80) return 'Strong Match';
  if (score >= 70) return 'Good Potential';
  if (score >= 60) return 'Development Required';
  return 'Significant Skill Gap';
}

export function classifyConfidence(coveragePct: number): string {
  if (coveragePct >= 85) return 'high';
  if (coveragePct >= 60) return 'moderate';
  if (coveragePct >= 35) return 'preliminary';
  return 'insufficient_data';
}

export function computePersonalitySummary(
  questions: Array<{
    id: number;
    category: string;
    dimension: string;
    weight: number;
    reverseScored: boolean;
  }>,
  responses: Array<{
    questionId: number;
    scoreNumeric: number;
  }>,
) {
  const respMap = new Map<number, number>();
  for (const r of responses) {
    respMap.set(r.questionId, r.scoreNumeric);
  }

  const dimBuckets: Record<
    string,
    { category: string; weightedSum: number; totalWeight: number; count: number; scores: number[] }
  > = {};

  for (const q of questions) {
    const raw = respMap.get(q.id);
    if (raw === undefined || raw === null) continue;
    // Normalize 1-5 Likert or 0-100 scale to 0-100
    const normalizedBase = raw <= 5 ? ((raw - 1) / 4) * 100 : Math.min(100, Math.max(0, raw));
    const adjusted = q.reverseScored ? 100 - normalizedBase : normalizedBase;
    if (!dimBuckets[q.dimension]) {
      dimBuckets[q.dimension] = {
        category: q.category,
        weightedSum: 0,
        totalWeight: 0,
        count: 0,
        scores: [],
      };
    }
    const w = q.weight || 1;
    dimBuckets[q.dimension].weightedSum += adjusted * w;
    dimBuckets[q.dimension].totalWeight += w;
    dimBuckets[q.dimension].count += 1;
    dimBuckets[q.dimension].scores.push(adjusted);
  }

  const dimensions = Object.entries(dimBuckets).map(([dimension, data]) => {
    const score = Math.round((data.weightedSum / Math.max(data.totalWeight, 1)) * 10) / 10;
    let spread = 0;
    if (data.scores.length > 1) {
      const mean = data.scores.reduce((a, b) => a + b, 0) / data.scores.length;
      spread = Math.round(
        Math.sqrt(data.scores.reduce((acc, s) => acc + Math.pow(s - mean, 2), 0) / data.scores.length),
      );
    }
    return {
      dimension,
      category: data.category,
      score,
      responsesCount: data.count,
      consistencySpread: spread,
      band: score >= 75 ? 'Notable Strength' : score >= 50 ? 'Balanced' : 'Developing Area',
    };
  });

  const highSpreadDims = dimensions.filter((d) => d.consistencySpread > 30).map((d) => d.dimension);
  const consistencyStatus =
    responses.length < 4
      ? 'Insufficient responses for consistency check'
      : highSpreadDims.length > 0
        ? `Variable responses noticed in: ${highSpreadDims.join(', ')}`
        : 'Consistent response pattern';

  return {
    dimensions: dimensions.sort((a, b) => b.score - a.score),
    totalAnswered: responses.length,
    totalQuestions: questions.length,
    consistencyStatus,
    strengths: dimensions.filter((d) => d.score >= 72).map((d) => d.dimension),
    developmentAreas: dimensions.filter((d) => d.score < 55).map((d) => d.dimension),
  };
}

export function computeKnowledgeSummary(
  attempts: Array<{
    score: number;
    maxScore: number;
    difficulty: string;
    subjectArea: string;
    prerequisiteTopic?: string | null;
    isCorrect: boolean;
  }>,
) {
  if (attempts.length === 0) {
    return {
      overallScore: null as number | null,
      fundamentals: null as number | null,
      intermediate: null as number | null,
      advanced: null as number | null,
      practical: null as number | null,
      analytical: null as number | null,
      domainExpertise: null as number | null,
      subjectBreakdown: [] as Array<{ subject: string; score: number; attempts: number }>,
      strongSubjects: [] as string[],
      weakSubjects: [] as string[],
      missingFoundations: [] as string[],
      totalAttempts: 0,
    };
  }

  const pct = (earned: number, max: number) => (max > 0 ? Math.round((earned / max) * 1000) / 10 : 0);

  const byDiff: Record<string, { earned: number; max: number }> = {};
  const bySubject: Record<string, { earned: number; max: number; count: number }> = {};
  const weakPrereqs = new Set<string>();
  let totalEarned = 0;
  let totalMax = 0;

  for (const a of attempts) {
    totalEarned += a.score;
    totalMax += a.maxScore;

    const d = (a.difficulty || 'fundamental').toLowerCase();
    if (!byDiff[d]) byDiff[d] = { earned: 0, max: 0 };
    byDiff[d].earned += a.score;
    byDiff[d].max += a.maxScore;

    const s = a.subjectArea || 'General';
    if (!bySubject[s]) bySubject[s] = { earned: 0, max: 0, count: 0 };
    bySubject[s].earned += a.score;
    bySubject[s].max += a.maxScore;
    bySubject[s].count += 1;

    if (!a.isCorrect && a.prerequisiteTopic) {
      weakPrereqs.add(a.prerequisiteTopic);
    }
  }

  const getDiffScore = (keys: string[]) => {
    let e = 0;
    let m = 0;
    for (const k of keys) {
      if (byDiff[k]) {
        e += byDiff[k].earned;
        m += byDiff[k].max;
      }
    }
    return m > 0 ? pct(e, m) : null;
  };

  const subjectBreakdown = Object.entries(bySubject)
    .map(([subject, v]) => ({ subject, score: pct(v.earned, v.max), attempts: v.count }))
    .sort((a, b) => b.score - a.score);

  return {
    overallScore: pct(totalEarned, totalMax),
    fundamentals: getDiffScore(['fundamental']),
    intermediate: getDiffScore(['intermediate']),
    advanced: getDiffScore(['advanced']),
    practical: getDiffScore(['practical']),
    analytical: getDiffScore(['analytical']),
    domainExpertise: getDiffScore(['industry', 'emerging', 'advanced']),
    subjectBreakdown,
    strongSubjects: subjectBreakdown.filter((s) => s.score >= 70).map((s) => s.subject),
    weakSubjects: subjectBreakdown.filter((s) => s.score < 55).map((s) => s.subject),
    missingFoundations: Array.from(weakPrereqs),
    totalAttempts: attempts.length,
  };
}

export function computeAptitudeSummary(
  questions: Array<{ id: number; domain: string; difficulty: string }>,
  responses: Array<{ questionId: number; isCorrect: boolean; score: number }>,
) {
  const qMap = new Map(questions.map((q) => [q.id, q]));
  const byDomain: Record<string, { correct: number; total: number }> = {};
  const byDifficulty: Record<string, { correct: number; total: number }> = {};
  let totalCorrect = 0;

  for (const r of responses) {
    const q = qMap.get(r.questionId);
    if (!q) continue;
    if (r.isCorrect) totalCorrect += 1;

    if (!byDomain[q.domain]) byDomain[q.domain] = { correct: 0, total: 0 };
    byDomain[q.domain].total += 1;
    if (r.isCorrect) byDomain[q.domain].correct += 1;

    if (!byDifficulty[q.difficulty]) byDifficulty[q.difficulty] = { correct: 0, total: 0 };
    byDifficulty[q.difficulty].total += 1;
    if (r.isCorrect) byDifficulty[q.difficulty].correct += 1;
  }

  const domains = Object.entries(byDomain).map(([domain, v]) => ({
    domain,
    score: Math.round((v.correct / Math.max(v.total, 1)) * 1000) / 10,
    correct: v.correct,
    total: v.total,
  }));

  const difficulties = Object.entries(byDifficulty).map(([difficulty, v]) => ({
    difficulty,
    score: Math.round((v.correct / Math.max(v.total, 1)) * 1000) / 10,
    correct: v.correct,
    total: v.total,
  }));

  return {
    overallScore:
      responses.length > 0 ? Math.round((totalCorrect / responses.length) * 1000) / 10 : null,
    totalAnswered: responses.length,
    totalQuestions: questions.length,
    domains,
    difficulties,
  };
}

function normalizeStr(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function estimateYearsExperience(
  expRows: Array<{ startDate?: string | null; endDate?: string | null; isCurrent?: boolean | null }>,
): number {
  let totalMonths = 0;
  const now = new Date();
  for (const row of expRows) {
    if (!row.startDate) {
      totalMonths += 6;
      continue;
    }
    const start = new Date(row.startDate);
    if (Number.isNaN(start.getTime())) {
      totalMonths += 6;
      continue;
    }
    const end = row.isCurrent || !row.endDate ? now : new Date(row.endDate);
    if (Number.isNaN(end.getTime())) {
      totalMonths += 6;
      continue;
    }
    const diffMonths = Math.max(1, (end.getFullYear() - start.getFullYear()) * 12 + (end.getMonth() - start.getMonth()));
    totalMonths += Math.min(diffMonths, 240);
  }
  return Math.round((totalMonths / 12) * 10) / 10;
}

export interface JobMatchCandidateData {
  educations: Array<{ qualification: string; specialization: string }>;
  knowledgeOverall: number | null;
  knowledgeBySubject: Array<{ subject: string; score: number }>;
  skills: Array<{
    skillName: string;
    category: string;
    selfReportedLevel: number;
    assessedLevel: number | null;
    assessmentSource: string;
  }>;
  aptitudeOverall: number | null;
  aptitudeByDomain: Array<{ domain: string; score: number }>;
  personalityDims: Array<{ dimension: string; score: number }>;
  preferences: {
    industryPreferences: string[];
    rolePreferences: string[];
    workEnvironments: string[];
    sectorPreference: string;
  } | null;
  yearsExperience: number;
  hasExperienceRecords: boolean;
}

export interface JobRoleInput {
  id: number;
  title: string;
  industry: string;
  requiredQualification: string;
  allowedQualifications: string[];
  requiredSpecialization: string;
  allowedSpecializations: string[];
  coreKnowledgeTopics: string[];
  requiredSkills: string[];
  softSkills: string[];
  experienceMinYears: number;
  experienceMaxYears: number;
  personalityWorkDemands: Record<string, number>;
  aptitudeBenchmarks: Record<string, number>;
  workEnvironments: string[];
  sector: string;
}

export function computeJobCompatibility(
  candidate: JobMatchCandidateData,
  role: JobRoleInput,
  weights: WeightsConfig,
) {
  const unknownDimensions: string[] = [];
  const matchReasons: string[] = [];
  const missingRequirements: string[] = [];
  const improvementTips: string[] = [];

  // 1. Qualification Compatibility
  let qualificationScore: number | null = null;
  if (candidate.educations.length === 0) {
    unknownDimensions.push('qualification');
  } else {
    const allowedQuals = [role.requiredQualification, ...(role.allowedQualifications || [])].map(normalizeStr);
    const allowedSpecs = [role.requiredSpecialization, ...(role.allowedSpecializations || [])].map(normalizeStr);

    let best = 40;
    for (const ed of candidate.educations) {
      const cq = normalizeStr(ed.qualification);
      const cs = normalizeStr(ed.specialization);
      const qualMatch = allowedQuals.some((aq) => cq.includes(aq) || aq.includes(cq) || aq === 'any');
      const specMatch = allowedSpecs.some((as) => cs.includes(as) || as.includes(cs) || as === 'any');
      if (qualMatch && specMatch) {
        best = 100;
        matchReasons.push(`Education (${ed.qualification} – ${ed.specialization}) aligns directly with role requirements.`);
        break;
      } else if (qualMatch) {
        best = Math.max(best, 72);
      } else if (specMatch) {
        best = Math.max(best, 68);
      }
    }
    qualificationScore = best;
    if (best < 80) {
      missingRequirements.push(`Preferred qualification: ${role.requiredQualification} (${role.requiredSpecialization})`);
    }
  }

  // 2. Subject Knowledge Depth
  let knowledgeScore: number | null = null;
  if (candidate.knowledgeOverall === null) {
    unknownDimensions.push('knowledge');
  } else {
    // Check overlap with role's core topics
    const topicScores: number[] = [];
    for (const topic of role.coreKnowledgeTopics || []) {
      const nt = normalizeStr(topic);
      const matched = candidate.knowledgeBySubject.find((s) => {
        const ns = normalizeStr(s.subject);
        return ns.includes(nt) || nt.includes(ns);
      });
      if (matched) topicScores.push(matched.score);
    }
    knowledgeScore =
      topicScores.length > 0
        ? Math.round((topicScores.reduce((a, b) => a + b, 0) / topicScores.length) * 0.65 + candidate.knowledgeOverall * 0.35)
        : Math.round(candidate.knowledgeOverall);

    if (knowledgeScore >= 75) {
      matchReasons.push(`Measured subject knowledge score (${knowledgeScore}%) meets role expectations.`);
    } else {
      improvementTips.push(`Strengthen assessed fundamentals in: ${(role.coreKnowledgeTopics || []).slice(0, 3).join(', ')}.`);
    }
  }

  // 3. Technical & Professional Skills (distinguishing self-declared vs assessed evidence)
  let skillsScore: number | null = null;
  const requiredSkillsList = role.requiredSkills || [];
  if (candidate.skills.length === 0) {
    unknownDimensions.push('skills');
  } else if (requiredSkillsList.length > 0) {
    let earned = 0;
    const missingSkills: string[] = [];
    for (const reqSkill of requiredSkillsList) {
      const nr = normalizeStr(reqSkill);
      const found = candidate.skills.find((cs) => {
        const ns = normalizeStr(cs.skillName);
        return ns.includes(nr) || nr.includes(ns);
      });
      if (found) {
        // Weight independently assessed skills higher than self-declared only
        const evidenceWeight =
          found.assessmentSource === 'professionally_verified' || found.assessmentSource === 'project_demonstrated'
            ? 1.0
            : found.assessmentSource === 'knowledge_verified'
              ? 0.92
              : 0.72;
        const level = found.assessedLevel !== null ? found.assessedLevel : found.selfReportedLevel * evidenceWeight;
        earned += Math.min(100, Math.max(0, level));
      } else {
        missingSkills.push(reqSkill);
      }
    }
    skillsScore = Math.round((earned / requiredSkillsList.length) * 10) / 10;
    if (missingSkills.length > 0) {
      missingRequirements.push(`Key skills to build: ${missingSkills.slice(0, 4).join(', ')}`);
      improvementTips.push(`Build hands-on projects demonstrating ${missingSkills.slice(0, 2).join(' and ')}.`);
    } else {
      matchReasons.push('Candidate profile covers all listed technical role skills.');
    }
  } else {
    skillsScore = 75;
  }

  // 4. Aptitude & Reasoning
  let aptitudeScore: number | null = null;
  if (candidate.aptitudeOverall === null) {
    unknownDimensions.push('aptitude');
  } else {
    const benchmarkEntries = Object.entries(role.aptitudeBenchmarks || {});
    if (benchmarkEntries.length > 0 && candidate.aptitudeByDomain.length > 0) {
      let sumRatio = 0;
      let count = 0;
      for (const [domain, target] of benchmarkEntries) {
        const match = candidate.aptitudeByDomain.find((d) => normalizeStr(d.domain) === normalizeStr(domain));
        if (match) {
          sumRatio += Math.min(100, (match.score / Math.max(target, 1)) * 100);
          count += 1;
        }
      }
      aptitudeScore = count > 0 ? Math.round((sumRatio / count) * 10) / 10 : Math.round(candidate.aptitudeOverall);
    } else {
      aptitudeScore = Math.round(candidate.aptitudeOverall);
    }
    if (aptitudeScore >= 75) {
      matchReasons.push(`Aptitude & reasoning score (${aptitudeScore}%) aligns well with role demands.`);
    }
  }

  // 5. Personality & Work-Style Compatibility (ADVISORY ONLY — never rejection criterion!)
  let personalityScore: number | null = null;
  if (candidate.personalityDims.length === 0) {
    unknownDimensions.push('personality');
  } else {
    const entries = Object.entries(role.personalityWorkDemands || {});
    if (entries.length > 0) {
      let alignmentSum = 0;
      let count = 0;
      for (const [dim, target] of entries) {
        const found = candidate.personalityDims.find((d) => normalizeStr(d.dimension).includes(normalizeStr(dim)));
        if (found) {
          // Soft floor of 45 so personality never harshly penalizes or rejects a candidate
          const diff = Math.abs(found.score - target);
          alignmentSum += Math.max(45, 100 - diff * 0.85);
          count += 1;
        }
      }
      personalityScore = count > 0 ? Math.round((alignmentSum / count) * 10) / 10 : 72;
    } else {
      personalityScore = 75;
    }
  }

  // 6. Career Interest & Job Preferences
  let interestScore: number | null = null;
  if (!candidate.preferences) {
    unknownDimensions.push('interest');
  } else {
    let score = 40;
    const indMatch = (candidate.preferences.industryPreferences || []).some(
      (i) => normalizeStr(i).includes(normalizeStr(role.industry)) || normalizeStr(role.industry).includes(normalizeStr(i)),
    );
    const roleMatch = (candidate.preferences.rolePreferences || []).some(
      (r) => normalizeStr(role.title).includes(normalizeStr(r)) || normalizeStr(r).includes(normalizeStr(role.title)),
    );
    const envMatch = (candidate.preferences.workEnvironments || []).some((e) =>
      (role.workEnvironments || []).some((re) => normalizeStr(re).includes(normalizeStr(e))),
    );
    const sectorMatch =
      candidate.preferences.sectorPreference === 'both' ||
      normalizeStr(candidate.preferences.sectorPreference) === normalizeStr(role.sector);

    if (indMatch) {
      score += 25;
      matchReasons.push(`Matches your preferred industry (${role.industry}).`);
    }
    if (roleMatch) {
      score += 20;
      matchReasons.push('Aligns directly with your selected role preferences.');
    }
    if (envMatch) score += 10;
    if (sectorMatch) score += 5;
    interestScore = Math.min(100, score);
  }

  // 7. Experience & Practical Exposure
  let experienceScore: number | null = null;
  if (!candidate.hasExperienceRecords && candidate.yearsExperience === 0) {
    // Only mark as scored if fresher role (min=0), otherwise still allow transparent entry-level scoring
    if (role.experienceMinYears === 0) {
      experienceScore = 75;
      matchReasons.push('Entry-level role suitable for graduates and freshers.');
    } else {
      experienceScore = 40;
      missingRequirements.push(`Typical experience requirement: ${role.experienceMinYears}+ years`);
    }
  } else {
    const exp = candidate.yearsExperience;
    if (exp >= role.experienceMinYears) {
      experienceScore = 100;
      matchReasons.push(`Practical experience (${exp} yrs) meets the minimum threshold.`);
    } else {
      experienceScore = Math.max(40, Math.round((exp / Math.max(role.experienceMinYears, 1)) * 100));
      missingRequirements.push(`Typical experience: ${role.experienceMinYears}–${role.experienceMaxYears} years (current: ${exp} yrs)`);
    }
  }

  // Weighted Aggregation OVER KNOWN DIMENSIONS ONLY (never treat unknown as zero!)
  const parts: Array<{ key: keyof WeightsConfig; score: number | null }> = [
    { key: 'education', score: qualificationScore },
    { key: 'knowledge', score: knowledgeScore },
    { key: 'skills', score: skillsScore },
    { key: 'aptitude', score: aptitudeScore },
    { key: 'personality', score: personalityScore },
    { key: 'interest', score: interestScore },
    { key: 'experience', score: experienceScore },
  ];

  const totalConfiguredWeight =
    weights.education +
    weights.knowledge +
    weights.skills +
    weights.aptitude +
    weights.personality +
    weights.interest +
    weights.experience;

  let measuredWeight = 0;
  let weightedScoreSum = 0;
  for (const part of parts) {
    if (part.score !== null) {
      const w = weights[part.key];
      measuredWeight += w;
      weightedScoreSum += part.score * w;
    }
  }

  const measuredCoveragePct =
    totalConfiguredWeight > 0 ? Math.round((measuredWeight / totalConfiguredWeight) * 1000) / 10 : 0;

  const overallScore =
    measuredWeight > 0 ? Math.round((weightedScoreSum / measuredWeight) * 10) / 10 : 0;

  return {
    overallScore,
    classification: classifyCompatibility(overallScore),
    qualificationScore,
    knowledgeScore,
    skillsScore,
    aptitudeScore,
    personalityScore,
    interestScore,
    experienceScore,
    measuredCoveragePct,
    confidenceLevel: classifyConfidence(measuredCoveragePct),
    unknownDimensions,
    matchReasons,
    missingRequirements,
    improvementTips,
    weightsSnapshot: { ...weights },
    scoringVersion: SCORING_VERSION,
  };
}

// Module 21: Class 12 Degree Eligibility & Compatibility Engine
export function computeDegreeCompatibility(
  student: {
    stream: string;
    overallPercentage: number | null;
    subjectMarks: Record<string, number>;
    favouriteSubjects: string[];
    curiosityAreas: string[];
    preferredLearningStyle: string;
    longTermAmbition: string;
  },
  measured: {
    knowledgeOverall: number | null;
    aptitudeOverall: number | null;
    personalityDims: Array<{ dimension: string; score: number }>;
  },
  degree: {
    degreeName: string;
    category: string;
    requiredStreams: string[];
    requiredSubjects: string[];
    minPercentageGeneral: number | null;
    interestTags: string[];
    workEnvironments: string[];
    careerOptions: string[];
  },
) {
  const supportingReasons: string[] = [];
  const potentialDifficulties: string[] = [];

  // 1. Legal/Academic Eligibility Validation (SEPARATE from suitability score)
  let eligibilityStatus: 'eligible' | 'potentially_eligible' | 'not_eligible' | 'insufficient_info' = 'insufficient_info';
  let eligibilityNote = 'Complete Class 12 stream and subject marks to verify baseline eligibility.';
  let eligibilityScore: number | null = null;

  const studentStream = (student.stream || '').toLowerCase();
  const allowedStreams = (degree.requiredStreams || []).map((s) => s.toLowerCase());
  const subjectKeys = Object.keys(student.subjectMarks || {}).map(normalizeStr);

  if (student.stream) {
    const streamOk =
      allowedStreams.includes('any') ||
      allowedStreams.some((as) => studentStream.includes(as) || as.includes(studentStream));
    const missingSubjects = (degree.requiredSubjects || []).filter(
      (reqSub) => !subjectKeys.some((sk) => sk.includes(normalizeStr(reqSub)) || normalizeStr(reqSub).includes(sk)),
    );
    const minPct = degree.minPercentageGeneral ?? 50;
    const pct = student.overallPercentage;

    if (streamOk && missingSubjects.length === 0) {
      if (pct !== null && pct >= minPct) {
        eligibilityStatus = 'eligible';
        eligibilityScore = Math.min(100, 82 + Math.min(18, (pct - minPct) * 0.5));
        eligibilityNote = `Meets indicative stream (${student.stream}) and baseline percentage criteria (${minPct}%+). Confirm exact institution & entrance cutoff rules.`;
        supportingReasons.push(`Stream (${student.stream}) satisfies typical subject eligibility.`);
      } else if (pct === null) {
        eligibilityStatus = 'potentially_eligible';
        eligibilityScore = 75;
        eligibilityNote = `Stream aligns with ${degree.degreeName}. Enter Class 12 overall percentage to finish verification.`;
      } else {
        eligibilityStatus = 'potentially_eligible';
        eligibilityScore = 58;
        eligibilityNote = `Stream aligns; current percentage (${pct}%) is below typical general benchmark (${minPct}%). Check category/state relaxations or alternative entry routes.`;
        potentialDifficulties.push(`Overall marks (${pct}%) are below typical cutoff (${minPct}%).`);
      }
    } else if (missingSubjects.length > 0 && !allowedStreams.includes('any')) {
      eligibilityStatus = 'not_eligible';
      eligibilityScore = 30;
      eligibilityNote = `Typically requires Class 12 subjects: ${missingSubjects.join(', ')}. Consider bridge programmes or alternative degrees.`;
      potentialDifficulties.push(`Missing core prerequisite subject(s): ${missingSubjects.join(', ')}.`);
    } else {
      eligibilityStatus = 'potentially_eligible';
      eligibilityScore = 65;
      eligibilityNote = `May be eligible depending on university/board rules. Verify official prospectus.`;
    }
  }

  // 2. Knowledge & Aptitude
  const knowledgeScore = measured.knowledgeOverall !== null ? Math.round(measured.knowledgeOverall) : null;
  const aptitudeScore = measured.aptitudeOverall !== null ? Math.round(measured.aptitudeOverall) : null;

  // 3. Interests
  let interestScore: number | null = null;
  const studentInterestTokens = [
    ...(student.favouriteSubjects || []),
    ...(student.curiosityAreas || []),
  ].map(normalizeStr);
  if (studentInterestTokens.length > 0) {
    const tagMatches = (degree.interestTags || []).filter((tag) =>
      studentInterestTokens.some((tok) => tok.includes(normalizeStr(tag)) || normalizeStr(tag).includes(tok)),
    );
    interestScore = Math.min(100, 45 + tagMatches.length * 20);
    if (tagMatches.length > 0) {
      supportingReasons.push(`Aligns with your curiosity in ${tagMatches.slice(0, 3).join(', ')}.`);
    }
  }

  // 4. Personality & work style (advisory)
  const personalityScore =
    measured.personalityDims.length > 0
      ? Math.round(
          measured.personalityDims.reduce((sum, d) => sum + d.score, 0) / measured.personalityDims.length,
        )
      : null;

  // 5. Learning environment & goal alignment
  const environmentScore = student.preferredLearningStyle ? 78 : null;
  const goalScore =
    student.longTermAmbition &&
    (degree.careerOptions || []).some((c) =>
      normalizeStr(student.longTermAmbition).includes(normalizeStr(c).split(' ')[0] || '___'),
    )
      ? 92
      : student.longTermAmbition
        ? 64
        : null;

  const w = DEFAULT_DEGREE_WEIGHTS;
  const items: Array<{ weight: number; val: number | null }> = [
    { weight: w.eligibility, val: eligibilityScore },
    { weight: w.knowledge, val: knowledgeScore },
    { weight: w.aptitude, val: aptitudeScore },
    { weight: w.interest, val: interestScore },
    { weight: w.personality, val: personalityScore },
    { weight: w.environment, val: environmentScore },
    { weight: w.goal, val: goalScore },
  ];

  let mWeight = 0;
  let wSum = 0;
  for (const item of items) {
    if (item.val !== null) {
      mWeight += item.weight;
      wSum += item.val * item.weight;
    }
  }
  const suitabilityScore = mWeight > 0 ? Math.round((wSum / mWeight) * 10) / 10 : 0;
  const measuredCoveragePct = Math.round((mWeight / 100) * 100);

  return {
    suitabilityScore,
    eligibilityStatus,
    eligibilityNote,
    eligibilityScore,
    knowledgeScore,
    aptitudeScore,
    interestScore,
    personalityScore,
    environmentScore,
    goalScore,
    measuredCoveragePct,
    supportingReasons,
    potentialDifficulties,
  };
}
