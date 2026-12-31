import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  aptitudeQuestions,
  aptitudeResponses,
  assessmentHistory,
  assessmentReports,
  candidateProfiles,
  candidateSkills,
  careerPreferences,
  careerRecommendations,
  class12Profiles,
  compatibilityWeights,
  degreeCompatibilityResults,
  degreePathwayRoadmaps,
  degreePrograms,
  educationDetails,
  jobCompatibilityResults,
  jobRoles,
  knowledgeQuestions,
  knowledgeResponses,
  learningProgress,
  learningRoadmaps,
  personalityQuestions,
  personalityResponses,
  uploadedDocuments,
  users,
  workExperience,
} from '../db/schema.ts';
import {
  DEFAULT_JOB_WEIGHTS,
  computeAptitudeSummary,
  computeJobCompatibility,
  computeKnowledgeSummary,
  computePersonalitySummary,
  estimateYearsExperience,
  type WeightsConfig,
} from '../lib/scoring.ts';

export async function getActiveJobWeights(): Promise<WeightsConfig> {
  const rows = await db
    .select()
    .from(compatibilityWeights)
    .where(eq(compatibilityWeights.configKey, 'default'))
    .limit(1);
  if (!rows[0]) return { ...DEFAULT_JOB_WEIGHTS };
  return {
    education: rows[0].education,
    knowledge: rows[0].knowledge,
    skills: rows[0].skills,
    aptitude: rows[0].aptitude,
    personality: rows[0].personality,
    interest: rows[0].interest,
    experience: rows[0].experience,
  };
}

