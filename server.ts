import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import path from 'path';
import multer from 'multer';
import mammoth from 'mammoth';
import { z } from 'zod';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { createServer as createViteServer } from 'vite';
import { db } from './src/db/index.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  adminUsers,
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
  institutions,
  jobCompatibilityResults,
  jobRoles,
  knowledgeQuestionBanks,
  knowledgeQuestions,
  knowledgeResponses,
  learningProgress,
  learningResources,
  learningRoadmaps,
  personalityQuestions,
  personalityResponses,
  skills,
  translationResources,
  uploadedDocuments,
  users,
  workExperience,
} from './src/db/schema.ts';
import { requireAuth, requireRoles, type AuthRequest } from './src/middleware/auth.ts';
import {
  evaluateDescriptiveAnswer,
  extractResumeProfile,
  generateAdaptiveKnowledgeQuestion,
  generateCareerRecommendationsAi,
  generateDegreePathwayAi,
  generateLearningRoadmapAi,
  getGeminiModel,
  translateTextBatch,
} from './src/lib/gemini.ts';
import {
  computeAptitudeSummary,
  computeDegreeCompatibility,
  computeKnowledgeSummary,
  computePersonalitySummary,
  SCORING_VERSION,
} from './src/lib/scoring.ts';
import { UI_TRANSLATIONS } from './src/lib/i18n.ts';
import {
  getActiveJobWeights,
  loadCandidateDashboard,
  logAssessmentEvent,
  recomputeJobCompatibilityForUser,
} from './src/server/candidateService.ts';

const app = express();
const PORT = Number(process.env['PORT'] || 3000);

app.set('trust proxy', 1);
app.use(express.json({ limit: '5mb' }));

// Memory-only file upload validation (no arbitrary disk writes)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 }, // 8 MB max
  fileFilter: (_req, file, cb) => {
    const allowed = new Set([
      'application/pdf',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain',
    ]);
    if (allowed.has(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Unsupported file format. Please upload PDF, DOCX, or TXT files.'));
    }
  },
});

// CSV formula-injection neutralization
function escapeCsvCell(value: unknown): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return `"${str.replace(/"/g, '""')}"`;
}

// Simple in-memory rate limit for AI endpoints
const aiRateMap = new Map<number, { count: number; resetAt: number }>();
function checkAiRateLimit(userId: number, maxPerMin = 20): boolean {
  const now = Date.now();
  const entry = aiRateMap.get(userId);
  if (!entry || entry.resetAt < now) {
    aiRateMap.set(userId, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  if (entry.count >= maxPerMin) return false;
  entry.count += 1;
  return true;
}

const handleError = (res: Response, err: unknown, fallback = 'Request failed') => {
  console.error('API Error:', err);
  const message = err instanceof Error ? err.message : fallback;
  const status = message.includes('AI service key') ? 503 : message.includes('Unsupported file') ? 400 : 500;
  res.status(status).json({ error: message });
};

// ==================== PUBLIC ROUTES ====================

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', service: 'CareerIQ', scoringVersion: SCORING_VERSION });
});

app.get('/api/translations/:lang', async (req: Request, res: Response) => {
  try {
    const lang = String(req.params.lang || 'en').toLowerCase();
    const base = UI_TRANSLATIONS[lang as keyof typeof UI_TRANSLATIONS] ?? UI_TRANSLATIONS.en;
    const dbRows = await db.select().from(translationResources).where(eq(translationResources.languageCode, lang));
    const overrides: Record<string, string> = {};
    for (const r of dbRows) overrides[r.resourceKey] = r.translatedText;
    res.json({ language: lang, ui: base, resources: overrides });
  } catch (err) {
    handleError(res, err, 'Failed to load translations');
  }
});

app.get('/api/degrees', async (_req: Request, res: Response) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(degreePrograms).where(eq(degreePrograms.active, true)).orderBy(degreePrograms.category, degreePrograms.degreeName);
    res.json({ degrees: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load degree catalogue');
  }
});

app.get('/api/institutions', async (_req: Request, res: Response) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(institutions).orderBy(institutions.name);
    res.json({ institutions: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load institutions');
  }
});

app.get('/api/public/demo-overview', async (_req: Request, res: Response) => {
  try {
    await ensureSeeded();
    const demoRows = await db.select().from(users).where(eq(users.uid, 'demo-candidate-aarav')).limit(1);
    if (!demoRows[0]) {
      res.status(404).json({ error: 'Sample profile not initialized yet.' });
      return;
    }
    const dashboard = await loadCandidateDashboard(demoRows[0].id);
    const instRows = await db.select().from(institutions).orderBy(institutions.name);
    const resourceRows = await db.select().from(learningResources).where(eq(learningResources.active, true));
    res.json({ dashboard, institutions: instRows, resources: resourceRows, isReadOnlyPreview: true });
  } catch (err) {
    handleError(res, err, 'Failed to load sample overview');
  }
});

// ==================== AUTH / ACCOUNT ====================

app.get('/api/me', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const superAdmins = await db.select().from(adminUsers).where(eq(adminUsers.assignedRole, 'super_admin')).limit(1);
    const effectiveRole = req.adminRecord?.assignedRole || req.dbUser!.role;
    res.json({
      user: {
        id: req.dbUser!.id,
        email: req.dbUser!.email,
        fullName: req.dbUser!.fullName,
        role: effectiveRole,
        institutionId: req.dbUser!.institutionId,
        institutionName: req.dbUser!.institutionName,
        department: req.dbUser!.department,
        preferredLanguage: req.dbUser!.preferredLanguage,
        consentGiven: req.dbUser!.consentGiven,
        parentViewConsent: req.dbUser!.parentViewConsent,
      },
      adminClaimAvailable: superAdmins.length === 0,
    });
  } catch (err) {
    handleError(res, err, 'Failed to load account');
  }
});

app.put('/api/me/preferences', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        fullName: z.string().min(1).max(120).optional(),
        preferredLanguage: z.enum(['en', 'ta', 'hi', 'te', 'ml', 'kn']).optional(),
        consentGiven: z.boolean().optional(),
        parentViewConsent: z.boolean().optional(),
        institutionName: z.string().max(200).optional(),
        department: z.string().max(120).optional(),
      })
      .parse(req.body);

    const updates: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
    if (parsed.fullName !== undefined) updates.fullName = parsed.fullName;
    if (parsed.preferredLanguage !== undefined) updates.preferredLanguage = parsed.preferredLanguage;
    if (parsed.institutionName !== undefined) updates.institutionName = parsed.institutionName;
    if (parsed.department !== undefined) updates.department = parsed.department;
    if (parsed.parentViewConsent !== undefined) updates.parentViewConsent = parsed.parentViewConsent;
    if (parsed.consentGiven !== undefined) {
      updates.consentGiven = parsed.consentGiven;
      updates.consentAt = parsed.consentGiven ? new Date() : null;
    }

    const [updated] = await db.update(users).set(updates).where(eq(users.id, req.dbUser!.id)).returning();
    res.json({ user: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update preferences');
  }
});

