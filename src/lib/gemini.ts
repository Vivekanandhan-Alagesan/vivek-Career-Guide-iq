import { GoogleGenAI } from '@google/genai';
import { languageName } from './i18n.ts';

const ALLOWED_MODELS = new Set([
  'gemini-helium',
  'gemini-4-hydrogen',
  'gemini-3.5-flash-lite',
  'gemini-4-neon',
]);

export function getGeminiModel(): string {
  const configured = process.env['GEMINI_MODEL']?.trim();
  if (configured && ALLOWED_MODELS.has(configured)) {
    return configured;
  }
  return 'gemini-helium';
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error('AI service key is not configured. Please check Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function runStructuredJson<T>(
  systemInstruction: string,
  input: string | Array<{ type: 'text'; text: string } | { type: 'document'; mime_type: string; data: string }>,
  schema: Record<string, unknown>,
  thinkingLevel: 'minimal' | 'low' | 'medium' | 'high' = 'low',
): Promise<T> {
  const ai = getGeminiClient();
  const interaction = await ai.interactions.create({
    model: getGeminiModel(),
    system_instruction: systemInstruction,
    input: input as Parameters<typeof ai.interactions.create>[0]['input'],
    generation_config: { thinking_level: thinkingLevel },
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema,
    },
    store: false,
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('AI returned an empty response. Please try again.');
  }
  return JSON.parse(text) as T;
}

// 1. Extract profile details from resume (PDF base64 or extracted DOCX/text)
export async function extractResumeProfile(payload: {
  mimeType: string;
  base64Data?: string;
  rawText?: string;
  fileName: string;
}): Promise<{
  fullName: string;
  location: string;
  phone: string;
  bio: string;
  education: Array<{
    qualification: string;
    institution: string;
    university: string;
    specialization: string;
    graduationYear: number;
    scoreType: string;
    scoreValue: string;
  }>;
  experience: Array<{
    company: string;
    roleTitle: string;
    domain: string;
    startDate: string;
    endDate: string;
    description: string;
    skillsUsed: string[];
  }>;
  skills: Array<{ name: string; category: string }>;
  certifications: string[];
  languagesKnown: string[];
  projects: Array<{ title: string; description: string; technologies: string[] }>;
}> {
  const schema = {
    type: 'object',
    properties: {
      fullName: { type: 'string' },
      location: { type: 'string' },
      phone: { type: 'string' },
      bio: { type: 'string' },
      education: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            qualification: { type: 'string' },
            institution: { type: 'string' },
            university: { type: 'string' },
            specialization: { type: 'string' },
            graduationYear: { type: 'integer' },
            scoreType: { type: 'string' },
            scoreValue: { type: 'string' },
          },
          required: ['qualification', 'institution', 'specialization'],
        },
      },
      experience: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            company: { type: 'string' },
            roleTitle: { type: 'string' },
            domain: { type: 'string' },
            startDate: { type: 'string' },
            endDate: { type: 'string' },
            description: { type: 'string' },
            skillsUsed: { type: 'array', items: { type: 'string' } },
          },
          required: ['company', 'roleTitle'],
        },
      },
      skills: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            category: { type: 'string' },
          },
          required: ['name', 'category'],
        },
      },
      certifications: { type: 'array', items: { type: 'string' } },
      languagesKnown: { type: 'array', items: { type: 'string' } },
      projects: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            description: { type: 'string' },
            technologies: { type: 'array', items: { type: 'string' } },
          },
          required: ['title', 'description'],
        },
      },
    },
    required: ['fullName', 'education', 'experience', 'skills', 'certifications', 'languagesKnown', 'projects'],
  };

  const systemInstruction =
    'You are an accurate document parser for CareerIQ. Extract ONLY factual information explicitly stated in the resume/document. Never fabricate degrees, grades, companies, or skills. Leave missing fields empty.';

  if (payload.base64Data && payload.mimeType === 'application/pdf') {
    return runStructuredJson(
      systemInstruction,
      [
        { type: 'document', mime_type: 'application/pdf', data: payload.base64Data },
        { type: 'text', text: `Extract structured candidate profile data from this uploaded document (${payload.fileName}).` },
      ],
      schema,
      'low',
    );
  }

  return runStructuredJson(
    systemInstruction,
    `Extract structured candidate profile data from the following text (${payload.fileName}):\n\n${(payload.rawText ?? '').slice(0, 24000)}`,
    schema,
    'low',
  );
}

