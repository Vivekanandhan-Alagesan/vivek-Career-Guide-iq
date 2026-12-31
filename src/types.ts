export interface UserInfo {
  id: number;
  email: string;
  fullName: string;
  role: string;
  institutionId?: number | null;
  institutionName?: string | null;
  department?: string | null;
  preferredLanguage: string;
  consentGiven: boolean;
  parentViewConsent?: boolean;
  isDemo?: boolean;
}

export interface CandidateProfile {
  id?: number;
  userId?: number;
  age?: number | null;
  gender?: string | null;
  country?: string | null;
  location?: string | null;
  phone?: string | null;
  employmentStatus?: string | null;
  careerStage?: string | null;
  languagesKnown?: string[] | null;
  preferredLocations?: string[] | null;
  certifications?: string[] | null;
  labExperience?: string | null;
  internships?: string | null;
  projectsSummary?: Array<{ title: string; description: string; technologies?: string[] }> | null;
  bio?: string | null;
  avatarUrl?: string | null;
}

export interface EducationRecord {
  id: number;
  qualification: string;
  institution: string;
  university?: string | null;
  specialization: string;
  graduationYear?: number | null;
  scoreType?: string | null;
  scoreValue?: string | null;
  subjects?: string[] | null;
  isPrimary: boolean;
}

export interface ExperienceRecord {
  id: number;
  company: string;
  roleTitle: string;
  domain?: string | null;
  startDate?: string | null;
  endDate?: string | null;
  isCurrent: boolean;
  description?: string | null;
  achievements?: string | null;
  skillsUsed?: string[] | null;
}

export interface UploadedDocument {
  id: number;
  docType: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  extractedData?: Record<string, unknown> | null;
  extractionConfirmed: boolean;
  createdAt: string;
}

export interface PersonalitySummary {
  dimensions: Array<{
    dimension: string;
    category: string;
    score: number;
    responsesCount: number;
    consistencySpread: number;
    band: string;
  }>;
  totalAnswered: number;
  totalQuestions: number;
  consistencyStatus: string;
  strengths: string[];
  developmentAreas: string[];
}

export interface KnowledgeSummary {
  overallScore: number | null;
  fundamentals: number | null;
  intermediate: number | null;
  advanced: number | null;
  practical: number | null;
  analytical: number | null;
  domainExpertise: number | null;
  subjectBreakdown: Array<{ subject: string; score: number; attempts: number }>;
  strongSubjects: string[];
  weakSubjects: string[];
  missingFoundations: string[];
  totalAttempts: number;
}

export interface KnowledgeAttempt {
  id: number;
  questionId: number;
  subjectArea: string;
  topic?: string;
  difficulty: string;
  format: string;
  prompt: string;
  submittedAnswer: string;
  score: number;
  maxScore: number;
  isCorrect: boolean;
  aiFeedback?: string | null;
  rubricBreakdown?: Array<{ criterion: string; earned: number; max: number; note: string }> | null;
  evaluatedBy?: string | null;
  createdAt: string;
}

export interface AptitudeSummary {
  overallScore: number | null;
  totalAnswered: number;
  totalQuestions: number;
  domains: Array<{ domain: string; score: number; correct: number; total: number }>;
  difficulties: Array<{ difficulty: string; score: number; correct: number; total: number }>;
}

export interface CandidateSkill {
  id: number;
  skillName: string;
  category: string;
  selfReportedLevel: number;
  assessedLevel: number | null;
  evidenceNotes?: string | null;
  assessmentSource: string;
  verified: boolean;
}

export interface CareerPreferences {
  industryPreferences: string[];
  rolePreferences: string[];
  workEnvironments: string[];
  careerPrioritiesRanked: string[];
  relocate: boolean;
  travel: boolean;
  higherEducation: boolean;
  learnNewTech: boolean;
  workingHours: string;
  salaryExpectationMin?: number | null;
  salaryExpectationMax?: number | null;
  companySize: string;
  sectorPreference: string;
  notes?: string | null;
}

export interface CompatibilityResult {
  id: number;
  jobRoleId: number;
  jobTitle: string;
  industry: string;
  overallScore: number;
  classification: string;
  qualificationScore: number | null;
  knowledgeScore: number | null;
  skillsScore: number | null;
  aptitudeScore: number | null;
  personalityScore: number | null;
  interestScore: number | null;
  experienceScore: number | null;
  measuredCoveragePct: number;
  confidenceLevel: string;
  unknownDimensions: string[];
  matchReasons: string[];
  missingRequirements: string[];
  improvementTips: string[];
  salaryRangeMin?: number | null;
  salaryRangeMax?: number | null;
  salaryCurrency?: string | null;
  salarySourceNote?: string | null;
  growthOutlook?: string | null;
  workEnvironments?: string[] | null;
  locations?: string[] | null;
  careerProgression?: string[] | null;
  requiredSkills?: string[] | null;
  certifications?: string[] | null;
  scoringVersion?: string;
  computedAt: string;
}