app.post('/api/me/clone-sample', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const userId = req.dbUser!.id;
    const demoRows = await db.select().from(users).where(eq(users.uid, 'demo-candidate-aarav')).limit(1);
    if (!demoRows[0]) {
      res.status(404).json({ error: 'Sample profile unavailable.' });
      return;
    }
    const demoId = demoRows[0].id;
    if (demoId === userId) {
      res.json({ ok: true });
      return;
    }

    const [demoProf] = await db.select().from(candidateProfiles).where(eq(candidateProfiles.userId, demoId)).limit(1);
    if (demoProf) {
      const { id: _id, userId: _uid, ...rest } = demoProf;
      await db
        .insert(candidateProfiles)
        .values({ ...rest, userId })
        .onConflictDoUpdate({ target: candidateProfiles.userId, set: { ...rest, updatedAt: new Date() } });
    }

    const existingEd = await db.select().from(educationDetails).where(eq(educationDetails.userId, userId));
    if (existingEd.length === 0) {
      const demoEd = await db.select().from(educationDetails).where(eq(educationDetails.userId, demoId));
      for (const e of demoEd) {
        const { id: _id, userId: _uid, ...rest } = e;
        await db.insert(educationDetails).values({ ...rest, userId });
      }
    }

    const existingExp = await db.select().from(workExperience).where(eq(workExperience.userId, userId));
    if (existingExp.length === 0) {
      const demoExp = await db.select().from(workExperience).where(eq(workExperience.userId, demoId));
      for (const e of demoExp) {
        const { id: _id, userId: _uid, ...rest } = e;
        await db.insert(workExperience).values({ ...rest, userId });
      }
    }

    const existingSk = await db.select().from(candidateSkills).where(eq(candidateSkills.userId, userId));
    if (existingSk.length === 0) {
      const demoSk = await db.select().from(candidateSkills).where(eq(candidateSkills.userId, demoId));
      for (const s of demoSk) {
        const { id: _id, userId: _uid, ...rest } = s;
        await db.insert(candidateSkills).values({ ...rest, userId });
      }
    }

    const [demoPref] = await db.select().from(careerPreferences).where(eq(careerPreferences.userId, demoId)).limit(1);
    if (demoPref) {
      const { id: _id, userId: _uid, ...rest } = demoPref;
      await db
        .insert(careerPreferences)
        .values({ ...rest, userId })
        .onConflictDoUpdate({ target: careerPreferences.userId, set: { ...rest, updatedAt: new Date() } });
    }

    const [demoC12] = await db.select().from(class12Profiles).where(eq(class12Profiles.userId, demoId)).limit(1);
    if (demoC12) {
      const { id: _id, userId: _uid, ...rest } = demoC12;
      await db
        .insert(class12Profiles)
        .values({ ...rest, userId })
        .onConflictDoUpdate({ target: class12Profiles.userId, set: { ...rest, updatedAt: new Date() } });
    }

    const demoPR = await db.select().from(personalityResponses).where(eq(personalityResponses.userId, demoId));
    for (const r of demoPR) {
      await db
        .insert(personalityResponses)
        .values({ userId, questionId: r.questionId, languageUsed: r.languageUsed, responseValue: r.responseValue, scoreNumeric: r.scoreNumeric })
        .onConflictDoNothing();
    }

    const demoAR = await db.select().from(aptitudeResponses).where(eq(aptitudeResponses.userId, demoId));
    for (const r of demoAR) {
      await db
        .insert(aptitudeResponses)
        .values({ userId, questionId: r.questionId, languageUsed: r.languageUsed, selectedAnswer: r.selectedAnswer, isCorrect: r.isCorrect, score: r.score, timeSpentSec: r.timeSpentSec })
        .onConflictDoNothing();
    }

    const existingKR = await db.select().from(knowledgeResponses).where(eq(knowledgeResponses.userId, userId));
    if (existingKR.length === 0) {
      const demoKR = await db.select().from(knowledgeResponses).where(eq(knowledgeResponses.userId, demoId));
      for (const r of demoKR) {
        const { id: _id, userId: _uid, ...rest } = r;
        await db.insert(knowledgeResponses).values({ ...rest, userId });
      }
    }

    await recomputeJobCompatibilityForUser(userId, userId);

    const existingRec = await db.select().from(careerRecommendations).where(eq(careerRecommendations.userId, userId));
    if (existingRec.length === 0) {
      const demoRec = await db.select().from(careerRecommendations).where(eq(careerRecommendations.userId, demoId));
      for (const r of demoRec) {
        const { id: _id, userId: _uid, ...rest } = r;
        await db.insert(careerRecommendations).values({ ...rest, userId });
      }
    }

    const existingRm = await db.select().from(learningRoadmaps).where(eq(learningRoadmaps.userId, userId));
    if (existingRm.length === 0) {
      const demoRm = await db.select().from(learningRoadmaps).where(eq(learningRoadmaps.userId, demoId));
      for (const r of demoRm) {
        const { id: _id, userId: _uid, ...rest } = r;
        await db.insert(learningRoadmaps).values({ ...rest, userId });
      }
    }

    await db.update(users).set({ consentGiven: true, consentAt: new Date(), updatedAt: new Date() }).where(eq(users.id, userId));
    await logAssessmentEvent(userId, 'sample_cloned', 'Onboarding', null, { source: 'Aarav Krishnan sample' });

    const dashboard = await loadCandidateDashboard(userId);
    res.json({ dashboard });
  } catch (err) {
    handleError(res, err, 'Failed to load sample assessment profile');
  }
});

app.delete('/api/me/account', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await db.delete(users).where(eq(users.id, req.dbUser!.id));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete account');
  }
});

// ==================== CANDIDATE DASHBOARD & PROFILE ====================

app.get('/api/candidate/dashboard', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const dashboard = await loadCandidateDashboard(req.dbUser!.id);
    const resourceRows = await db.select().from(learningResources).where(eq(learningResources.active, true));
    res.json({ dashboard, resources: resourceRows });
  } catch (err) {
    handleError(res, err, 'Failed to load dashboard');
  }
});

app.put('/api/candidate/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        fullName: z.string().max(120).optional(),
        age: z.number().int().min(10).max(95).nullable().optional(),
        gender: z.string().max(60).optional(),
        country: z.string().max(80).optional(),
        location: z.string().max(160).optional(),
        phone: z.string().max(40).optional(),
        employmentStatus: z.string().max(60).optional(),
        careerStage: z.string().max(60).optional(),
        languagesKnown: z.array(z.string()).optional(),
        preferredLocations: z.array(z.string()).optional(),
        certifications: z.array(z.string()).optional(),
        labExperience: z.string().max(1000).optional(),
        internships: z.string().max(1000).optional(),
        bio: z.string().max(1500).optional(),
      })
      .parse(req.body);

    const userId = req.dbUser!.id;
    if (parsed.fullName) {
      await db.update(users).set({ fullName: parsed.fullName, updatedAt: new Date() }).where(eq(users.id, userId));
    }
    const { fullName: _fn, ...profileData } = parsed;
    const [row] = await db
      .insert(candidateProfiles)
      .values({ userId, ...profileData })
      .onConflictDoUpdate({
        target: candidateProfiles.userId,
        set: { ...profileData, updatedAt: new Date() },
      })
      .returning();

    res.json({ profile: row });
  } catch (err) {
    handleError(res, err, 'Failed to save profile');
  }
});

app.post('/api/candidate/education', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        qualification: z.string().min(1).max(120),
        institution: z.string().min(1).max(200),
        university: z.string().max(200).optional(),
        specialization: z.string().min(1).max(160),
        graduationYear: z.number().int().min(1960).max(2040).nullable().optional(),
        scoreType: z.string().max(30).optional(),
        scoreValue: z.string().max(30).optional(),
        subjects: z.array(z.string()).optional(),
        isPrimary: z.boolean().optional(),
      })
      .parse(req.body);

    if (parsed.isPrimary) {
      await db.update(educationDetails).set({ isPrimary: false }).where(eq(educationDetails.userId, req.dbUser!.id));
    }
    const [row] = await db.insert(educationDetails).values({ userId: req.dbUser!.id, ...parsed }).returning();
    res.json({ education: row });
  } catch (err) {
    handleError(res, err, 'Failed to save education');
  }
});

app.delete('/api/candidate/education/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    await db.delete(educationDetails).where(and(eq(educationDetails.id, id), eq(educationDetails.userId, req.dbUser!.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to remove education');
  }
});

app.post('/api/candidate/experience', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        company: z.string().min(1).max(200),
        roleTitle: z.string().min(1).max(160),
        domain: z.string().max(120).optional(),
        startDate: z.string().max(30).optional(),
        endDate: z.string().max(30).optional(),
        isCurrent: z.boolean().optional(),
        description: z.string().max(1500).optional(),
        achievements: z.string().max(1000).optional(),
        skillsUsed: z.array(z.string()).optional(),
      })
      .parse(req.body);

    const [row] = await db.insert(workExperience).values({ userId: req.dbUser!.id, ...parsed }).returning();
    res.json({ experience: row });
  } catch (err) {
    handleError(res, err, 'Failed to save experience');
  }
});