// 2. Adaptive subject knowledge question generation
export async function generateAdaptiveKnowledgeQuestion(params: {
  qualification: string;
  specialization: string;
  difficulty: string;
  format: string;
  targetTopic?: string;
  prerequisiteFocus?: string;
  avoidPrompts?: string[];
  languageCode?: string;
}): Promise<{
  subjectArea: string;
  topic: string;
  difficulty: string;
  format: string;
  prompt: string;
  options: string[];
  correctAnswer: string;
  markingRubric: string;
  explanation: string;
  prerequisiteTopic: string;
  maxScore: number;
}> {
  const langLabel = languageName(params.languageCode ?? 'en');
  const schema = {
    type: 'object',
    properties: {
      subjectArea: { type: 'string' },
      topic: { type: 'string' },
      difficulty: { type: 'string' },
      format: { type: 'string' },
      prompt: { type: 'string' },
      options: { type: 'array', items: { type: 'string' } },
      correctAnswer: { type: 'string' },
      markingRubric: { type: 'string' },
      explanation: { type: 'string' },
      prerequisiteTopic: { type: 'string' },
      maxScore: { type: 'number' },
    },
    required: ['subjectArea', 'topic', 'difficulty', 'format', 'prompt', 'correctAnswer', 'markingRubric', 'explanation', 'prerequisiteTopic', 'maxScore'],
  };

  const avoidance = (params.avoidPrompts ?? []).slice(0, 12).map((p, i) => `${i + 1}. ${p}`).join('\n');

  return runStructuredJson(
    `You are an academic examiner creating a rigorous, fair subject-knowledge assessment question in ${langLabel}. Keep technical accuracy identical across languages. Return options as an array of 4 concise choices ONLY for "mcq" format; return empty array for "descriptive", "numerical", "scenario", or "case_study". Include a transparent marking rubric with explicit point allocations summing to maxScore (10).`,
    `Qualification: ${params.qualification}
Specialization: ${params.specialization}
Difficulty Level: ${params.difficulty} (one of: fundamental, intermediate, advanced, practical, analytical, industry, emerging)
Format: ${params.format}
${params.targetTopic ? `Target Subject/Topic: ${params.targetTopic}` : ''}
${params.prerequisiteFocus ? `Prerequisite gap to diagnose: ${params.prerequisiteFocus}` : ''}
${avoidance ? `Do NOT repeat or closely paraphrase these previous prompts:\n${avoidance}` : ''}

Generate exactly one original assessment question.`,
    schema,
    'medium',
  );
}

// 3. Evaluate descriptive / scenario answer against transparent marking rubric
export async function evaluateDescriptiveAnswer(params: {
  questionPrompt: string;
  specialization: string;
  markingRubric: string;
  expectedAnswer: string;
  submittedAnswer: string;
  maxScore: number;
  languageCode?: string;
}): Promise<{
  score: number;
  isCorrect: boolean;
  rubricBreakdown: Array<{ criterion: string; earned: number; max: number; note: string }>;
  feedback: string;
  detectedGaps: string[];
}> {
  const langLabel = languageName(params.languageCode ?? 'en');
  const schema = {
    type: 'object',
    properties: {
      score: { type: 'number' },
      isCorrect: { type: 'boolean' },
      rubricBreakdown: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            criterion: { type: 'string' },
            earned: { type: 'number' },
            max: { type: 'number' },
            note: { type: 'string' },
          },
          required: ['criterion', 'earned', 'max', 'note'],
        },
      },
      feedback: { type: 'string' },
      detectedGaps: { type: 'array', items: { type: 'string' } },
    },
    required: ['score', 'isCorrect', 'rubricBreakdown', 'feedback', 'detectedGaps'],
  };

  return runStructuredJson(
    `You are an objective academic grader. Grade strictly against the provided marking rubric and expected technical answer. Do NOT reward fluff or self-reported confidence. Sum rubricBreakdown earned points to match score (bounded between 0 and ${params.maxScore}). Write feedback in ${langLabel}.`,
    `Specialization: ${params.specialization}
Question: ${params.questionPrompt}
Expected Answer / Key Concepts: ${params.expectedAnswer}
Marking Rubric (max ${params.maxScore} marks): ${params.markingRubric}
Candidate Submitted Answer: ${params.submittedAnswer}

Evaluate fairly with partial credit where earned.`,
    schema,
    'medium',
  );
}