export async function loadCandidateDashboard(userId: number) {
  const [userRow] = await db.select().from(users).where(eq(users.id, userId)).limit(1);
  if (!userRow) {
    throw new Error('Candidate not found.');
  }

  const [
    profileRows,
    educations,
    experiences,
    documents,
    pQuestions,
    pResponses,
    aQuestions,
    aResponses,
    kQuestions,
    kResponses,
    cSkills,
    prefRows,
    roles,
    compatRows,
    recommendations,
    roadmaps,
    progressRows,
    c12Rows,
    degrees,
    degreeCompatRows,
    degreeRoadmaps,
    reports,
    history,
    weights,
  ] = await Promise.all([
    db.select().from(candidateProfiles).where(eq(candidateProfiles.userId, userId)).limit(1),
    db.select().from(educationDetails).where(eq(educationDetails.userId, userId)).orderBy(desc(educationDetails.isPrimary), desc(educationDetails.id)),
    db.select().from(workExperience).where(eq(workExperience.userId, userId)).orderBy(desc(workExperience.id)),
    db.select().from(uploadedDocuments).where(eq(uploadedDocuments.userId, userId)).orderBy(desc(uploadedDocuments.createdAt)),
    db.select().from(personalityQuestions).where(eq(personalityQuestions.active, true)).orderBy(personalityQuestions.sortOrder),
    db.select().from(personalityResponses).where(eq(personalityResponses.userId, userId)),
    db.select().from(aptitudeQuestions).where(eq(aptitudeQuestions.active, true)).orderBy(aptitudeQuestions.sortOrder),
    db.select().from(aptitudeResponses).where(eq(aptitudeResponses.userId, userId)),
    db.select().from(knowledgeQuestions).where(eq(knowledgeQuestions.active, true)),
    db.select().from(knowledgeResponses).where(eq(knowledgeResponses.userId, userId)).orderBy(desc(knowledgeResponses.createdAt)),
    db.select().from(candidateSkills).where(eq(candidateSkills.userId, userId)).orderBy(desc(candidateSkills.verified), desc(candidateSkills.id)),
    db.select().from(careerPreferences).where(eq(careerPreferences.userId, userId)).limit(1),
    db.select().from(jobRoles).where(eq(jobRoles.active, true)),
    db.select().from(jobCompatibilityResults).where(eq(jobCompatibilityResults.userId, userId)).orderBy(desc(jobCompatibilityResults.overallScore)),
    db.select().from(careerRecommendations).where(eq(careerRecommendations.userId, userId)).orderBy(desc(careerRecommendations.createdAt)),
    db.select().from(learningRoadmaps).where(eq(learningRoadmaps.userId, userId)).orderBy(learningRoadmaps.phaseNumber),
    db.select().from(learningProgress).where(eq(learningProgress.userId, userId)),
    db.select().from(class12Profiles).where(eq(class12Profiles.userId, userId)).limit(1),
    db.select().from(degreePrograms).where(eq(degreePrograms.active, true)).orderBy(degreePrograms.category, degreePrograms.degreeName),
    db.select().from(degreeCompatibilityResults).where(eq(degreeCompatibilityResults.userId, userId)).orderBy(desc(degreeCompatibilityResults.suitabilityScore)),
    db.select().from(degreePathwayRoadmaps).where(eq(degreePathwayRoadmaps.userId, userId)).orderBy(desc(degreePathwayRoadmaps.createdAt)),
    db.select().from(assessmentReports).where(eq(assessmentReports.userId, userId)).orderBy(desc(assessmentReports.generatedAt)),
    db.select().from(assessmentHistory).where(eq(assessmentHistory.userId, userId)).orderBy(desc(assessmentHistory.createdAt)).limit(30),
    getActiveJobWeights(),
  ]);

  const personalitySummary = computePersonalitySummary(pQuestions, pResponses);
  const aptitudeSummary = computeAptitudeSummary(aQuestions, aResponses);

  const kQMap = new Map(kQuestions.map((q) => [q.id, q]));
  const enrichedKnowledgeAttempts = kResponses.map((kr) => {
    const q = kQMap.get(kr.questionId);
    return {
      ...kr,
      subjectArea: q?.subjectArea ?? 'General',
      topic: q?.topic ?? '',
      difficulty: q?.difficulty ?? kr.difficultyAtAttempt ?? 'fundamental',
      format: q?.format ?? 'mcq',
      prompt: q?.prompt ?? '',
      prerequisiteTopic: q?.prerequisiteTopic ?? '',
    };
  });
  const knowledgeSummary = computeKnowledgeSummary(enrichedKnowledgeAttempts);

  const roleMap = new Map(roles.map((r) => [r.id, r]));
  const compatibility = compatRows
    .map((c) => {
      const r = roleMap.get(c.jobRoleId);
      return r
        ? {
            ...c,
            jobTitle: r.title,
            industry: r.industry,
            salaryRangeMin: r.salaryRangeMin,
            salaryRangeMax: r.salaryRangeMax,
            salaryCurrency: r.salaryCurrency,
            salarySourceNote: r.salarySourceNote,
            growthOutlook: r.growthOutlook,
            workEnvironments: r.workEnvironments,
            locations: r.locations,
            careerProgression: r.careerProgression,
            requiredSkills: r.requiredSkills,
            certifications: r.certifications,
          }
        : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const degMap = new Map(degrees.map((d) => [d.id, d]));
  const degreeMatches = degreeCompatRows
    .map((dc) => {
      const d = degMap.get(dc.degreeId);
      return d ? { ...dc, degree: d } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  // Module completion calculation
  const completedModules = {
    profile: Boolean(profileRows[0]?.location && educations.length > 0),
    personality: pResponses.length >= Math.min(8, pQuestions.length),
    education: educations.length > 0,
    knowledge: kResponses.length >= 2,
    aptitude: aResponses.length >= Math.min(6, aQuestions.length),
    skills: cSkills.length >= 3,
    preferences: Boolean(prefRows[0] && (prefRows[0].industryPreferences?.length ?? 0) > 0),
    compatibility: compatibility.length > 0,
    recommendations: recommendations.length > 0,
    roadmap: roadmaps.length > 0,
  };
  const totalFlags = Object.values(completedModules);
  const completionPercentage = Math.round((totalFlags.filter(Boolean).length / totalFlags.length) * 100);

  return {
    user: {
      id: userRow.id,
      email: userRow.email,
      fullName: userRow.fullName,
      role: userRow.role,
      institutionName: userRow.institutionName,
      department: userRow.department,
      preferredLanguage: userRow.preferredLanguage,
      consentGiven: userRow.consentGiven,
      parentViewConsent: userRow.parentViewConsent,
      isDemo: userRow.isDemo,
    },
    profile: profileRows[0] ?? null,
    educations,
    experiences,
    documents: documents.map((d) => ({
      id: d.id,
      docType: d.docType,
      fileName: d.fileName,
      mimeType: d.mimeType,
      fileSize: d.fileSize,
      extractedData: d.extractedData,
      extractionConfirmed: d.extractionConfirmed,
      notes: d.notes,
      createdAt: d.createdAt,
    })),
    personalitySummary,
    aptitudeSummary,
    knowledgeSummary,
    knowledgeAttempts: enrichedKnowledgeAttempts,
    skills: cSkills,
    preferences: prefRows[0] ?? null,
    compatibility,
    recommendations,
    roadmaps,
    progress: progressRows,
    class12Profile: c12Rows[0] ?? null,
    degrees,
    degreeMatches,
    degreeRoadmaps,
    reports,
    history,
    weights,
    completedModules,
    completionPercentage,
  };
}

export async function recomputeJobCompatibilityForUser(userId: number, actorUserId?: number) {
  const [educations, experiences, kQuestions, kResponses, aQuestions, aResponses, pQuestions, pResponses, cSkills, prefRows, roles, weights] =
    await Promise.all([
      db.select().from(educationDetails).where(eq(educationDetails.userId, userId)),
      db.select().from(workExperience).where(eq(workExperience.userId, userId)),
      db.select().from(knowledgeQuestions).where(eq(knowledgeQuestions.active, true)),
      db.select().from(knowledgeResponses).where(eq(knowledgeResponses.userId, userId)),
      db.select().from(aptitudeQuestions).where(eq(aptitudeQuestions.active, true)),
      db.select().from(aptitudeResponses).where(eq(aptitudeResponses.userId, userId)),
      db.select().from(personalityQuestions).where(eq(personalityQuestions.active, true)),
      db.select().from(personalityResponses).where(eq(personalityResponses.userId, userId)),
      db.select().from(candidateSkills).where(eq(candidateSkills.userId, userId)),
      db.select().from(careerPreferences).where(eq(careerPreferences.userId, userId)).limit(1),
      db.select().from(jobRoles).where(eq(jobRoles.active, true)),
      getActiveJobWeights(),
    ]);

  const pSum = computePersonalitySummary(pQuestions, pResponses);
  const aSum = computeAptitudeSummary(aQuestions, aResponses);
  const kQMap = new Map(kQuestions.map((q) => [q.id, q]));
  const kSum = computeKnowledgeSummary(
    kResponses.map((kr) => {
      const q = kQMap.get(kr.questionId);
      return {
        score: kr.score,
        maxScore: kr.maxScore,
        difficulty: q?.difficulty ?? kr.difficultyAtAttempt ?? 'fundamental',
        subjectArea: q?.subjectArea ?? 'General',
        prerequisiteTopic: q?.prerequisiteTopic,
        isCorrect: kr.isCorrect,
      };
    }),
  );

  const pref = prefRows[0] ?? null;
  const candidateInput = {
    educations,
    knowledgeOverall: kSum.overallScore,
    knowledgeBySubject: kSum.subjectBreakdown,
    skills: cSkills,
    aptitudeOverall: aSum.overallScore,
    aptitudeByDomain: aSum.domains,
    personalityDims: pSum.dimensions,
    preferences: pref
      ? {
          industryPreferences: pref.industryPreferences ?? [],
          rolePreferences: pref.rolePreferences ?? [],
          workEnvironments: pref.workEnvironments ?? [],
          sectorPreference: pref.sectorPreference ?? 'both',
        }
      : null,
    yearsExperience: estimateYearsExperience(experiences),
    hasExperienceRecords: experiences.length > 0,
  };

  await db.delete(jobCompatibilityResults).where(eq(jobCompatibilityResults.userId, userId));

  const inserted = [];
  for (const role of roles) {
    const res = computeJobCompatibility(
      candidateInput,
      {
        id: role.id,
        title: role.title,
        industry: role.industry,
        requiredQualification: role.requiredQualification,
        allowedQualifications: role.allowedQualifications ?? [],
        requiredSpecialization: role.requiredSpecialization,
        allowedSpecializations: role.allowedSpecializations ?? [],
        coreKnowledgeTopics: role.coreKnowledgeTopics ?? [],
        requiredSkills: role.requiredSkills ?? [],
        softSkills: role.softSkills ?? [],
        experienceMinYears: role.experienceMinYears,
        experienceMaxYears: role.experienceMaxYears,
        personalityWorkDemands: role.personalityWorkDemands ?? {},
        aptitudeBenchmarks: role.aptitudeBenchmarks ?? {},
        workEnvironments: role.workEnvironments ?? [],
        sector: role.sector ?? 'private',
      },
      weights,
    );
    const [row] = await db
      .insert(jobCompatibilityResults)
      .values({ userId, jobRoleId: role.id, ...res })
      .returning();
    inserted.push({ ...row, jobTitle: role.title, industry: role.industry });
  }

  inserted.sort((a, b) => b.overallScore - a.overallScore);
  await db.insert(assessmentHistory).values({
    userId,
    eventType: 'compatibility_computed',
    moduleName: 'Job Compatibility Engine',
    scoreSnapshot: inserted[0]?.overallScore ?? 0,
    details: { roleCount: inserted.length, topRole: inserted[0]?.jobTitle ?? '' },
    actorUserId: actorUserId ?? userId,
  });

  return inserted;
}

export async function logAssessmentEvent(
  userId: number,
  eventType: string,
  moduleName: string,
  scoreSnapshot?: number | null,
  details?: Record<string, unknown>,
  actorUserId?: number,
) {
  await db.insert(assessmentHistory).values({
    userId,
    eventType,
    moduleName,
    scoreSnapshot: scoreSnapshot ?? null,
    details: details ?? {},
    actorUserId: actorUserId ?? userId,
  });
}