app.delete('/api/candidate/experience/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    await db.delete(workExperience).where(and(eq(workExperience.id, id), eq(workExperience.userId, req.dbUser!.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to remove experience');
  }
});

// Resume / Document AI extraction with user confirmation required
app.post('/api/candidate/documents/extract', requireAuth, upload.single('file'), async (req: AuthRequest, res: Response) => {
  try {
    if (!checkAiRateLimit(req.dbUser!.id)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a minute and try again.' });
      return;
    }
    const file = req.file;
    if (!file) {
      res.status(400).json({ error: 'Please select a PDF, DOCX, or TXT file to upload.' });
      return;
    }
    if (!req.dbUser!.consentGiven) {
      res.status(400).json({ error: 'Please provide consent for document processing before uploading.' });
      return;
    }

    const docType = String(req.body?.docType || 'resume');
    let extractedData: Record<string, unknown>;

    if (file.mimetype === 'application/pdf') {
      extractedData = await extractResumeProfile({
        mimeType: 'application/pdf',
        base64Data: file.buffer.toString('base64'),
        fileName: file.originalname,
      });
    } else if (file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      extractedData = await extractResumeProfile({
        mimeType: file.mimetype,
        rawText: result.value,
        fileName: file.originalname,
      });
    } else {
      extractedData = await extractResumeProfile({
        mimeType: file.mimetype,
        rawText: file.buffer.toString('utf8'),
        fileName: file.originalname,
      });
    }

    const [doc] = await db
      .insert(uploadedDocuments)
      .values({
        userId: req.dbUser!.id,
        docType,
        fileName: file.originalname,
        mimeType: file.mimetype,
        fileSize: file.size,
        extractedData,
        extractionConfirmed: false,
      })
      .returning();

    res.json({ document: doc });
  } catch (err) {
    handleError(res, err, 'Failed to extract document details');
  }
});

app.post('/api/candidate/documents/:id/confirm', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const [doc] = await db
      .select()
      .from(uploadedDocuments)
      .where(and(eq(uploadedDocuments.id, id), eq(uploadedDocuments.userId, req.dbUser!.id)))
      .limit(1);
    if (!doc || !doc.extractedData) {
      res.status(404).json({ error: 'Document extraction not found.' });
      return;
    }

    const userId = req.dbUser!.id;
    const data = doc.extractedData as {
      fullName?: string;
      location?: string;
      phone?: string;
      bio?: string;
      education?: Array<{ qualification?: string; institution?: string; university?: string; specialization?: string; graduationYear?: number; scoreType?: string; scoreValue?: string }>;
      experience?: Array<{ company?: string; roleTitle?: string; domain?: string; startDate?: string; endDate?: string; description?: string; skillsUsed?: string[] }>;
      skills?: Array<{ name?: string; category?: string }>;
      certifications?: string[];
      languagesKnown?: string[];
      projects?: Array<{ title: string; description: string; technologies?: string[] }>;
    };

    if (data.fullName) {
      await db.update(users).set({ fullName: data.fullName, updatedAt: new Date() }).where(eq(users.id, userId));
    }

    await db
      .insert(candidateProfiles)
      .values({
        userId,
        location: data.location || '',
        phone: data.phone || '',
        bio: data.bio || '',
        certifications: data.certifications || [],
        languagesKnown: data.languagesKnown || [],
        projectsSummary: data.projects || [],
      })
      .onConflictDoUpdate({
        target: candidateProfiles.userId,
        set: {
          ...(data.location ? { location: data.location } : {}),
          ...(data.phone ? { phone: data.phone } : {}),
          ...(data.bio ? { bio: data.bio } : {}),
          ...(data.certifications?.length ? { certifications: data.certifications } : {}),
          ...(data.languagesKnown?.length ? { languagesKnown: data.languagesKnown } : {}),
          ...(data.projects?.length ? { projectsSummary: data.projects } : {}),
          updatedAt: new Date(),
        },
      });

    for (const ed of data.education || []) {
      if (ed.qualification && ed.institution && ed.specialization) {
        await db.insert(educationDetails).values({
          userId,
          qualification: ed.qualification,
          institution: ed.institution,
          university: ed.university || '',
          specialization: ed.specialization,
          graduationYear: ed.graduationYear ?? null,
          scoreType: ed.scoreType || 'CGPA',
          scoreValue: ed.scoreValue || '',
          isPrimary: false,
        });
      }
    }

    for (const ex of data.experience || []) {
      if (ex.company && ex.roleTitle) {
        await db.insert(workExperience).values({
          userId,
          company: ex.company,
          roleTitle: ex.roleTitle,
          domain: ex.domain || '',
          startDate: ex.startDate || '',
          endDate: ex.endDate || '',
          description: ex.description || '',
          skillsUsed: ex.skillsUsed || [],
        });
      }
    }

    for (const sk of data.skills || []) {
      if (sk.name) {
        await db.insert(candidateSkills).values({
          userId,
          skillName: sk.name,
          category: sk.category === 'soft' ? 'soft' : 'technical',
          selfReportedLevel: 60,
          assessmentSource: 'self_declared',
          evidenceNotes: `Extracted from ${doc.fileName} (confirmed by candidate)`,
          verified: false,
        });
      }
    }

    const [updated] = await db
      .update(uploadedDocuments)
      .set({ extractionConfirmed: true })
      .where(eq(uploadedDocuments.id, doc.id))
      .returning();

    await logAssessmentEvent(userId, 'document_confirmed', 'Profile', null, { fileName: doc.fileName });
    res.json({ document: updated });
  } catch (err) {
    handleError(res, err, 'Failed to apply extracted profile');
  }
});

// ==================== PERSONALITY & APTITUDE ASSESSMENTS ====================

app.get('/api/assessments/personality', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const questions = await db.select().from(personalityQuestions).where(eq(personalityQuestions.active, true)).orderBy(personalityQuestions.sortOrder);
    const responses = await db.select().from(personalityResponses).where(eq(personalityResponses.userId, req.dbUser!.id));
    const summary = computePersonalitySummary(questions, responses);
    res.json({ questions, responses, summary });
  } catch (err) {
    handleError(res, err, 'Failed to load personality assessment');
  }
});

app.post('/api/assessments/personality', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        answers: z.array(
          z.object({
            questionId: z.number().int(),
            responseValue: z.string(),
            responseText: z.string().optional(),
            scoreNumeric: z.number().min(0).max(100),
          }),
        ),
        languageUsed: z.string().default('en'),
      })
      .parse(req.body);

    const userId = req.dbUser!.id;
    for (const ans of parsed.answers) {
      await db
        .insert(personalityResponses)
        .values({
          userId,
          questionId: ans.questionId,
          languageUsed: parsed.languageUsed,
          responseValue: ans.responseValue,
          responseText: ans.responseText ?? '',
          scoreNumeric: ans.scoreNumeric,
        })
        .onConflictDoUpdate({
          target: [personalityResponses.userId, personalityResponses.questionId],
          set: {
            responseValue: ans.responseValue,
            responseText: ans.responseText ?? '',
            scoreNumeric: ans.scoreNumeric,
            languageUsed: parsed.languageUsed,
            updatedAt: new Date(),
          },
        });
    }

    const questions = await db.select().from(personalityQuestions).where(eq(personalityQuestions.active, true)).orderBy(personalityQuestions.sortOrder);
    const responses = await db.select().from(personalityResponses).where(eq(personalityResponses.userId, userId));
    const summary = computePersonalitySummary(questions, responses);
    await logAssessmentEvent(userId, 'personality_saved', 'Personality Assessment', summary.totalAnswered, { consistency: summary.consistencyStatus });
    res.json({ summary, responses });
  } catch (err) {
    handleError(res, err, 'Failed to save personality responses');
  }
});

app.get('/api/assessments/aptitude', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const questions = await db.select().from(aptitudeQuestions).where(eq(aptitudeQuestions.active, true)).orderBy(aptitudeQuestions.sortOrder);
    const responses = await db.select().from(aptitudeResponses).where(eq(aptitudeResponses.userId, req.dbUser!.id));
    const summary = computeAptitudeSummary(questions, responses);
    res.json({
      questions: questions.map(({ correctAnswer: _ca, ...safeQ }) => safeQ),
      responses,
      summary,
    });
  } catch (err) {
    handleError(res, err, 'Failed to load aptitude test');
  }
});