// 4. Generate AI career recommendations (immediate, short-term, long-term, alternative)
export async function generateCareerRecommendationsAi(params: {
  candidateSummary: Record<string, unknown>;
  topCompatibilityRoles: Array<Record<string, unknown>>;
  languageCode?: string;
}): Promise<{
  recommendations: Array<{
    pathTier: 'immediate' | 'short_term' | 'long_term' | 'alternative';
    jobTitle: string;
    suitabilityReason: string;
    strengths: string[];
    knowledgeGaps: string[];
    requiredCertifications: string[];
    recommendedCourses: string[];
    skillsToDevelop: string[];
    suggestedProjects: string[];
    preparationDuration: string;
    careerProgression: string[];
    targetEmployers: string[];
  }>;
  counsellorNarrative: string;
}> {
  const langLabel = languageName(params.languageCode ?? 'en');
  const schema = {
    type: 'object',
    properties: {
      recommendations: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            pathTier: { type: 'string', enum: ['immediate', 'short_term', 'long_term', 'alternative'] },
            jobTitle: { type: 'string' },
            suitabilityReason: { type: 'string' },
            strengths: { type: 'array', items: { type: 'string' } },
            knowledgeGaps: { type: 'array', items: { type: 'string' } },
            requiredCertifications: { type: 'array', items: { type: 'string' } },
            recommendedCourses: { type: 'array', items: { type: 'string' } },
            skillsToDevelop: { type: 'array', items: { type: 'string' } },
            suggestedProjects: { type: 'array', items: { type: 'string' } },
            preparationDuration: { type: 'string' },
            careerProgression: { type: 'array', items: { type: 'string' } },
            targetEmployers: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'pathTier',
            'jobTitle',
            'suitabilityReason',
            'strengths',
            'knowledgeGaps',
            'requiredCertifications',
            'recommendedCourses',
            'skillsToDevelop',
            'suggestedProjects',
            'preparationDuration',
            'careerProgression',
            'targetEmployers',
          ],
        },
      },
      counsellorNarrative: { type: 'string' },
    },
    required: ['recommendations', 'counsellorNarrative'],
  };

  return runStructuredJson(
    `You are an ethical, evidence-based career counsellor for CareerIQ. Respond in ${langLabel}.
CRITICAL RULES:
- Base every recommendation on the deterministic assessment evidence provided.
- Never invent compatibility percentages, salaries, or medical/psychological claims.
- Do not use personality traits as rejection criteria.
- Provide at least 2 immediate, 2 short_term (3–6 months), 2 long_term (1–3 years), and 2 alternative career paths.`,
    `Candidate Profile & Measured Scores:\n${JSON.stringify(params.candidateSummary)}\n\nTop Deterministically Matched Roles:\n${JSON.stringify(params.topCompatibilityRoles)}`,
    schema,
    'medium',
  );
}