export interface CareerRecommendation {
  id: number;
  pathTier: 'immediate' | 'short_term' | 'long_term' | 'alternative';
  jobTitle: string;
  compatibilityScore?: number | null;
  suitabilityReason: string;
  strengths: string[];
  knowledgeGaps: string[];
  requiredCertifications: string[];
  recommendedCourses: string[];
  skillsToDevelop: string[];
  suggestedProjects: string[];
  preparationDuration?: string | null;
  careerProgression: string[];
  targetEmployers: string[];
  isAiGenerated: boolean;
  counsellorReviewStatus?: string | null;
  counsellorNotes?: string | null;
}

export interface LearningRoadmapPhase {
  id: number;
  targetRoleTitle: string;
  phaseNumber: number;
  phaseTitle: string;
  objective: string;
  weeklyObjectives: string[];
  dailyActivities: string[];
  resources: Array<{ title: string; type: string; provider?: string; url?: string }>;
  assignments: string[];
  assessmentTests: string[];
  projectMilestones: string[];
  durationWeeks: number;
}

export interface LearningProgressItem {
  id: number;
  roadmapId: number;
  itemKey: string;
  itemTitle: string;
  itemType: string;
  completed: boolean;
}

export interface Class12Profile {
  educationBoard?: string | null;
  country?: string | null;
  state?: string | null;
  completionStatus?: string | null;
  stream?: string | null;
  overallPercentage?: number | null;
  subjectMarks?: Record<string, number> | null;
  entranceExams?: Array<{ name: string; status: string; scoreOrPercentile?: string }> | null;
  favouriteSubjects?: string[] | null;
  curiosityAreas?: string[] | null;
  preferredCollegeLocations?: string[] | null;
  preferredStudyLanguage?: string | null;
  budgetPreference?: string | null;
  preferredLearningStyle?: string | null;
  longTermAmbition?: string | null;
}

export interface DegreeProgram {
  id: number;
  degreeName: string;
  shortCode?: string | null;
  category: string;
  durationYears: number;
  requiredStreams: string[];
  requiredSubjects: string[];
  minPercentageGeneral?: number | null;
  entranceExams: string[];
  regulatoryNote?: string | null;
  curriculumHighlights: string[];
  specializations: string[];
  careerOptions: string[];
  higherEducationOptions: string[];
  feeGuidanceNote?: string | null;
  scholarshipNote?: string | null;
  verifiedDate?: string | null;
}

export interface DegreeMatchResult {
  id: number;
  degreeId: number;
  degree: DegreeProgram;
  suitabilityScore: number;
  eligibilityStatus: 'eligible' | 'potentially_eligible' | 'not_eligible' | 'insufficient_info';
  eligibilityNote?: string | null;
  eligibilityScore: number | null;
  knowledgeScore: number | null;
  aptitudeScore: number | null;
  interestScore: number | null;
  personalityScore: number | null;
  environmentScore: number | null;
  goalScore: number | null;
  measuredCoveragePct: number;
  supportingReasons: string[];
  potentialDifficulties: string[];
}

export interface DegreePathway {
  id: number;
  degreeId?: number | null;
  degreeName: string;
  trackType: string;
  stages: Array<{ stage: number; title: string; focus: string; actions: string[]; skills: string[] }>;
  certifications: string[];
  entranceExams: string[];
  licensingNote?: string | null;
}

export interface InstitutionItem {
  id: number;
  name: string;
  institutionType: string;
  state?: string | null;
  country?: string | null;
  accreditation?: string | null;
  affiliation?: string | null;
  website?: string | null;
  departments?: string[] | null;
  courses?: string[] | null;
  lastVerifiedDate?: string | null;
  isPartnerVerified?: boolean;
}

export interface LearningResourceItem {
  id: number;
  title: string;
  category: string;
  specialization?: string | null;
  provider?: string | null;
  url?: string | null;
  languageCode?: string | null;
  difficulty?: string | null;
  durationHours?: number | null;
  description?: string | null;
}

export interface WeightsConfig {
  education: number;
  knowledge: number;
  skills: number;
  aptitude: number;
  personality: number;
  interest: number;
  experience: number;
}

export interface DashboardPayload {
  user: UserInfo;
  profile: CandidateProfile | null;
  educations: EducationRecord[];
  experiences: ExperienceRecord[];
  documents: UploadedDocument[];
  personalitySummary: PersonalitySummary;
  aptitudeSummary: AptitudeSummary;
  knowledgeSummary: KnowledgeSummary;
  knowledgeAttempts: KnowledgeAttempt[];
  skills: CandidateSkill[];
  preferences: CareerPreferences | null;
  compatibility: CompatibilityResult[];
  recommendations: CareerRecommendation[];
  roadmaps: LearningRoadmapPhase[];
  progress: LearningProgressItem[];
  class12Profile: Class12Profile | null;
  degrees: DegreeProgram[];
  degreeMatches: DegreeMatchResult[];
  degreeRoadmaps: DegreePathway[];
  reports: Array<{ id: number; reportTitle: string; reportType: string; languageCode: string; generatedAt: string }>;
  history: Array<{ id: number; eventType: string; moduleName: string; scoreSnapshot: number | null; createdAt: string }>;
  weights: WeightsConfig;
  completedModules: Record<string, boolean>;
  completionPercentage: number;
}