app.post('/api/assessments/aptitude', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        answers: z.array(
          z.object({
            questionId: z.number().int(),
            selectedAnswer: z.string(),
            timeSpentSec: z.number().int().min(0).max(3600).optional(),
          }),
        ),
        languageUsed: z.string().default('en'),
      })
      .parse(req.body);

    const userId = req.dbUser!.id;
    const questions = await db.select().from(aptitudeQuestions).where(eq(aptitudeQuestions.active, true));
    const qMap = new Map(questions.map((q) => [q.id, q]));

    for (const ans of parsed.answers) {
      const q = qMap.get(ans.questionId);
      if (!q) continue;
      const isCorrect = ans.selectedAnswer.trim() === q.correctAnswer.trim();
      await db
        .insert(aptitudeResponses)
        .values({
          userId,
          questionId: q.id,
          languageUsed: parsed.languageUsed,
          selectedAnswer: ans.selectedAnswer,
          isCorrect,
          score: isCorrect ? 10 : 0,
          timeSpentSec: ans.timeSpentSec ?? 0,
        })
        .onConflictDoUpdate({
          target: [aptitudeResponses.userId, aptitudeResponses.questionId],
          set: {
            selectedAnswer: ans.selectedAnswer,
            isCorrect,
            score: isCorrect ? 10 : 0,
            timeSpentSec: ans.timeSpentSec ?? 0,
            languageUsed: parsed.languageUsed,
          },
        });
    }

    const responses = await db.select().from(aptitudeResponses).where(eq(aptitudeResponses.userId, userId));
    const summary = computeAptitudeSummary(questions, responses);
    await logAssessmentEvent(userId, 'aptitude_submitted', 'Aptitude Test', summary.overallScore, { answered: summary.totalAnswered });
    res.json({ summary, responses });
  } catch (err) {
    handleError(res, err, 'Failed to submit aptitude answers');
  }
});

// ==================== ADAPTIVE SUBJECT KNOWLEDGE ASSESSMENT ====================

app.get('/api/assessments/knowledge', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const specFilter = req.query.specialization ? String(req.query.specialization) : '';
    const banks = await db.select().from(knowledgeQuestionBanks).where(eq(knowledgeQuestionBanks.active, true));
    const allQs = await db.select().from(knowledgeQuestions).where(eq(knowledgeQuestions.active, true)).orderBy(knowledgeQuestions.id);
    const filteredQs = specFilter
      ? allQs.filter((q) => q.specialization.toLowerCase() === specFilter.toLowerCase())
      : allQs;
    const responses = await db.select().from(knowledgeResponses).where(eq(knowledgeResponses.userId, req.dbUser!.id)).orderBy(desc(knowledgeResponses.createdAt));

    const qMap = new Map(allQs.map((q) => [q.id, q]));
    const enriched = responses.map((kr) => {
      const q = qMap.get(kr.questionId);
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
    const summary = computeKnowledgeSummary(enriched);

    res.json({
      banks,
      questions: filteredQs.map(({ correctAnswer: _ca, ...safe }) => safe),
      attempts: enriched,
      summary,
    });
  } catch (err) {
    handleError(res, err, 'Failed to load knowledge assessment');
  }
});

app.post('/api/assessments/knowledge/generate', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!checkAiRateLimit(req.dbUser!.id)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a minute.' });
      return;
    }
    const parsed = z
      .object({
        qualification: z.string().min(1).max(120),
        specialization: z.string().min(1).max(160),
        difficulty: z.enum(['fundamental', 'intermediate', 'advanced', 'practical', 'analytical', 'industry', 'emerging']).default('intermediate'),
        format: z.enum(['mcq', 'numerical', 'descriptive', 'scenario', 'case_study']).default('mcq'),
        targetTopic: z.string().max(120).optional(),
        prerequisiteFocus: z.string().max(120).optional(),
        languageCode: z.string().default('en'),
      })
      .parse(req.body);

    const existing = await db.select({ prompt: knowledgeQuestions.prompt }).from(knowledgeQuestions).where(eq(knowledgeQuestions.specialization, parsed.specialization)).limit(20);
    const generated = await generateAdaptiveKnowledgeQuestion({
      ...parsed,
      avoidPrompts: existing.map((e) => e.prompt),
    });

    const [saved] = await db
      .insert(knowledgeQuestions)
      .values({
        qualification: parsed.qualification,
        specialization: parsed.specialization,
        subjectArea: generated.subjectArea,
        topic: generated.topic,
        difficulty: generated.difficulty,
        format: generated.format,
        prompt: generated.prompt,
        options: generated.options ?? [],
        correctAnswer: generated.correctAnswer,
        markingRubric: generated.markingRubric,
        explanation: generated.explanation,
        prerequisiteTopic: generated.prerequisiteTopic,
        maxScore: generated.maxScore || 10,
        isAiGenerated: true,
        createdByUserId: req.dbUser!.id,
      })
      .returning();

    const { correctAnswer: _ca, ...safeQ } = saved;
    res.json({ question: safeQ });
  } catch (err) {
    handleError(res, err, 'Failed to generate adaptive question');
  }
});

app.post('/api/assessments/knowledge/submit', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        questionId: z.number().int(),
        submittedAnswer: z.string().min(1).max(4000),
        languageCode: z.string().default('en'),
      })
      .parse(req.body);

    const [q] = await db.select().from(knowledgeQuestions).where(eq(knowledgeQuestions.id, parsed.questionId)).limit(1);
    if (!q) {
      res.status(404).json({ error: 'Question not found.' });
      return;
    }

    let score = 0;
    let isCorrect = false;
    let feedback = q.explanation || '';
    let rubricBreakdown: Array<{ criterion: string; earned: number; max: number; note: string }> = [];
    let evaluatedBy = 'auto';

    if (q.format === 'mcq') {
      isCorrect = parsed.submittedAnswer.trim().toLowerCase() === (q.correctAnswer || '').trim().toLowerCase();
      score = isCorrect ? q.maxScore : 0;
      feedback = isCorrect
        ? `Correct. ${q.explanation || ''}`
        : `Incorrect. Expected: ${q.correctAnswer}. ${q.explanation || ''}`;
    } else {
      if (!checkAiRateLimit(req.dbUser!.id)) {
        res.status(429).json({ error: 'Too many AI grading requests. Please wait a minute.' });
        return;
      }
      const evalRes = await evaluateDescriptiveAnswer({
        questionPrompt: q.prompt,
        specialization: q.specialization,
        markingRubric: q.markingRubric || 'Technical accuracy (5 pts), clarity & reasoning (3 pts), practical grounding (2 pts).',
        expectedAnswer: q.correctAnswer || q.explanation || '',
        submittedAnswer: parsed.submittedAnswer,
        maxScore: q.maxScore,
        languageCode: parsed.languageCode,
      });
      score = Math.min(q.maxScore, Math.max(0, Math.round(evalRes.score * 10) / 10));
      isCorrect = evalRes.isCorrect;
      feedback = evalRes.feedback;
      rubricBreakdown = evalRes.rubricBreakdown;
      evaluatedBy = 'ai_rubric';
    }

    const [attempt] = await db
      .insert(knowledgeResponses)
      .values({
        userId: req.dbUser!.id,
        questionId: q.id,
        languageUsed: parsed.languageCode,
        submittedAnswer: parsed.submittedAnswer,
        score,
        maxScore: q.maxScore,
        rubricBreakdown,
        aiFeedback: feedback,
        isCorrect,
        difficultyAtAttempt: q.difficulty,
        evaluatedBy,
      })
      .returning();

    // Adaptive progression suggestion
    const order = ['fundamental', 'intermediate', 'advanced', 'practical', 'analytical', 'industry', 'emerging'];
    const idx = Math.max(0, order.indexOf(q.difficulty));
    const nextSuggestedDifficulty = isCorrect ? order[Math.min(order.length - 1, idx + 1)] : order[Math.max(0, idx - 1)];

    await logAssessmentEvent(req.dbUser!.id, 'knowledge_answered', 'Knowledge Assessment', (score / q.maxScore) * 100, {
      subject: q.subjectArea,
      difficulty: q.difficulty,
    });

    res.json({
      attempt: {
        ...attempt,
        subjectArea: q.subjectArea,
        topic: q.topic,
        difficulty: q.difficulty,
        format: q.format,
        prompt: q.prompt,
        prerequisiteTopic: q.prerequisiteTopic,
      },
      nextSuggestedDifficulty,
      prerequisiteGapToCheck: !isCorrect ? q.prerequisiteTopic : null,
    });
  } catch (err) {
    handleError(res, err, 'Failed to evaluate knowledge answer');
  }
});

