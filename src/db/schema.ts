import {
  boolean,
  integer,
  jsonb,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

// ==================== IDENTITY & MULTI-TENANT ====================

export const institutions = pgTable('institutions', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  institutionType: text('institution_type').notNull().default('college'), // college | university | school | counselling_centre
  address: text('address').default(''),
  country: text('country').default('India'),
  state: text('state').default(''),
  contactEmail: text('contact_email').default(''),
  contactPhone: text('contact_phone').default(''),
  website: text('website').default(''),
  departments: jsonb('departments').$type<string[]>().default([]),
  courses: jsonb('courses').$type<string[]>().default([]),
  academicBatches: jsonb('academic_batches').$type<string[]>().default([]),
  accreditation: text('accreditation').default(''),
  affiliation: text('affiliation').default(''),
  isPartnerVerified: boolean('is_partner_verified').notNull().default(false),
  lastVerifiedDate: text('last_verified_date').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  fullName: text('full_name').notNull().default(''),
  role: text('role').notNull().default('candidate'), // super_admin | institution_admin | placement_officer | counsellor | individual_candidate | student_candidate | candidate
  institutionId: integer('institution_id').references(() => institutions.id, { onDelete: 'set null' }),
  institutionName: text('institution_name').default(''),
  department: text('department').default(''),
  preferredLanguage: text('preferred_language').notNull().default('en'), // en | ta | hi | te | ml | kn
  consentGiven: boolean('consent_given').notNull().default(false),
  consentAt: timestamp('consent_at'),
  parentViewConsent: boolean('parent_view_consent').notNull().default(false),
  isDemo: boolean('is_demo').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const institutionMembers = pgTable(
  'institution_members',
  {
    id: serial('id').primaryKey(),
    institutionId: integer('institution_id')
      .references(() => institutions.id, { onDelete: 'cascade' })
      .notNull(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    memberRole: text('member_role').notNull().default('student'), // admin | placement_officer | counsellor | student
    department: text('department').default(''),
    course: text('course').default(''),
    batch: text('batch').default(''),
    invitedByUserId: integer('invited_by_user_id').references(() => users.id, { onDelete: 'set null' }),
    joinedAt: timestamp('joined_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('inst_member_unique_idx').on(t.institutionId, t.userId)],
);

export const candidateProfiles = pgTable('candidate_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  age: integer('age'),
  gender: text('gender').default(''),
  country: text('country').default('India'),
  location: text('location').default(''),
  phone: text('phone').default(''),
  employmentStatus: text('employment_status').default('student'),
  careerStage: text('career_stage').default('college_student'), // class_12_student | college_student | graduate | fresher | postgraduate | experienced
  languagesKnown: jsonb('languages_known').$type<string[]>().default([]),
  preferredLocations: jsonb('preferred_locations').$type<string[]>().default([]),
  certifications: jsonb('certifications').$type<string[]>().default([]),
  labExperience: text('lab_experience').default(''),
  internships: text('internships').default(''),
  projectsSummary: jsonb('projects_summary')
    .$type<Array<{ title: string; description: string; technologies?: string[] }>>()
    .default([]),
  bio: text('bio').default(''),
  avatarUrl: text('avatar_url').default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ==================== EDUCATION & WORK ====================

export const educationDetails = pgTable('education_details', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  qualification: text('qualification').notNull(),
  institution: text('institution').notNull(),
  university: text('university').default(''),
  specialization: text('specialization').notNull(),
  graduationYear: integer('graduation_year'),
  scoreType: text('score_type').default('CGPA'),
  scoreValue: text('score_value').default(''),
  subjects: jsonb('subjects').$type<string[]>().default([]),
  isPrimary: boolean('is_primary').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const workExperience = pgTable('work_experience', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  company: text('company').notNull(),
  roleTitle: text('role_title').notNull(),
  domain: text('domain').default(''),
  startDate: text('start_date').default(''),
  endDate: text('end_date').default(''),
  isCurrent: boolean('is_current').notNull().default(false),
  description: text('description').default(''),
  achievements: text('achievements').default(''),
  skillsUsed: jsonb('skills_used').$type<string[]>().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const uploadedDocuments = pgTable('uploaded_documents', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  docType: text('doc_type').notNull(), // resume | certificate | marksheet | project | certification
  fileName: text('file_name').notNull(),
  mimeType: text('mime_type').notNull(),
  fileSize: integer('file_size').notNull(),
  extractedData: jsonb('extracted_data').$type<Record<string, unknown>>(),
  extractionConfirmed: boolean('extraction_confirmed').notNull().default(false),
  notes: text('notes').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ==================== MULTILINGUAL ====================

export const translationResources = pgTable(
  'translation_resources',
  {
    id: serial('id').primaryKey(),
    resourceKey: text('resource_key').notNull(),
    languageCode: text('language_code').notNull(), // en | ta | hi | te | ml | kn
    translatedText: text('translated_text').notNull(),
    translatedOptions: jsonb('translated_options').$type<string[]>().default([]),
    domainGlossary: jsonb('domain_glossary').$type<Record<string, string>>().default({}),
    verificationStatus: text('verification_status').notNull().default('machine_draft'), // verified | reviewed | machine_draft
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('trans_key_lang_idx').on(t.resourceKey, t.languageCode)],
);

// ==================== PERSONALITY & BEHAVIOURAL ====================

export const personalityQuestions = pgTable('personality_questions', {
  id: serial('id').primaryKey(),
  questionCode: text('question_code').notNull().unique(),
  category: text('category').notNull(), // personality | behavioural | workplace | school_interest
  dimension: text('dimension').notNull(),
  questionType: text('question_type').notNull(), // likert | sjt | behavioural | scenario | reflection
  prompt: text('prompt').notNull(),
  scenarioContext: text('scenario_context').default(''),
  options: jsonb('options')
    .$type<Array<{ label: string; value: string; score: number }>>()
    .default([]),
  weight: real('weight').notNull().default(1.0),
  reverseScored: boolean('reverse_scored').notNull().default(false),
  sortOrder: integer('sort_order').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const personalityResponses = pgTable(
  'personality_responses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: integer('question_id')
      .references(() => personalityQuestions.id, { onDelete: 'cascade' })
      .notNull(),
    languageUsed: text('language_used').notNull().default('en'),
    responseValue: text('response_value').default(''),
    responseText: text('response_text').default(''),
    scoreNumeric: real('score_numeric').notNull().default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('personality_resp_user_q_idx').on(t.userId, t.questionId)],
);

// ==================== SUBJECT KNOWLEDGE & ADAPTIVE EXAM ====================

export const knowledgeQuestionBanks = pgTable('knowledge_question_banks', {
  id: serial('id').primaryKey(),
  qualification: text('qualification').notNull(),
  specialization: text('specialization').notNull(),
  title: text('title').notNull(),
  description: text('description').default(''),
  subjects: jsonb('subjects').$type<string[]>().default([]),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const knowledgeQuestions = pgTable('knowledge_questions', {
  id: serial('id').primaryKey(),
  questionCode: text('question_code'),
  bankId: integer('bank_id').references(() => knowledgeQuestionBanks.id, { onDelete: 'set null' }),
  qualification: text('qualification').notNull().default('B.E./B.Tech'),
  specialization: text('specialization').notNull(),
  subjectArea: text('subject_area').notNull(),
  topic: text('topic').default(''),
  difficulty: text('difficulty').notNull(), // fundamental | intermediate | advanced | practical | analytical | industry | emerging
  format: text('format').notNull(), // mcq | numerical | descriptive | scenario | case_study
  prompt: text('prompt').notNull(),
  options: jsonb('options').$type<string[]>().default([]),
  correctAnswer: text('correct_answer').default(''),
  markingRubric: text('marking_rubric').default(''),
  explanation: text('explanation').default(''),
  prerequisiteTopic: text('prerequisite_topic').default(''),
  maxScore: real('max_score').notNull().default(10),
  isAiGenerated: boolean('is_ai_generated').notNull().default(false),
  createdByUserId: integer('created_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const knowledgeResponses = pgTable('knowledge_responses', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  questionId: integer('question_id')
    .references(() => knowledgeQuestions.id, { onDelete: 'cascade' })
    .notNull(),
  languageUsed: text('language_used').notNull().default('en'),
  submittedAnswer: text('submitted_answer').notNull(),
  score: real('score').notNull().default(0),
  maxScore: real('max_score').notNull().default(10),
  rubricBreakdown: jsonb('rubric_breakdown')
    .$type<Array<{ criterion: string; earned: number; max: number; note: string }>>()
    .default([]),
  aiFeedback: text('ai_feedback').default(''),
  isCorrect: boolean('is_correct').notNull().default(false),
  difficultyAtAttempt: text('difficulty_at_attempt').default('fundamental'),
  evaluatedBy: text('evaluated_by').default('auto'), // auto | ai_rubric
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ==================== APTITUDE & REASONING ====================

export const aptitudeQuestions = pgTable('aptitude_questions', {
  id: serial('id').primaryKey(),
  questionCode: text('question_code').notNull().unique(),
  domain: text('domain').notNull(), // quantitative | logical | verbal | spatial | abstract | attention | decision_making | scientific
  difficulty: text('difficulty').notNull().default('intermediate'),
  prompt: text('prompt').notNull(),
  options: jsonb('options').$type<string[]>().notNull(),
  correctAnswer: text('correct_answer').notNull(),
  explanation: text('explanation').default(''),
  sortOrder: integer('sort_order').notNull().default(0),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const aptitudeResponses = pgTable(
  'aptitude_responses',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    questionId: integer('question_id')
      .references(() => aptitudeQuestions.id, { onDelete: 'cascade' })
      .notNull(),
    languageUsed: text('language_used').notNull().default('en'),
    selectedAnswer: text('selected_answer').notNull(),
    isCorrect: boolean('is_correct').notNull().default(false),
    score: real('score').notNull().default(0),
    timeSpentSec: integer('time_spent_sec').default(0),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('aptitude_resp_user_q_idx').on(t.userId, t.questionId)],
);

// ==================== SKILLS ====================

export const skills = pgTable('skills', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  category: text('category').notNull(), // technical | soft | domain_tool
  specialization: text('specialization').default('General'),
  description: text('description').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const candidateSkills = pgTable('candidate_skills', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  skillId: integer('skill_id').references(() => skills.id, { onDelete: 'set null' }),
  skillName: text('skill_name').notNull(),
  category: text('category').notNull().default('technical'),
  selfReportedLevel: real('self_reported_level').notNull().default(50),
  assessedLevel: real('assessed_level'),
  evidenceNotes: text('evidence_notes').default(''),
  assessmentSource: text('assessment_source').notNull().default('self_declared'), // self_declared | knowledge_verified | project_demonstrated | professionally_verified
  verified: boolean('verified').notNull().default(false),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ==================== CAREER PREFERENCES & JOB MATCHING ====================

export const careerPreferences = pgTable('career_preferences', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  industryPreferences: jsonb('industry_preferences').$type<string[]>().default([]),
  rolePreferences: jsonb('role_preferences').$type<string[]>().default([]),
  workEnvironments: jsonb('work_environments').$type<string[]>().default([]),
  careerPrioritiesRanked: jsonb('career_priorities_ranked').$type<string[]>().default([]),
  relocate: boolean('relocate').default(true),
  travel: boolean('travel').default(true),
  higherEducation: boolean('higher_education').default(false),
  learnNewTech: boolean('learn_new_tech').default(true),
  workingHours: text('working_hours').default('standard'),
  salaryExpectationMin: integer('salary_expectation_min'),
  salaryExpectationMax: integer('salary_expectation_max'),
  companySize: text('company_size').default('any'),
  sectorPreference: text('sector_preference').default('both'),
  notes: text('notes').default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const jobRoles = pgTable('job_roles', {
  id: serial('id').primaryKey(),
  title: text('title').notNull().unique(),
  industry: text('industry').notNull(),
  description: text('description').default(''),
  requiredQualification: text('required_qualification').notNull(),
  allowedQualifications: jsonb('allowed_qualifications').$type<string[]>().default([]),
  requiredSpecialization: text('required_specialization').notNull(),
  allowedSpecializations: jsonb('allowed_specializations').$type<string[]>().default([]),
  coreKnowledgeTopics: jsonb('core_knowledge_topics').$type<string[]>().default([]),
  requiredSkills: jsonb('required_skills').$type<string[]>().default([]),
  softSkills: jsonb('soft_skills').$type<string[]>().default([]),
  experienceMinYears: real('experience_min_years').notNull().default(0),
  experienceMaxYears: real('experience_max_years').notNull().default(5),
  personalityWorkDemands: jsonb('personality_work_demands').$type<Record<string, number>>().default({}),
  aptitudeBenchmarks: jsonb('aptitude_benchmarks').$type<Record<string, number>>().default({}),
  salaryRangeMin: integer('salary_range_min'),
  salaryRangeMax: integer('salary_range_max'),
  salaryCurrency: text('salary_currency').default('INR'),
  salarySourceNote: text('salary_source_note').default('Indicative benchmark — verify against current local job listings'),
  careerProgression: jsonb('career_progression').$type<string[]>().default([]),
  growthOutlook: text('growth_outlook').default('Moderate growth'),
  locations: jsonb('locations').$type<string[]>().default([]),
  workEnvironments: jsonb('work_environments').$type<string[]>().default([]),
  certifications: jsonb('certifications').$type<string[]>().default([]),
  sector: text('sector').default('private'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const jobRequirements = pgTable('job_requirements', {
  id: serial('id').primaryKey(),
  jobRoleId: integer('job_role_id')
    .references(() => jobRoles.id, { onDelete: 'cascade' })
    .notNull(),
  requirementType: text('requirement_type').notNull(),
  name: text('name').notNull(),
  targetScore: real('target_score').default(70),
  mandatory: boolean('mandatory').notNull().default(false),
  notes: text('notes').default(''),
});

export const jobCompatibilityResults = pgTable('job_compatibility_results', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  jobRoleId: integer('job_role_id')
    .references(() => jobRoles.id, { onDelete: 'cascade' })
    .notNull(),
  overallScore: real('overall_score').notNull(),
  classification: text('classification').notNull(),
  qualificationScore: real('qualification_score'),
  knowledgeScore: real('knowledge_score'),
  skillsScore: real('skills_score'),
  aptitudeScore: real('aptitude_score'),
  personalityScore: real('personality_score'),
  interestScore: real('interest_score'),
  experienceScore: real('experience_score'),
  measuredCoveragePct: real('measured_coverage_pct').notNull().default(0),
  confidenceLevel: text('confidence_level').notNull().default('preliminary'),
  unknownDimensions: jsonb('unknown_dimensions').$type<string[]>().default([]),
  matchReasons: jsonb('match_reasons').$type<string[]>().default([]),
  missingRequirements: jsonb('missing_requirements').$type<string[]>().default([]),
  improvementTips: jsonb('improvement_tips').$type<string[]>().default([]),
  weightsSnapshot: jsonb('weights_snapshot').$type<Record<string, number>>().default({}),
  scoringVersion: text('scoring_version').notNull().default('v1.0-transparent'),
  computedAt: timestamp('computed_at').defaultNow().notNull(),
});

export const careerRecommendations = pgTable('career_recommendations', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  jobRoleId: integer('job_role_id').references(() => jobRoles.id, { onDelete: 'set null' }),
  pathTier: text('path_tier').notNull(), // immediate | short_term | long_term | alternative
  jobTitle: text('job_title').notNull(),
  compatibilityScore: real('compatibility_score'),
  suitabilityReason: text('suitability_reason').notNull(),
  strengths: jsonb('strengths').$type<string[]>().default([]),
  knowledgeGaps: jsonb('knowledge_gaps').$type<string[]>().default([]),
  requiredCertifications: jsonb('required_certifications').$type<string[]>().default([]),
  recommendedCourses: jsonb('recommended_courses').$type<string[]>().default([]),
  skillsToDevelop: jsonb('skills_to_develop').$type<string[]>().default([]),
  suggestedProjects: jsonb('suggested_projects').$type<string[]>().default([]),
  preparationDuration: text('preparation_duration').default(''),
  careerProgression: jsonb('career_progression').$type<string[]>().default([]),
  targetEmployers: jsonb('target_employers').$type<string[]>().default([]),
  isAiGenerated: boolean('is_ai_generated').notNull().default(true),
  counsellorReviewStatus: text('counsellor_review_status').default('pending_review'),
  counsellorNotes: text('counsellor_notes').default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ==================== LEARNING ROADMAPS ====================

export const learningRoadmaps = pgTable('learning_roadmaps', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  targetRoleTitle: text('target_role_title').notNull(),
  phaseNumber: integer('phase_number').notNull(),
  phaseTitle: text('phase_title').notNull(),
  objective: text('objective').notNull(),
  weeklyObjectives: jsonb('weekly_objectives').$type<string[]>().default([]),
  dailyActivities: jsonb('daily_activities').$type<string[]>().default([]),
  resources: jsonb('resources')
    .$type<Array<{ title: string; type: string; provider?: string; url?: string; language?: string }>>()
    .default([]),
  assignments: jsonb('assignments').$type<string[]>().default([]),
  assessmentTests: jsonb('assessment_tests').$type<string[]>().default([]),
  projectMilestones: jsonb('project_milestones').$type<string[]>().default([]),
  durationWeeks: integer('duration_weeks').notNull().default(4),
  isAiGenerated: boolean('is_ai_generated').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const learningProgress = pgTable(
  'learning_progress',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    roadmapId: integer('roadmap_id')
      .references(() => learningRoadmaps.id, { onDelete: 'cascade' })
      .notNull(),
    itemKey: text('item_key').notNull(),
    itemTitle: text('item_title').notNull(),
    itemType: text('item_type').notNull().default('activity'),
    completed: boolean('completed').notNull().default(false),
    completedAt: timestamp('completed_at'),
    notes: text('notes').default(''),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('learning_prog_user_rm_key_idx').on(t.userId, t.roadmapId, t.itemKey)],
);

export const learningResources = pgTable('learning_resources', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  specialization: text('specialization').default('General'),
  provider: text('provider').default(''),
  url: text('url').default(''),
  languageCode: text('language_code').default('en'),
  difficulty: text('difficulty').default('intermediate'),
  durationHours: integer('duration_hours').default(20),
  description: text('description').default(''),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ==================== MODULE 21: CLASS 12 TO CAREER PATHWAY ====================

export const class12Profiles = pgTable('class12_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  educationBoard: text('education_board').default('CBSE'),
  country: text('country').default('India'),
  state: text('state').default('Tamil Nadu'),
  completionStatus: text('completion_status').default('appearing'), // completed | appearing | gap_year
  stream: text('stream').default('PCM'), // PCM | PCB | PCMB | Commerce_Math | Commerce_NoMath | Arts_Humanities | Vocational | Other
  overallPercentage: real('overall_percentage'),
  subjectMarks: jsonb('subject_marks').$type<Record<string, number>>().default({}),
  entranceExams: jsonb('entrance_exams')
    .$type<Array<{ name: string; status: string; scoreOrPercentile?: string }>>()
    .default([]),
  favouriteSubjects: jsonb('favourite_subjects').$type<string[]>().default([]),
  curiosityAreas: jsonb('curiosity_areas').$type<string[]>().default([]),
  preferredCollegeLocations: jsonb('preferred_college_locations').$type<string[]>().default([]),
  preferredStudyLanguage: text('preferred_study_language').default('English'),
  budgetPreference: text('budget_preference').default('flexible'), // government_low | moderate | flexible | scholarship_needed
  preferredLearningStyle: text('preferred_learning_style').default('hands_on_practical'),
  longTermAmbition: text('long_term_ambition').default(''),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const degreePrograms = pgTable('degree_programs', {
  id: serial('id').primaryKey(),
  degreeName: text('degree_name').notNull().unique(),
  shortCode: text('short_code').default(''),
  category: text('category').notNull(), // Engineering | Science | Medical_Healthcare | Commerce_Management | Arts_Humanities | Law | Design_Creative | Vocational
  durationYears: real('duration_years').notNull().default(4),
  requiredStreams: jsonb('required_streams').$type<string[]>().default([]),
  requiredSubjects: jsonb('required_subjects').$type<string[]>().default([]),
  recommendedSubjects: jsonb('recommended_subjects').$type<string[]>().default([]),
  minPercentageGeneral: real('min_percentage_general').default(50),
  entranceExams: jsonb('entrance_exams').$type<string[]>().default([]),
  admissionProcessNote: text('admission_process_note').default(''),
  regulatoryNote: text('regulatory_note').default(''),
  curriculumHighlights: jsonb('curriculum_highlights').$type<string[]>().default([]),
  specializations: jsonb('specializations').$type<string[]>().default([]),
  careerOptions: jsonb('career_options').$type<string[]>().default([]),
  higherEducationOptions: jsonb('higher_education_options').$type<string[]>().default([]),
  interestTags: jsonb('interest_tags').$type<string[]>().default([]),
  aptitudeProfile: jsonb('aptitude_profile').$type<Record<string, number>>().default({}),
  workEnvironments: jsonb('work_environments').$type<string[]>().default([]),
  feeGuidanceNote: text('fee_guidance_note').default('Varies by government vs. private institution — verify official fee schedules.'),
  scholarshipNote: text('scholarship_note').default('Merit, state, and central scholarship schemes may apply.'),
  officialRefUrl: text('official_ref_url').default(''),
  verifiedDate: text('verified_date').default('2026-12'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const degreeCompatibilityResults = pgTable('degree_compatibility_results', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  degreeId: integer('degree_id')
    .references(() => degreePrograms.id, { onDelete: 'cascade' })
    .notNull(),
  suitabilityScore: real('suitability_score').notNull(),
  eligibilityStatus: text('eligibility_status').notNull(), // eligible | potentially_eligible | not_eligible | insufficient_info
  eligibilityNote: text('eligibility_note').default(''),
  eligibilityScore: real('eligibility_score'),
  knowledgeScore: real('knowledge_score'),
  aptitudeScore: real('aptitude_score'),
  interestScore: real('interest_score'),
  personalityScore: real('personality_score'),
  environmentScore: real('environment_score'),
  goalScore: real('goal_score'),
  measuredCoveragePct: real('measured_coverage_pct').notNull().default(0),
  supportingReasons: jsonb('supporting_reasons').$type<string[]>().default([]),
  potentialDifficulties: jsonb('potential_difficulties').$type<string[]>().default([]),
  computedAt: timestamp('computed_at').defaultNow().notNull(),
});

export const degreePathwayRoadmaps = pgTable('degree_pathway_roadmaps', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  degreeId: integer('degree_id').references(() => degreePrograms.id, { onDelete: 'set null' }),
  degreeName: text('degree_name').notNull(),
  trackType: text('track_type').notNull().default('employment'), // employment | higher_studies | government | research | entrepreneurship | international
  stages: jsonb('stages')
    .$type<Array<{ stage: number; title: string; focus: string; actions: string[]; skills: string[] }>>()
    .default([]),
  certifications: jsonb('certifications').$type<string[]>().default([]),
  entranceExams: jsonb('entrance_exams').$type<string[]>().default([]),
  licensingNote: text('licensing_note').default(''),
  isAiGenerated: boolean('is_ai_generated').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// ==================== REPORTS, ADMIN & AUDIT ====================

export const assessmentReports = pgTable('assessment_reports', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  reportType: text('report_type').notNull().default('career'), // career | class12_pathway
  languageCode: text('language_code').notNull().default('en'),
  reportTitle: text('report_title').notNull(),
  summarySnapshot: jsonb('summary_snapshot').$type<Record<string, unknown>>().default({}),
  counsellorNarrative: text('counsellor_narrative').default(''),
  methodologyNote: text('methodology_note').default(''),
  modelVersion: text('model_version').default('gemini-helium'),
  scoringVersion: text('scoring_version').default('v1.0-transparent'),
  isAiGenerated: boolean('is_ai_generated').notNull().default(true),
  generatedAt: timestamp('generated_at').defaultNow().notNull(),
});

export const adminUsers = pgTable('admin_users', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  assignedRole: text('assigned_role').notNull(), // super_admin | institution_admin | placement_officer | counsellor
  department: text('department').default(''),
  institutionId: integer('institution_id').references(() => institutions.id, { onDelete: 'set null' }),
  institutionName: text('institution_name').default(''),
  assignedCandidateIds: jsonb('assigned_candidate_ids').$type<number[]>().default([]),
  permissions: jsonb('permissions').$type<string[]>().default([]),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const assessmentHistory = pgTable('assessment_history', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  eventType: text('event_type').notNull(),
  moduleName: text('module_name').notNull(),
  scoreSnapshot: real('score_snapshot'),
  details: jsonb('details').$type<Record<string, unknown>>().default({}),
  actorUserId: integer('actor_user_id').references(() => users.id, { onDelete: 'set null' }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const compatibilityWeights = pgTable('compatibility_weights', {
  id: serial('id').primaryKey(),
  configKey: text('config_key').notNull().unique().default('default'), // default | class12_degree
  education: real('education').notNull().default(15),
  knowledge: real('knowledge').notNull().default(20),
  skills: real('skills').notNull().default(20),
  aptitude: real('aptitude').notNull().default(10),
  personality: real('personality').notNull().default(10),
  interest: real('interest').notNull().default(15),
  experience: real('experience').notNull().default(10),
  updatedByUserId: integer('updated_by_user_id').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const platformSettings = pgTable('platform_settings', {
  id: serial('id').primaryKey(),
  settingKey: text('setting_key').notNull().unique(),
  settingValue: jsonb('setting_value').$type<Record<string, unknown>>().default({}),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