// 5. Generate personalized 6–7 phase learning roadmap
export async function generateLearningRoadmapAi(params: {
  targetRoleTitle: string;
  candidateSummary: Record<string, unknown>;
  languageCode?: string;
}): Promise<{
  phases: Array<{
    phaseNumber: number;
    phaseTitle: string;
    objective: string;
    durationWeeks: number;
    weeklyObjectives: string[];
    dailyActivities: string[];
    resources: Array<{ title: string; type: string; provider: string }>;
    assignments: string[];
    assessmentTests: string[];
    projectMilestones: string[];
  }>;
}> {
  const langLabel = languageName(params.languageCode ?? 'en');
  const schema = {
    type: 'object',
    properties: {
      phases: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            phaseNumber: { type: 'integer' },
            phaseTitle: { type: 'string' },
            objective: { type: 'string' },
            durationWeeks: { type: 'integer' },
            weeklyObjectives: { type: 'array', items: { type: 'string' } },
            dailyActivities: { type: 'array', items: { type: 'string' } },
            resources: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  type: { type: 'string' },
                  provider: { type: 'string' },
                },
                required: ['title', 'type', 'provider'],
              },
            },
            assignments: { type: 'array', items: { type: 'string' } },
            assessmentTests: { type: 'array', items: { type: 'string' } },
            projectMilestones: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'phaseNumber',
            'phaseTitle',
            'objective',
            'durationWeeks',
            'weeklyObjectives',
            'dailyActivities',
            'resources',
            'assignments',
            'assessmentTests',
            'projectMilestones',
          ],
        },
      },
    },
    required: ['phases'],
  };

  return runStructuredJson(
    `You are an expert technical curriculum designer for CareerIQ. Respond in ${langLabel}. Create exactly 7 structured phases tailored to the candidate's demonstrated knowledge gaps and target role:
1. Foundation Improvement
2. Domain Knowledge Development
3. Technical Skill Development
4. Practical Projects
5. Industry Certification
6. Interview Preparation
7. Job Application & Employment Readiness`,
    `Target Role: ${params.targetRoleTitle}\nCandidate Evidence:\n${JSON.stringify(params.candidateSummary)}`,
    schema,
    'medium',
  );
}

// 6. Generate 7-stage Class 12 Degree Pathway Roadmap
export async function generateDegreePathwayAi(params: {
  degreeName: string;
  trackType: string;
  studentContext: Record<string, unknown>;
  languageCode?: string;
}): Promise<{
  stages: Array<{ stage: number; title: string; focus: string; actions: string[]; skills: string[] }>;
  certifications: string[];
  entranceExams: string[];
  licensingNote: string;
}> {
  const langLabel = languageName(params.languageCode ?? 'en');
  const schema = {
    type: 'object',
    properties: {
      stages: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            stage: { type: 'integer' },
            title: { type: 'string' },
            focus: { type: 'string' },
            actions: { type: 'array', items: { type: 'string' } },
            skills: { type: 'array', items: { type: 'string' } },
          },
          required: ['stage', 'title', 'focus', 'actions', 'skills'],
        },
      },
      certifications: { type: 'array', items: { type: 'string' } },
      entranceExams: { type: 'array', items: { type: 'string' } },
      licensingNote: { type: 'string' },
    },
    required: ['stages', 'certifications', 'entranceExams', 'licensingNote'],
  };

  return runStructuredJson(
    `You are a school-to-career academic counsellor for CareerIQ. Respond in ${langLabel}. Never guarantee admission or employment, and note any statutory licensing requirements (e.g., NMC, BCI, ICAI, COA) truthfully. Build exactly 7 clear stages from Class 12 admission through Year 1–4 to long-term professional development tailored to track "${params.trackType}".`,
    `Degree Programme: ${params.degreeName}\nTrack Focus: ${params.trackType}\nStudent Profile:\n${JSON.stringify(params.studentContext)}`,
    schema,
    'low',
  );
}

// 7. Translate assessment question / options preserving technical meaning
export async function translateTextBatch(params: {
  targetLanguage: string;
  prompt: string;
  options?: string[];
  explanation?: string;
}): Promise<{
  translatedText: string;
  translatedOptions: string[];
  translatedExplanation: string;
  domainGlossary: Record<string, string>;
}> {
  const langLabel = languageName(params.targetLanguage);
  const schema = {
    type: 'object',
    properties: {
      translatedText: { type: 'string' },
      translatedOptions: { type: 'array', items: { type: 'string' } },
      translatedExplanation: { type: 'string' },
      domainGlossary: {
        type: 'object',
        properties: {},
      },
    },
    required: ['translatedText', 'translatedOptions', 'translatedExplanation'],
  };

  return runStructuredJson(
    `Translate the assessment item accurately into ${langLabel}. Do NOT alter technical meaning, numerical values, units, or difficulty level. Keep standard acronyms/formulas in English where appropriate.`,
    JSON.stringify({
      prompt: params.prompt,
      options: params.options ?? [],
      explanation: params.explanation ?? '',
    }),
    schema,
    'minimal',
  );
}