// ==================== SKILLS & PREFERENCES ====================

app.get('/api/skills/catalog', requireAuth, async (_req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const rows = await db.select().from(skills).orderBy(skills.category, skills.name);
    res.json({ skills: rows });
  } catch (err) {
    handleError(res, err, 'Failed to load skills catalog');
  }
});

app.post('/api/candidate/skills', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        skillName: z.string().min(1).max(120),
        category: z.enum(['technical', 'soft', 'domain_tool']).default('technical'),
        selfReportedLevel: z.number().min(0).max(100),
        assessedLevel: z.number().min(0).max(100).nullable().optional(),
        evidenceNotes: z.string().max(500).optional(),
        assessmentSource: z
          .enum(['self_declared', 'knowledge_verified', 'project_demonstrated', 'professionally_verified'])
          .default('self_declared'),
      })
      .parse(req.body);

    const verified = parsed.assessmentSource !== 'self_declared';
    const [row] = await db
      .insert(candidateSkills)
      .values({
        userId: req.dbUser!.id,
        ...parsed,
        verified,
      })
      .returning();

    res.json({ skill: row });
  } catch (err) {
    handleError(res, err, 'Failed to save skill');
  }
});

app.delete('/api/candidate/skills/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    await db.delete(candidateSkills).where(and(eq(candidateSkills.id, id), eq(candidateSkills.userId, req.dbUser!.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete skill');
  }
});

app.put('/api/candidate/preferences', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        industryPreferences: z.array(z.string()).default([]),
        rolePreferences: z.array(z.string()).default([]),
        workEnvironments: z.array(z.string()).default([]),
        careerPrioritiesRanked: z.array(z.string()).default([]),
        relocate: z.boolean().default(true),
        travel: z.boolean().default(true),
        higherEducation: z.boolean().default(false),
        learnNewTech: z.boolean().default(true),
        workingHours: z.string().default('standard'),
        salaryExpectationMin: z.number().int().min(0).nullable().optional(),
        salaryExpectationMax: z.number().int().min(0).nullable().optional(),
        companySize: z.string().default('any'),
        sectorPreference: z.string().default('both'),
        notes: z.string().max(1500).optional(),
      })
      .parse(req.body);

    const [row] = await db
      .insert(careerPreferences)
      .values({ userId: req.dbUser!.id, ...parsed })
      .onConflictDoUpdate({
        target: careerPreferences.userId,
        set: { ...parsed, updatedAt: new Date() },
      })
      .returning();

    await logAssessmentEvent(req.dbUser!.id, 'preferences_updated', 'Career Preferences');
    res.json({ preferences: row });
  } catch (err) {
    handleError(res, err, 'Failed to save career preferences');
  }
});

// ==================== COMPATIBILITY, AI RECOMMENDATIONS & ROADMAP ====================

app.post('/api/compatibility/compute', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const results = await recomputeJobCompatibilityForUser(req.dbUser!.id, req.dbUser!.id);
    const dashboard = await loadCandidateDashboard(req.dbUser!.id);
    res.json({ compatibility: dashboard.compatibility, count: results.length });
  } catch (err) {
    handleError(res, err, 'Failed to compute job compatibility');
  }
});

app.post('/api/recommendations/generate', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!checkAiRateLimit(req.dbUser!.id)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a minute.' });
      return;
    }
    const langCode = String(req.body?.languageCode || req.dbUser!.preferredLanguage || 'en');
    const dashboard = await loadCandidateDashboard(req.dbUser!.id);
    if (dashboard.compatibility.length === 0) {
      await recomputeJobCompatibilityForUser(req.dbUser!.id, req.dbUser!.id);
    }
    const fresh = await loadCandidateDashboard(req.dbUser!.id);

    const aiResult = await generateCareerRecommendationsAi({
      candidateSummary: {
        name: fresh.user.fullName,
        educations: fresh.educations.map((e) => ({ q: e.qualification, s: e.specialization, score: e.scoreValue })),
        knowledge: fresh.knowledgeSummary,
        aptitude: { overall: fresh.aptitudeSummary.overallScore, domains: fresh.aptitudeSummary.domains },
        personalityStrengths: fresh.personalitySummary.strengths,
        skills: fresh.skills.map((s) => ({ name: s.skillName, source: s.assessmentSource, level: s.assessedLevel ?? s.selfReportedLevel })),
        preferences: fresh.preferences,
      },
      topCompatibilityRoles: fresh.compatibility.slice(0, 10).map((c) => ({
        title: c.jobTitle,
        industry: c.industry,
        overallScore: c.overallScore,
        classification: c.classification,
        missingRequirements: c.missingRequirements,
      })),
      languageCode: langCode,
    });

    await db.delete(careerRecommendations).where(eq(careerRecommendations.userId, req.dbUser!.id));
    const compatByTitle = new Map(fresh.compatibility.map((c) => [c.jobTitle.toLowerCase(), c.overallScore]));

    const saved = [];
    for (const rec of aiResult.recommendations) {
      const [row] = await db
        .insert(careerRecommendations)
        .values({
          userId: req.dbUser!.id,
          pathTier: rec.pathTier,
          jobTitle: rec.jobTitle,
          compatibilityScore: compatByTitle.get(rec.jobTitle.toLowerCase()) ?? null,
          suitabilityReason: rec.suitabilityReason,
          strengths: rec.strengths,
          knowledgeGaps: rec.knowledgeGaps,
          requiredCertifications: rec.requiredCertifications,
          recommendedCourses: rec.recommendedCourses,
          skillsToDevelop: rec.skillsToDevelop,
          suggestedProjects: rec.suggestedProjects,
          preparationDuration: rec.preparationDuration,
          careerProgression: rec.careerProgression,
          targetEmployers: rec.targetEmployers,
          isAiGenerated: true,
        })
        .returning();
      saved.push(row);
    }

    await logAssessmentEvent(req.dbUser!.id, 'recommendations_generated', 'Career Recommendations', null, {
      count: saved.length,
      model: getGeminiModel(),
    });

    res.json({ recommendations: saved, counsellorNarrative: aiResult.counsellorNarrative });
  } catch (err) {
    handleError(res, err, 'Failed to generate career recommendations');
  }
});

app.post('/api/roadmap/generate', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!checkAiRateLimit(req.dbUser!.id)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a minute.' });
      return;
    }
    const parsed = z
      .object({
        targetRoleTitle: z.string().min(2).max(160),
        languageCode: z.string().default('en'),
      })
      .parse(req.body);

    const dashboard = await loadCandidateDashboard(req.dbUser!.id);
    const aiRoadmap = await generateLearningRoadmapAi({
      targetRoleTitle: parsed.targetRoleTitle,
      candidateSummary: {
        education: dashboard.educations[0],
        knowledgeWeakSubjects: dashboard.knowledgeSummary.weakSubjects,
        missingFoundations: dashboard.knowledgeSummary.missingFoundations,
        skills: dashboard.skills.map((s) => `${s.skillName} (${s.assessmentSource})`),
      },
      languageCode: parsed.languageCode,
    });

    await db.delete(learningRoadmaps).where(eq(learningRoadmaps.userId, req.dbUser!.id));
    const saved = [];
    for (const ph of aiRoadmap.phases) {
      const [row] = await db
        .insert(learningRoadmaps)
        .values({
          userId: req.dbUser!.id,
          targetRoleTitle: parsed.targetRoleTitle,
          phaseNumber: ph.phaseNumber,
          phaseTitle: ph.phaseTitle,
          objective: ph.objective,
          weeklyObjectives: ph.weeklyObjectives,
          dailyActivities: ph.dailyActivities,
          resources: ph.resources,
          assignments: ph.assignments,
          assessmentTests: ph.assessmentTests,
          projectMilestones: ph.projectMilestones,
          durationWeeks: ph.durationWeeks || 3,
          isAiGenerated: true,
        })
        .returning();
      saved.push(row);
    }

    await logAssessmentEvent(req.dbUser!.id, 'roadmap_generated', 'Learning Roadmap', null, { targetRole: parsed.targetRoleTitle });
    res.json({ roadmaps: saved });
  } catch (err) {
    handleError(res, err, 'Failed to generate roadmap');
  }
});

app.post('/api/roadmap/progress', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        roadmapId: z.number().int(),
        itemKey: z.string().min(1).max(120),
        itemTitle: z.string().min(1).max(300),
        itemType: z.string().default('activity'),
        completed: z.boolean(),
      })
      .parse(req.body);

    const [row] = await db
      .insert(learningProgress)
      .values({
        userId: req.dbUser!.id,
        ...parsed,
        completedAt: parsed.completed ? new Date() : null,
      })
      .onConflictDoUpdate({
        target: [learningProgress.userId, learningProgress.roadmapId, learningProgress.itemKey],
        set: {
          completed: parsed.completed,
          completedAt: parsed.completed ? new Date() : null,
          updatedAt: new Date(),
        },
      })
      .returning();

    res.json({ progress: row });
  } catch (err) {
    handleError(res, err, 'Failed to update progress');
  }
});

app.post('/api/reports/save', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        reportType: z.enum(['career', 'class12_pathway']).default('career'),
        languageCode: z.string().default('en'),
        reportTitle: z.string().min(1).max(200),
        counsellorNarrative: z.string().max(4000).optional(),
      })
      .parse(req.body);

    const dashboard = await loadCandidateDashboard(req.dbUser!.id);
    const [row] = await db
      .insert(assessmentReports)
      .values({
        userId: req.dbUser!.id,
        reportType: parsed.reportType,
        languageCode: parsed.languageCode,
        reportTitle: parsed.reportTitle,
        summarySnapshot: {
          completionPercentage: dashboard.completionPercentage,
          knowledgeOverall: dashboard.knowledgeSummary.overallScore,
          aptitudeOverall: dashboard.aptitudeSummary.overallScore,
          topRole: dashboard.compatibility[0]?.jobTitle ?? null,
          topScore: dashboard.compatibility[0]?.overallScore ?? null,
        },
        counsellorNarrative: parsed.counsellorNarrative ?? '',
        methodologyNote: 'Transparent deterministic weighting (Education 15%, Knowledge 20%, Skills 20%, Aptitude 10%, Personality 10%, Interest 15%, Experience 10%). Missing dimensions excluded from denominator.',
        modelVersion: getGeminiModel(),
        scoringVersion: SCORING_VERSION,
      })
      .returning();

    await logAssessmentEvent(req.dbUser!.id, 'report_exported', 'Reports', dashboard.compatibility[0]?.overallScore ?? null, { reportType: parsed.reportType });
    res.json({ report: row });
  } catch (err) {
    handleError(res, err, 'Failed to record report');
  }
});

// ==================== MODULE 21: CLASS 12 TO CAREER PATHWAY ====================

app.put('/api/class12/profile', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        educationBoard: z.string().max(120).optional(),
        country: z.string().max(80).optional(),
        state: z.string().max(80).optional(),
        completionStatus: z.enum(['completed', 'appearing', 'gap_year']).optional(),
        stream: z.string().max(60).optional(),
        overallPercentage: z.number().min(0).max(100).nullable().optional(),
        subjectMarks: z.record(z.string(), z.number().min(0).max(100)).optional(),
        entranceExams: z
          .array(z.object({ name: z.string(), status: z.string(), scoreOrPercentile: z.string().optional() }))
          .optional(),
        favouriteSubjects: z.array(z.string()).optional(),
        curiosityAreas: z.array(z.string()).optional(),
        preferredCollegeLocations: z.array(z.string()).optional(),
        preferredStudyLanguage: z.string().max(60).optional(),
        budgetPreference: z.string().max(60).optional(),
        preferredLearningStyle: z.string().max(80).optional(),
        longTermAmbition: z.string().max(500).optional(),
      })
      .parse(req.body);

    const [row] = await db
      .insert(class12Profiles)
      .values({ userId: req.dbUser!.id, ...parsed })
      .onConflictDoUpdate({
        target: class12Profiles.userId,
        set: { ...parsed, updatedAt: new Date() },
      })
      .returning();

    res.json({ class12Profile: row });
  } catch (err) {
    handleError(res, err, 'Failed to save Class 12 profile');
  }
});

app.post('/api/class12/compute-degrees', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const dashboard = await loadCandidateDashboard(req.dbUser!.id);
    const c12 = dashboard.class12Profile;
    if (!c12) {
      res.status(400).json({ error: 'Please complete your Class 12 stream and subject details first.' });
      return;
    }

    await db.delete(degreeCompatibilityResults).where(eq(degreeCompatibilityResults.userId, req.dbUser!.id));
    const saved = [];
    for (const deg of dashboard.degrees) {
      const calc = computeDegreeCompatibility(
        {
          stream: c12.stream ?? '',
          overallPercentage: c12.overallPercentage ?? null,
          subjectMarks: c12.subjectMarks ?? {},
          favouriteSubjects: c12.favouriteSubjects ?? [],
          curiosityAreas: c12.curiosityAreas ?? [],
          preferredLearningStyle: c12.preferredLearningStyle ?? '',
          longTermAmbition: c12.longTermAmbition ?? '',
        },
        {
          knowledgeOverall: dashboard.knowledgeSummary.overallScore,
          aptitudeOverall: dashboard.aptitudeSummary.overallScore,
          personalityDims: dashboard.personalitySummary.dimensions,
        },
        {
          degreeName: deg.degreeName,
          category: deg.category,
          requiredStreams: deg.requiredStreams ?? [],
          requiredSubjects: deg.requiredSubjects ?? [],
          minPercentageGeneral: deg.minPercentageGeneral ?? 50,
          interestTags: deg.interestTags ?? [],
          workEnvironments: deg.workEnvironments ?? [],
          careerOptions: deg.careerOptions ?? [],
        },
      );
      const [row] = await db
        .insert(degreeCompatibilityResults)
        .values({ userId: req.dbUser!.id, degreeId: deg.id, ...calc })
        .returning();
      saved.push({ ...row, degree: deg });
    }
    saved.sort((a, b) => b.suitabilityScore - a.suitabilityScore);
    await logAssessmentEvent(req.dbUser!.id, 'degree_matching_computed', 'Class 12 Pathways', saved[0]?.suitabilityScore ?? null, { stream: c12.stream });
    res.json({ degreeMatches: saved });
  } catch (err) {
    handleError(res, err, 'Failed to compute degree compatibility');
  }
});

app.post('/api/class12/pathway/generate', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (!checkAiRateLimit(req.dbUser!.id)) {
      res.status(429).json({ error: 'Too many AI requests. Please wait a minute.' });
      return;
    }
    const parsed = z
      .object({
        degreeId: z.number().int(),
        trackType: z.enum(['employment', 'higher_studies', 'government', 'research', 'entrepreneurship', 'international']).default('employment'),
        languageCode: z.string().default('en'),
      })
      .parse(req.body);

    const [deg] = await db.select().from(degreePrograms).where(eq(degreePrograms.id, parsed.degreeId)).limit(1);
    if (!deg) {
      res.status(404).json({ error: 'Degree programme not found.' });
      return;
    }
    const [c12] = await db.select().from(class12Profiles).where(eq(class12Profiles.userId, req.dbUser!.id)).limit(1);

    const generated = await generateDegreePathwayAi({
      degreeName: deg.degreeName,
      trackType: parsed.trackType,
      studentContext: { stream: c12?.stream, percentage: c12?.overallPercentage, ambition: c12?.longTermAmbition },
      languageCode: parsed.languageCode,
    });

    const [saved] = await db
      .insert(degreePathwayRoadmaps)
      .values({
        userId: req.dbUser!.id,
        degreeId: deg.id,
        degreeName: deg.degreeName,
        trackType: parsed.trackType,
        stages: generated.stages,
        certifications: generated.certifications,
        entranceExams: generated.entranceExams,
        licensingNote: generated.licensingNote,
        isAiGenerated: true,
      })
      .returning();

    res.json({ pathway: saved });
  } catch (err) {
    handleError(res, err, 'Failed to generate degree pathway');
  }
});

// ==================== MULTILINGUAL QUESTION TRANSLATION CACHE ====================

app.post('/api/translations/translate-question', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        resourceKey: z.string().min(1).max(160),
        targetLanguage: z.enum(['ta', 'hi', 'te', 'ml', 'kn']),
        prompt: z.string().min(1).max(3000),
        options: z.array(z.string()).optional(),
      })
      .parse(req.body);

    const existing = await db
      .select()
      .from(translationResources)
      .where(and(eq(translationResources.resourceKey, parsed.resourceKey), eq(translationResources.languageCode, parsed.targetLanguage)))
      .limit(1);

    if (existing[0]) {
      res.json({ translation: existing[0], cached: true });
      return;
    }

    if (!checkAiRateLimit(req.dbUser!.id, 40)) {
      res.status(429).json({ error: 'Translation rate limit reached. Try again shortly.' });
      return;
    }

    const aiTrans = await translateTextBatch({
      targetLanguage: parsed.targetLanguage,
      prompt: parsed.prompt,
      options: parsed.options,
    });

    const [saved] = await db
      .insert(translationResources)
      .values({
        resourceKey: parsed.resourceKey,
        languageCode: parsed.targetLanguage,
        translatedText: aiTrans.translatedText,
        translatedOptions: aiTrans.translatedOptions,
        domainGlossary: aiTrans.domainGlossary ?? {},
        verificationStatus: 'machine_draft',
      })
      .onConflictDoUpdate({
        target: [translationResources.resourceKey, translationResources.languageCode],
        set: { translatedText: aiTrans.translatedText, translatedOptions: aiTrans.translatedOptions, updatedAt: new Date() },
      })
      .returning();

    res.json({ translation: saved, cached: false });
  } catch (err) {
    handleError(res, err, 'Failed to translate question');
  }
});

// ==================== ADMIN & MULTI-TENANT INSTITUTION ROUTES ====================

// Atomic first-run Super Admin claim (strictly locked once ANY super_admin exists)
app.post('/api/admin/claim', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const existing = await db.select().from(adminUsers).where(eq(adminUsers.assignedRole, 'super_admin')).limit(1);
    if (existing.length > 0) {
      res.status(409).json({ error: 'A Super Administrator is already configured for this platform.' });
      return;
    }
    await db
      .insert(adminUsers)
      .values({
        userId: req.dbUser!.id,
        assignedRole: 'super_admin',
        permissions: ['all'],
      })
      .onConflictDoNothing();
    await db.update(users).set({ role: 'super_admin', updatedAt: new Date() }).where(eq(users.id, req.dbUser!.id));
    res.json({ role: 'super_admin' });
  } catch (err) {
    handleError(res, err, 'Failed to claim administrator access');
  }
});

const ADMIN_ROLES = ['super_admin', 'institution_admin', 'placement_officer', 'counsellor'];

app.get('/api/admin/overview', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    await ensureSeeded();
    const role = req.adminRecord?.assignedRole || req.dbUser!.role;
    const tenantInstId = req.adminRecord?.institutionId ?? req.dbUser!.institutionId;

    const allUsers = await db.select().from(users).orderBy(desc(users.createdAt));
    const scopedUsers =
      role === 'super_admin'
        ? allUsers
        : tenantInstId
          ? allUsers.filter((u) => u.institutionId === tenantInstId)
          : allUsers.filter((u) => u.isDemo || u.id === req.dbUser!.id);

    const userIds = scopedUsers.map((u) => u.id);
    const [allCompat, allKR, allAR, weights, allInst, allRoles, allDegrees, allBanks, allRes] = await Promise.all([
      userIds.length > 0 ? db.select().from(jobCompatibilityResults).where(inArray(jobCompatibilityResults.userId, userIds)) : [],
      userIds.length > 0 ? db.select().from(knowledgeResponses).where(inArray(knowledgeResponses.userId, userIds)) : [],
      userIds.length > 0 ? db.select().from(aptitudeResponses).where(inArray(aptitudeResponses.userId, userIds)) : [],
      getActiveJobWeights(),
      db.select().from(institutions).orderBy(institutions.name),
      db.select().from(jobRoles).orderBy(jobRoles.title),
      db.select().from(degreePrograms).orderBy(degreePrograms.category, degreePrograms.degreeName),
      db.select().from(knowledgeQuestionBanks),
      db.select().from(learningResources).orderBy(desc(learningResources.id)),
    ]);

    // Aggregate per department without exposing raw personality answers to institutional admins
    const deptBuckets: Record<string, { candidates: number; compatSum: number; compatCount: number }> = {};
    const candidatesList = scopedUsers.map((u) => {
      const uc = allCompat.filter((c) => c.userId === u.id).sort((a, b) => b.overallScore - a.overallScore);
      const uk = allKR.filter((r) => r.userId === u.id);
      const ua = allAR.filter((r) => r.userId === u.id);
      const kAvg = uk.length > 0 ? Math.round((uk.reduce((s, x) => s + (x.score / Math.max(x.maxScore, 1)) * 100, 0) / uk.length) * 10) / 10 : null;
      const aAvg = ua.length > 0 ? Math.round((ua.filter((x) => x.isCorrect).length / ua.length) * 1000) / 10 : null;
      const topCompat = uc[0]?.overallScore ?? null;
      const dept = u.department || 'Unassigned';
      if (!deptBuckets[dept]) deptBuckets[dept] = { candidates: 0, compatSum: 0, compatCount: 0 };
      deptBuckets[dept].candidates += 1;
      if (topCompat !== null) {
        deptBuckets[dept].compatSum += topCompat;
        deptBuckets[dept].compatCount += 1;
      }
      return {
        id: u.id,
        fullName: u.fullName,
        email: u.email,
        role: u.role,
        institutionName: u.institutionName || 'Independent',
        department: dept,
        preferredLanguage: u.preferredLanguage,
        consentGiven: u.consentGiven,
        isDemo: u.isDemo,
        knowledgeScore: kAvg,
        aptitudeScore: aAvg,
        topCompatibilityScore: topCompat,
        completedAssessments: [uk.length > 0, ua.length > 0, uc.length > 0].filter(Boolean).length,
      };
    });

    const departmentAnalytics = Object.entries(deptBuckets).map(([department, v]) => ({
      department,
      candidates: v.candidates,
      avgTopCompatibility: v.compatCount > 0 ? Math.round((v.compatSum / v.compatCount) * 10) / 10 : 0,
    }));

    res.json({
      stats: {
        totalCandidates: scopedUsers.length,
        withCompatibility: candidatesList.filter((c) => c.topCompatibilityScore !== null).length,
        totalJobRoles: allRoles.length,
        totalDegrees: allDegrees.length,
        totalInstitutions: allInst.length,
      },
      candidates: candidatesList,
      departmentAnalytics,
      weights,
      institutions: allInst,
      jobRoles: allRoles,
      degrees: allDegrees,
      questionBanks: allBanks,
      resources: allRes,
    });
  } catch (err) {
    handleError(res, err, 'Failed to load admin analytics');
  }
});

app.get('/api/admin/export-csv', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const allUsers = await db.select().from(users).orderBy(users.id);
    const allCompat = await db.select().from(jobCompatibilityResults);
    const header = ['Candidate ID', 'Name', 'Email', 'Department', 'Institution', 'Language', 'Consent', 'Top Compatibility %', 'Classification'].map(escapeCsvCell).join(',');
    const lines = allUsers.map((u) => {
      const top = allCompat.filter((c) => c.userId === u.id).sort((a, b) => b.overallScore - a.overallScore)[0];
      return [
        u.id,
        u.fullName,
        u.email,
        u.department || 'Unassigned',
        u.institutionName || 'Independent',
        u.preferredLanguage,
        u.consentGiven ? 'Yes' : 'No',
        top?.overallScore ?? 'Pending',
        top?.classification ?? 'Pending',
      ]
        .map(escapeCsvCell)
        .join(',');
    });
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="careeriq-candidates.csv"');
    res.send([header, ...lines].join('\n'));
  } catch (err) {
    handleError(res, err, 'Failed to export CSV');
  }
});

app.put('/api/admin/weights', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        education: z.number().min(0).max(100),
        knowledge: z.number().min(0).max(100),
        skills: z.number().min(0).max(100),
        aptitude: z.number().min(0).max(100),
        personality: z.number().min(0).max(100),
        interest: z.number().min(0).max(100),
        experience: z.number().min(0).max(100),
      })
      .parse(req.body);

    const total = Object.values(parsed).reduce((a, b) => a + b, 0);
    if (Math.abs(total - 100) > 0.5) {
      res.status(400).json({ error: `Weights must sum to 100% (currently ${total}%).` });
      return;
    }

    const [row] = await db
      .insert(compatibilityWeights)
      .values({ configKey: 'default', ...parsed, updatedByUserId: req.dbUser!.id })
      .onConflictDoUpdate({
        target: compatibilityWeights.configKey,
        set: { ...parsed, updatedByUserId: req.dbUser!.id, updatedAt: new Date() },
      })
      .returning();

    res.json({ weights: row });
  } catch (err) {
    handleError(res, err, 'Failed to update compatibility weights');
  }
});

app.post('/api/admin/job-roles', requireAuth, requireRoles(['super_admin', 'institution_admin']), async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        title: z.string().min(2).max(160),
        industry: z.string().min(2).max(120),
        description: z.string().max(1000).optional(),
        requiredQualification: z.string().min(1).max(120),
        requiredSpecialization: z.string().min(1).max(160),
        coreKnowledgeTopics: z.array(z.string()).default([]),
        requiredSkills: z.array(z.string()).default([]),
        salaryRangeMin: z.number().int().min(0).nullable().optional(),
        salaryRangeMax: z.number().int().min(0).nullable().optional(),
        growthOutlook: z.string().max(240).optional(),
        sector: z.enum(['private', 'government']).default('private'),
      })
      .parse(req.body);

    const [row] = await db.insert(jobRoles).values(parsed).returning();
    res.json({ jobRole: row });
  } catch (err) {
    handleError(res, err, 'Failed to create job role');
  }
});

app.delete('/api/admin/job-roles/:id', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res: Response) => {
  try {
    await db.delete(jobRoles).where(eq(jobRoles.id, Number(req.params.id)));
    res.json({ deleted: true });
  } catch (err) {
    handleError(res, err, 'Failed to delete job role');
  }
});

app.post('/api/admin/institutions', requireAuth, requireRoles(['super_admin', 'institution_admin']), async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        name: z.string().min(2).max(200),
        institutionType: z.enum(['college', 'university', 'school', 'counselling_centre']).default('college'),
        state: z.string().max(100).optional(),
        country: z.string().max(80).default('India'),
        accreditation: z.string().max(160).optional(),
        affiliation: z.string().max(160).optional(),
        website: z.string().max(250).optional(),
        departments: z.array(z.string()).default([]),
      })
      .parse(req.body);

    if (parsed.website && !/^https?:\/\//i.test(parsed.website)) {
      res.status(400).json({ error: 'Website URL must start with http:// or https://' });
      return;
    }

    const [row] = await db
      .insert(institutions)
      .values({ ...parsed, lastVerifiedDate: new Date().toISOString().slice(0, 7) })
      .returning();
    res.json({ institution: row });
  } catch (err) {
    handleError(res, err, 'Failed to save institution');
  }
});

app.post('/api/admin/questions/knowledge', requireAuth, requireRoles(['super_admin', 'institution_admin', 'counsellor']), async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        qualification: z.string().min(1),
        specialization: z.string().min(1),
        subjectArea: z.string().min(1),
        difficulty: z.enum(['fundamental', 'intermediate', 'advanced', 'practical', 'analytical', 'industry', 'emerging']),
        format: z.enum(['mcq', 'numerical', 'descriptive', 'scenario', 'case_study']),
        prompt: z.string().min(5),
        options: z.array(z.string()).default([]),
        correctAnswer: z.string().default(''),
        markingRubric: z.string().default(''),
        prerequisiteTopic: z.string().default(''),
      })
      .parse(req.body);

    const [row] = await db
      .insert(knowledgeQuestions)
      .values({ ...parsed, createdByUserId: req.dbUser!.id })
      .returning();
    res.json({ question: row });
  } catch (err) {
    handleError(res, err, 'Failed to add question');
  }
});

app.post('/api/admin/resources', requireAuth, requireRoles(['super_admin', 'institution_admin', 'counsellor']), async (req: AuthRequest, res: Response) => {
  try {
    const parsed = z
      .object({
        title: z.string().min(2),
        category: z.string().min(2),
        specialization: z.string().default('General'),
        provider: z.string().default(''),
        url: z.string().default(''),
        languageCode: z.string().default('en'),
        difficulty: z.string().default('intermediate'),
        durationHours: z.number().int().min(1).default(10),
        description: z.string().default(''),
      })
      .parse(req.body);

    if (parsed.url && !/^https?:\/\//i.test(parsed.url)) {
      res.status(400).json({ error: 'Resource URL must start with http:// or https://' });
      return;
    }

    const [row] = await db.insert(learningResources).values(parsed).returning();
    res.json({ resource: row });
  } catch (err) {
    handleError(res, err, 'Failed to create learning resource');
  }
});

app.put('/api/admin/users/:id/role', requireAuth, requireRoles(['super_admin']), async (req: AuthRequest, res: Response) => {
  try {
    const targetId = Number(req.params.id);
    const parsed = z
      .object({
        role: z.enum(['super_admin', 'institution_admin', 'placement_officer', 'counsellor', 'individual_candidate', 'student_candidate', 'candidate']),
        institutionId: z.number().int().nullable().optional(),
      })
      .parse(req.body);

    const [updated] = await db
      .update(users)
      .set({ role: parsed.role, institutionId: parsed.institutionId ?? null, updatedAt: new Date() })
      .where(eq(users.id, targetId))
      .returning();

    if (ADMIN_ROLES.includes(parsed.role)) {
      await db
        .insert(adminUsers)
        .values({ userId: targetId, assignedRole: parsed.role, institutionId: parsed.institutionId ?? null })
        .onConflictDoUpdate({
          target: adminUsers.userId,
          set: { assignedRole: parsed.role, institutionId: parsed.institutionId ?? null },
        });
    } else {
      await db.delete(adminUsers).where(eq(adminUsers.userId, targetId));
    }

    res.json({ user: updated });
  } catch (err) {
    handleError(res, err, 'Failed to update user role');
  }
});

app.put('/api/admin/recommendations/:id/review', requireAuth, requireRoles(ADMIN_ROLES), async (req: AuthRequest, res: Response) => {
  try {
    const id = Number(req.params.id);
    const parsed = z
      .object({
        counsellorReviewStatus: z.enum(['pending_review', 'approved', 'needs_discussion']),
        counsellorNotes: z.string().max(1000).optional(),
      })
      .parse(req.body);

    const [row] = await db
      .update(careerRecommendations)
      .set(parsed)
      .where(eq(careerRecommendations.id, id))
      .returning();
    res.json({ recommendation: row });
  } catch (err) {
    handleError(res, err, 'Failed to update review');
  }
});

// ==================== VITE / STATIC SERVING ====================

async function startServer() {
  if (process.env['NODE_ENV'] !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CareerIQ server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
