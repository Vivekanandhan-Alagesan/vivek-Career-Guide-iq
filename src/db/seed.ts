import { eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  aptitudeQuestions,
  aptitudeResponses,
  candidateProfiles,
  candidateSkills,
  careerPreferences,
  careerRecommendations,
  class12Profiles,
  compatibilityWeights,
  degreePrograms,
  educationDetails,
  institutions,
  jobRoles,
  knowledgeQuestionBanks,
  knowledgeQuestions,
  knowledgeResponses,
  learningResources,
  learningRoadmaps,
  personalityQuestions,
  personalityResponses,
  skills,
  users,
  workExperience,
} from './schema.ts';
import {
  DEFAULT_JOB_WEIGHTS,
  computeAptitudeSummary,
  computeJobCompatibility,
  computeKnowledgeSummary,
  computePersonalitySummary,
  estimateYearsExperience,
} from '../lib/scoring.ts';
import { jobCompatibilityResults } from './schema.ts';

let seedPromise: Promise<void> | null = null;

export async function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed().catch((err) => {
      seedPromise = null;
      console.error('Seed error:', err);
      throw err;
    });
  }
  return seedPromise;
}

async function runSeed(): Promise<void> {
  // 1. Default compatibility weights
  await db
    .insert(compatibilityWeights)
    .values({
      configKey: 'default',
      education: 15,
      knowledge: 20,
      skills: 20,
      aptitude: 10,
      personality: 10,
      interest: 15,
      experience: 10,
    })
    .onConflictDoNothing();

  // 2. Personality, Behavioural & Workplace Questions (28 curated non-clinical items)
  const likertOptions = [
    { label: 'Strongly Disagree', value: '1', score: 1 },
    { label: 'Disagree', value: '2', score: 2 },
    { label: 'Neutral', value: '3', score: 3 },
    { label: 'Agree', value: '4', score: 4 },
    { label: 'Strongly Agree', value: '5', score: 5 },
  ];

  const pQuestions = [
    // Personality dimensions
    { questionCode: 'PQ01', category: 'personality', dimension: 'Openness', questionType: 'likert', prompt: 'I actively seek unfamiliar problems and enjoy exploring new methodologies.', options: likertOptions, reverseScored: false, sortOrder: 1 },
    { questionCode: 'PQ02', category: 'personality', dimension: 'Openness', questionType: 'likert', prompt: 'I prefer sticking exclusively to proven routines even when tools change rapidly.', options: likertOptions, reverseScored: true, sortOrder: 2 },
    { questionCode: 'PQ03', category: 'personality', dimension: 'Conscientiousness', questionType: 'likert', prompt: 'I break complex assignments into structured milestones and track completion systematically.', options: likertOptions, reverseScored: false, sortOrder: 3 },
    { questionCode: 'PQ04', category: 'personality', dimension: 'Conscientiousness', questionType: 'likert', prompt: 'I often delay documentation or quality checks until the last moment.', options: likertOptions, reverseScored: true, sortOrder: 4 },
    { questionCode: 'PQ05', category: 'personality', dimension: 'Extraversion', questionType: 'likert', prompt: 'I feel energized when presenting ideas to groups and collaborating across teams.', options: likertOptions, reverseScored: false, sortOrder: 5 },
    { questionCode: 'PQ06', category: 'personality', dimension: 'Extraversion', questionType: 'likert', prompt: 'I do my clearest thinking when working quietly on deep individual tasks.', options: likertOptions, reverseScored: true, sortOrder: 6 },
    { questionCode: 'PQ07', category: 'personality', dimension: 'Agreeableness', questionType: 'likert', prompt: 'I listen carefully to dissenting opinions before finalizing a group recommendation.', options: likertOptions, reverseScored: false, sortOrder: 7 },
    { questionCode: 'PQ08', category: 'personality', dimension: 'Emotional Stability', questionType: 'likert', prompt: 'When unexpected setbacks happen near a deadline, I stay calm and reorganize priorities.', options: likertOptions, reverseScored: false, sortOrder: 8 },
    { questionCode: 'PQ09', category: 'personality', dimension: 'Leadership Orientation', questionType: 'likert', prompt: 'In unorganized team projects, I naturally step up to clarify roles and coordinate outcomes.', options: likertOptions, reverseScored: false, sortOrder: 9 },
    { questionCode: 'PQ10', category: 'personality', dimension: 'Independence', questionType: 'likert', prompt: 'I am comfortable taking ownership of ambiguous tasks without step-by-step supervision.', options: likertOptions, reverseScored: false, sortOrder: 10 },
    { questionCode: 'PQ11', category: 'personality', dimension: 'Adaptability', questionType: 'likert', prompt: 'I adjust smoothly when project requirements or priorities shift mid-way.', options: likertOptions, reverseScored: false, sortOrder: 11 },
    { questionCode: 'PQ12', category: 'personality', dimension: 'Curiosity', questionType: 'likert', prompt: 'When something fails or works surprisingly well, I dig into the root cause behind it.', options: likertOptions, reverseScored: false, sortOrder: 12 },
    { questionCode: 'PQ13', category: 'personality', dimension: 'Initiative', questionType: 'likert', prompt: 'I proactively spot workflow improvements and propose practical solutions before being asked.', options: likertOptions, reverseScored: false, sortOrder: 13 },
    { questionCode: 'PQ14', category: 'personality', dimension: 'Self-Confidence', questionType: 'likert', prompt: 'I trust my ability to learn difficult unfamiliar technical skills through steady effort.', options: likertOptions, reverseScored: false, sortOrder: 14 },
    // Behavioural & SJT
    {
      questionCode: 'PQ15',
      category: 'behavioural',
      dimension: 'Decision-Making',
      questionType: 'sjt',
      prompt: 'A stakeholder asks you to deliver a design 2 days early, skipping one validation check. How do you respond?',
      scenarioContext: 'Workplace Judgement Scenario',
      options: [
        { label: 'Deliver early without telling them the check was skipped.', value: 'a', score: 1 },
        { label: 'Refuse flatly without proposing alternatives.', value: 'b', score: 2 },
        { label: 'Flag the specific risk clearly, deliver a tested core scope early, and schedule the remaining check.', value: 'c', score: 5 },
        { label: 'Ask a peer to decide whether to skip testing.', value: 'd', score: 2 },
      ],
      reverseScored: false,
      sortOrder: 15,
    },
    {
      questionCode: 'PQ16',
      category: 'behavioural',
      dimension: 'Conflict Resolution',
      questionType: 'sjt',
      prompt: 'Two teammates strongly disagree on the technical approach for a shared project, stalling progress. What do you do?',
      scenarioContext: 'Team Collaboration Scenario',
      options: [
        { label: 'Let them argue until one gives up.', value: 'a', score: 1 },
        { label: 'Facilitate a brief evidence-based comparison against cost, risk, and deadline criteria.', value: 'b', score: 5 },
        { label: 'Side quickly with the senior teammate to save time.', value: 'c', score: 2 },
        { label: 'Split the work silently without telling them.', value: 'd', score: 2 },
      ],
      reverseScored: false,
      sortOrder: 16,
    },
    {
      questionCode: 'PQ17',
      category: 'behavioural',
      dimension: 'Problem-Solving',
      questionType: 'likert',
      prompt: 'Before jumping to solutions, I verify underlying data and list key constraints.',
      options: likertOptions,
      reverseScored: false,
      sortOrder: 17,
    },
    {
      questionCode: 'PQ18',
      category: 'behavioural',
      dimension: 'Risk Tolerance',
      questionType: 'likert',
      prompt: 'I am willing to champion a calculated new approach even if early prototypes might fail.',
      options: likertOptions,
      reverseScored: false,
      sortOrder: 18,
    },
    {
      questionCode: 'PQ19',
      category: 'behavioural',
      dimension: 'Time Management',
      questionType: 'likert',
      prompt: 'I estimate realistic buffers and communicate delays early rather than missing deadlines silently.',
      options: likertOptions,
      reverseScored: false,
      sortOrder: 19,
    },
    {
      questionCode: 'PQ20',
      category: 'behavioural',
      dimension: 'Communication',
      questionType: 'likert',
      prompt: 'I can simplify technical findings clearly for non-technical teammates or clients.',
      options: likertOptions,
      reverseScored: false,
      sortOrder: 20,
    },
    // Workplace preferences
    { questionCode: 'PQ21', category: 'workplace', dimension: 'Teamwork', questionType: 'likert', prompt: 'I prefer environments where cross-functional collaboration is central to daily work.', options: likertOptions, reverseScored: false, sortOrder: 21 },
    { questionCode: 'PQ22', category: 'workplace', dimension: 'Structure Preference', questionType: 'likert', prompt: 'I perform best when goals, SOPs, and review schedules are clearly defined.', options: likertOptions, reverseScored: false, sortOrder: 22 },
    { questionCode: 'PQ23', category: 'workplace', dimension: 'Innovation Orientation', questionType: 'likert', prompt: 'I prefer R&D and experimental roles over predictable operational workflows.', options: likertOptions, reverseScored: false, sortOrder: 23 },
    { questionCode: 'PQ24', category: 'workplace', dimension: 'Pressure Handling', questionType: 'likert', prompt: 'Fast-paced milestones motivate me to focus rather than overwhelm me.', options: likertOptions, reverseScored: false, sortOrder: 24 },
  ];

  for (const pq of pQuestions) {
    await db
      .insert(personalityQuestions)
      .values(pq)
      .onConflictDoNothing({ target: personalityQuestions.questionCode });
  }

  // 3. Aptitude & Reasoning Questions (16 questions covering all domains)
  const aQuestions = [
    { questionCode: 'AQ01', domain: 'quantitative', difficulty: 'foundational', prompt: 'A component cost increases from ₹400 to ₹500. What is the percentage increase?', options: ['20%', '25%', '30%', '15%'], correctAnswer: '25%', explanation: '(500 - 400) / 400 × 100 = 25%.', sortOrder: 1 },
    { questionCode: 'AQ02', domain: 'quantitative', difficulty: 'intermediate', prompt: 'Pipe A fills a tank in 6 hours and Pipe B fills it in 12 hours. Working together, how long do they take?', options: ['3 hours', '4 hours', '4.5 hours', '5 hours'], correctAnswer: '4 hours', explanation: 'Combined rate = 1/6 + 1/12 = 3/12 = 1/4 tank/hr → 4 hours.', sortOrder: 2 },
    { questionCode: 'AQ03', domain: 'quantitative', difficulty: 'advanced', prompt: 'Two dice are rolled simultaneously. What is the probability that their sum is 9?', options: ['1/9', '1/6', '1/12', '5/36'], correctAnswer: '1/9', explanation: 'Favorable pairs: (3,6), (4,5), (5,4), (6,3) → 4/36 = 1/9.', sortOrder: 3 },
    { questionCode: 'AQ04', domain: 'quantitative', difficulty: 'intermediate', prompt: 'A train travels 180 km at 60 km/h and returns the same distance at 90 km/h. What is the average speed?', options: ['72 km/h', '75 km/h', '78 km/h', '70 km/h'], correctAnswer: '72 km/h', explanation: 'Harmonic mean: 2×60×90 / (60+90) = 10800 / 150 = 72 km/h.', sortOrder: 4 },
    { questionCode: 'AQ05', domain: 'logical', difficulty: 'foundational', prompt: 'Find the next number in the sequence: 3, 6, 11, 18, 27, ?', options: ['36', '38', '40', '42'], correctAnswer: '38', explanation: 'Differences are +3, +5, +7, +9, so next is +11 → 38.', sortOrder: 5 },
    { questionCode: 'AQ06', domain: 'logical', difficulty: 'intermediate', prompt: 'Statements: All engineers are problem-solvers. Some problem-solvers are designers. Conclusion: Therefore, some engineers are definitely designers.', options: ['Definitely True', 'Definitely False', 'Cannot be determined', 'Always True'], correctAnswer: 'Cannot be determined', explanation: 'The designer overlap could lie entirely outside the engineer subset.', sortOrder: 6 },
    { questionCode: 'AQ07', domain: 'logical', difficulty: 'advanced', prompt: 'If SYSTEM is coded as TZTUFN, how is DESIGN coded in the same rule?', options: ['EFTJHO', 'EFUJHO', 'DFTJHO', 'EFSJGN'], correctAnswer: 'EFTJHO', explanation: 'Each letter shifts forward by +1: D→E, E→F, S→T, I→J, G→H, N→O.', sortOrder: 7 },
    { questionCode: 'AQ08', domain: 'logical', difficulty: 'intermediate', prompt: 'Arun walks 4 km North, then turns right and walks 3 km East. What is the shortest distance to his start point?', options: ['5 km', '6 km', '7 km', '4.5 km'], correctAnswer: '5 km', explanation: 'By Pythagoras: √(4² + 3²) = √25 = 5 km.', sortOrder: 8 },
    { questionCode: 'AQ09', domain: 'verbal', difficulty: 'foundational', prompt: 'Choose the word closest in meaning to "PRAGMATIC":', options: ['Practical', 'Theoretical', 'Impulsive', 'Rigid'], correctAnswer: 'Practical', explanation: 'Pragmatic means focused on realistic, practical outcomes.', sortOrder: 9 },
    { questionCode: 'AQ10', domain: 'verbal', difficulty: 'intermediate', prompt: 'Which sentence is grammatically most precise?', options: ['Each of the engineers have submitted their report.', 'Each of the engineers has submitted his or her report.', 'Each of engineers has submit reports.', 'Every engineers have submitted reports.'], correctAnswer: 'Each of the engineers has submitted his or her report.', explanation: '"Each" is singular and takes "has".', sortOrder: 10 },
    { questionCode: 'AQ11', domain: 'spatial', difficulty: 'intermediate', prompt: 'If a solid painted cube is cut into 27 equal smaller cubes (3×3×3), how many smaller cubes have NO paint on any face?', options: ['0', '1', '6', '8'], correctAnswer: '1', explanation: 'Only the single inner center cube is completely unpainted: (3-2)³ = 1.', sortOrder: 11 },
    { questionCode: 'AQ12', domain: 'abstract', difficulty: 'intermediate', prompt: 'Complete the analogy: Blueprint : Building :: Pseudocode : ?', options: ['Keyboard', 'Software Program', 'Server Rack', 'Monitor'], correctAnswer: 'Software Program', explanation: 'A blueprint is the structural plan before constructing a building; pseudocode plans a program.', sortOrder: 12 },
    { questionCode: 'AQ13', domain: 'attention', difficulty: 'foundational', prompt: 'Which code does NOT match "CRQ-2026-841B"?', options: ['CRQ-2026-841B', 'CRQ-2026-841B', 'CRQ-2026-814B', 'CRQ-2026-841B'], correctAnswer: 'CRQ-2026-814B', explanation: '841 is transposed as 814.', sortOrder: 13 },
    { questionCode: 'AQ14', domain: 'decision_making', difficulty: 'intermediate', prompt: 'A production line drops output by 15% right after a raw-material batch swap. What is the best first action?', options: ['Fire the shift supervisor', 'Sample and compare the new material batch specs against tolerance records', 'Ignore until month-end audit', 'Double machine speed blindly'], correctAnswer: 'Sample and compare the new material batch specs against tolerance records', explanation: 'Isolating the most recent change with data prevents costly downstream damage.', sortOrder: 14 },
    { questionCode: 'AQ15', domain: 'scientific', difficulty: 'intermediate', prompt: 'If voltage across a constant-resistance resistor doubles, how does dissipated power change?', options: ['Halves', 'Stays the same', 'Doubles', 'Becomes four times'], correctAnswer: 'Becomes four times', explanation: 'P = V² / R, so doubling V multiplies P by 4.', sortOrder: 15 },
    { questionCode: 'AQ16', domain: 'quantitative', difficulty: 'intermediate', prompt: 'In a survey of 200 graduates, 35% chose core engineering, 45% IT, and the rest higher studies. How many chose higher studies?', options: ['30', '40', '45', '50'], correctAnswer: '40', explanation: '100% - (35% + 45%) = 20%; 20% of 200 = 40.', sortOrder: 16 },
  ];

  for (const aq of aQuestions) {
    await db
      .insert(aptitudeQuestions)
      .values(aq)
      .onConflictDoNothing({ target: aptitudeQuestions.questionCode });
  }

  // 4. Knowledge Question Banks & Questions (seed only if empty)
  const existingBanks = await db.select().from(knowledgeQuestionBanks).limit(1);
  if (existingBanks.length === 0) {
    const insertedBanks = await db
      .insert(knowledgeQuestionBanks)
      .values([
        {
          qualification: 'B.E./B.Tech',
          specialization: 'Mechanical Engineering',
          title: 'Mechanical Engineering Depth Bank',
          description: 'Covers Mechanics, Thermodynamics, Fluid Mechanics, Strength of Materials, Manufacturing, Heat Transfer, and CAD/CAM.',
          subjects: ['Engineering Mechanics', 'Thermodynamics', 'Fluid Mechanics', 'Strength of Materials', 'Heat Transfer', 'CAD/CAM', 'Manufacturing Technology'],
        },
        {
          qualification: 'B.E./B.Tech',
          specialization: 'Computer Science',
          title: 'Computer Science Depth Bank',
          description: 'Covers Programming, Data Structures, Algorithms, DBMS, Operating Systems, Networks, and AI fundamentals.',
          subjects: ['Data Structures', 'Algorithms', 'Database Systems', 'Operating Systems', 'Computer Networks', 'Software Engineering'],
        },
        {
          qualification: 'B.E./B.Tech',
          specialization: 'Electronics and Communication',
          title: 'ECE Depth Bank',
          description: 'Covers Analog/Digital Electronics, Microprocessors, Embedded Systems, Signals, and Communications.',
          subjects: ['Digital Electronics', 'Analog Electronics', 'Signals & Systems', 'Embedded Systems', 'Communication Systems'],
        },
        {
          qualification: 'Class 12',
          specialization: 'PCM',
          title: 'Class 12 PCM Foundation Bank',
          description: 'Evaluates core Class 11–12 Mathematics, Physics, and Chemistry understanding independently of board marks.',
          subjects: ['Mathematics', 'Physics', 'Chemistry'],
        },
      ])
      .returning();

    const mechBank = insertedBanks.find((b) => b.specialization === 'Mechanical Engineering')!;
    const csBank = insertedBanks.find((b) => b.specialization === 'Computer Science')!;
    const eceBank = insertedBanks.find((b) => b.specialization === 'Electronics and Communication')!;
    const pcmBank = insertedBanks.find((b) => b.specialization === 'PCM')!;

    await db.insert(knowledgeQuestions).values([
      // Mechanical Engineering
      { bankId: mechBank.id, qualification: 'B.E./B.Tech', specialization: 'Mechanical Engineering', subjectArea: 'Thermodynamics', topic: 'First Law', difficulty: 'fundamental', format: 'mcq', prompt: 'In a steady-flow adiabatic nozzle with negligible potential energy change, what drives the increase in fluid kinetic energy?', options: ['Drop in enthalpy', 'Heat added through walls', 'Shaft work input', 'Increase in entropy'], correctAnswer: 'Drop in enthalpy', markingRubric: 'Correct MCQ selection = 10 pts', explanation: 'h₁ + v₁²/2 = h₂ + v₂²/2; kinetic energy rises as enthalpy drops.', prerequisiteTopic: 'Energy conservation', maxScore: 10 },
      { bankId: mechBank.id, qualification: 'B.E./B.Tech', specialization: 'Mechanical Engineering', subjectArea: 'Strength of Materials', topic: 'Bending Stress', difficulty: 'intermediate', format: 'mcq', prompt: 'For a simply supported beam carrying a uniformly distributed load across span L, where does the maximum bending moment occur?', options: ['At both supports', 'At L/4 from support', 'At mid-span (L/2)', 'At L/3 from support'], correctAnswer: 'At mid-span (L/2)', markingRubric: 'Correct MCQ selection = 10 pts', explanation: 'Maximum bending moment is wL²/8 at mid-span where shear force is zero.', prerequisiteTopic: 'Shear Force & Bending Moment diagrams', maxScore: 10 },
      { bankId: mechBank.id, qualification: 'B.E./B.Tech', specialization: 'Mechanical Engineering', subjectArea: 'Fluid Mechanics', topic: 'Reynolds Number', difficulty: 'fundamental', format: 'mcq', prompt: 'Which dimensionless number characterizes the transition between laminar and turbulent pipe flow?', options: ['Nusselt number', 'Prandtl number', 'Reynolds number', 'Mach number'], correctAnswer: 'Reynolds number', markingRubric: 'Correct MCQ selection = 10 pts', explanation: 'Re = ρVD/μ compares inertial to viscous forces.', prerequisiteTopic: 'Fluid viscosity', maxScore: 10 },
      { bankId: mechBank.id, qualification: 'B.E./B.Tech', specialization: 'Mechanical Engineering', subjectArea: 'Heat Transfer', topic: 'Fin Efficiency', difficulty: 'advanced', format: 'descriptive', prompt: 'Explain why extending surfaces (fins) on a heat exchanger is far more effective on the gas side than on the liquid side.', options: [], correctAnswer: 'Gas-side convective heat transfer coefficient h is much lower than liquid-side h, so thermal resistance 1/(hA) dominates on the gas side. Adding area A via fins significantly lowers total resistance.', markingRubric: 'Identifies lower h on gas side (4 pts); explains thermal resistance 1/hA (3 pts); gives practical heat exchanger example (3 pts).', explanation: 'Fins are best placed where the convection coefficient h is lowest.', prerequisiteTopic: 'Convective thermal resistance', maxScore: 10 },
      { bankId: mechBank.id, qualification: 'B.E./B.Tech', specialization: 'Mechanical Engineering', subjectArea: 'CAD/CAM', topic: 'FEA Meshing', difficulty: 'practical', format: 'descriptive', prompt: 'You are running a static structural FEA on a bracket with a sharp fillet radius where stress concentration occurs. How should you refine the mesh and validate convergence?', options: [], correctAnswer: 'Apply local mesh refinement around the fillet/stress concentration region, ensure good element aspect ratio/Jacobian, run mesh independence study comparing peak stress across 2–3 mesh densities until change <2–5%, and verify reaction forces against hand calculations.', markingRubric: 'Local refinement around fillet (3 pts); mesh convergence check (4 pts); hand-calc/reaction sanity check (3 pts).', explanation: 'Global refinement wastes compute; local refinement plus convergence proves reliability.', prerequisiteTopic: 'Stress concentration factors', maxScore: 10 },
      { bankId: mechBank.id, qualification: 'B.E./B.Tech', specialization: 'Mechanical Engineering', subjectArea: 'Manufacturing Technology', topic: 'GD&T', difficulty: 'analytical', format: 'mcq', prompt: 'In CNC turning, what is the primary effect of increasing feed rate while keeping spindle speed constant?', options: ['Surface roughness Ra decreases', 'Surface roughness Ra increases', 'Tool temperature always drops to zero', 'Cutting time increases'], correctAnswer: 'Surface roughness Ra increases', markingRubric: 'Correct MCQ selection = 10 pts', explanation: 'Theoretical roughness Ra ≈ f² / (8r); higher feed f increases scallop height.', prerequisiteTopic: 'Machining parameters', maxScore: 10 },
      // Computer Science
      { bankId: csBank.id, qualification: 'B.E./B.Tech', specialization: 'Computer Science', subjectArea: 'Data Structures', topic: 'Hash Tables', difficulty: 'fundamental', format: 'mcq', prompt: 'What is the average-case lookup time complexity in a well-sized hash table?', options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'], correctAnswer: 'O(1)', markingRubric: 'Correct MCQ selection = 10 pts', explanation: 'Direct bucket indexing yields amortized constant-time lookups.', prerequisiteTopic: 'Arrays and hashing', maxScore: 10 },
      { bankId: csBank.id, qualification: 'B.E./B.Tech', specialization: 'Computer Science', subjectArea: 'Database Systems', topic: 'Indexing & Transactions', difficulty: 'intermediate', format: 'mcq', prompt: 'Which ACID property guarantees that a multi-step bank transfer either completes entirely or rolls back cleanly on failure?', options: ['Atomicity', 'Consistency', 'Isolation', 'Durability'], correctAnswer: 'Atomicity', markingRubric: 'Correct MCQ selection = 10 pts', explanation: 'Atomicity is the all-or-nothing transaction guarantee.', prerequisiteTopic: 'Relational transactions', maxScore: 10 },
      { bankId: csBank.id, qualification: 'B.E./B.Tech', specialization: 'Computer Science', subjectArea: 'Operating Systems', topic: 'Deadlocks', difficulty: 'advanced', format: 'descriptive', prompt: 'State the four Coffman conditions required for a deadlock and explain one practical strategy production databases use to resolve them.', options: [], correctAnswer: 'Mutual exclusion, hold and wait, no preemption, and circular wait. Databases commonly detect cycles in a wait-for graph and abort/roll back a victim transaction, or enforce lock-ordering/timeouts.', markingRubric: 'Lists all 4 Coffman conditions (6 pts); explains cycle detection/timeouts/lock ordering (4 pts).', explanation: 'Breaking any single Coffman condition prevents deadlock.', prerequisiteTopic: 'Concurrency & locks', maxScore: 10 },
      { bankId: csBank.id, qualification: 'B.E./B.Tech', specialization: 'Computer Science', subjectArea: 'Algorithms', topic: 'Sorting', difficulty: 'intermediate', format: 'mcq', prompt: 'Which sorting algorithm guarantees O(n log n) worst-case time complexity while remaining stable?', options: ['Quicksort', 'Merge Sort', 'Heapsort', 'Selection Sort'], correctAnswer: 'Merge Sort', markingRubric: 'Correct MCQ selection = 10 pts', explanation: 'Merge Sort splits evenly and preserves relative order of equal keys.', prerequisiteTopic: 'Divide and conquer', maxScore: 10 },
      // ECE
      { bankId: eceBank.id, qualification: 'B.E./B.Tech', specialization: 'Electronics and Communication', subjectArea: 'Signals & Systems', topic: 'Nyquist Theorem', difficulty: 'fundamental', format: 'mcq', prompt: 'According to the Nyquist sampling theorem, a band-limited signal with max frequency 4 kHz must be sampled at strictly more than:', options: ['2 kHz', '4 kHz', '8 kHz', '16 kHz'], correctAnswer: '8 kHz', markingRubric: 'Correct MCQ selection = 10 pts', explanation: 'fs > 2·fmax avoids aliasing.', prerequisiteTopic: 'Frequency spectrum', maxScore: 10 },
      { bankId: eceBank.id, qualification: 'B.E./B.Tech', specialization: 'Electronics and Communication', subjectArea: 'Digital Electronics', topic: 'Flip-Flops', difficulty: 'intermediate', format: 'mcq', prompt: 'Which phenomenon occurs when a D flip-flop input changes inside the setup/hold timing window relative to the clock edge?', options: ['Thermal runaway', 'Metastability', 'Aliasing', 'Quantization'], correctAnswer: 'Metastability', markingRubric: 'Correct MCQ selection = 10 pts', explanation: 'Violating setup/hold causes indeterminate output states; mitigated with synchronizers.', prerequisiteTopic: 'Sequential timing', maxScore: 10 },
      // Class 12 PCM Foundation
      { bankId: pcmBank.id, qualification: 'Class 12', specialization: 'PCM', subjectArea: 'Mathematics', topic: 'Calculus', difficulty: 'fundamental', format: 'mcq', prompt: 'What is the derivative of f(x) = 3x² + 5x − 2 with respect to x?', options: ['6x + 5', '3x + 5', '6x − 2', 'x³ + 5x'], correctAnswer: '6x + 5', markingRubric: 'Correct MCQ = 10 pts', explanation: 'Power rule: d/dx(3x²) = 6x, d/dx(5x) = 5.', prerequisiteTopic: 'Polynomial algebra', maxScore: 10 },
      { bankId: pcmBank.id, qualification: 'Class 12', specialization: 'PCM', subjectArea: 'Physics', topic: 'Kinematics & Force', difficulty: 'fundamental', format: 'mcq', prompt: 'A 2 kg mass accelerates at 3 m/s². What is the net force acting on it?', options: ['5 N', '6 N', '1.5 N', '9 N'], correctAnswer: '6 N', markingRubric: 'Correct MCQ = 10 pts', explanation: 'Newton’s Second Law: F = ma = 2 × 3 = 6 N.', prerequisiteTopic: 'Basic units', maxScore: 10 },
      { bankId: pcmBank.id, qualification: 'Class 12', specialization: 'PCM', subjectArea: 'Chemistry', topic: 'pH & Equilibrium', difficulty: 'intermediate', format: 'mcq', prompt: 'A neutral aqueous solution at 25°C has a pH of 7. If hydrogen ion concentration increases 100-fold, what is the new pH?', options: ['5', '6', '9', '7.2'], correctAnswer: '5', explanation: 'pH = -log10[H+]; a 10² increase reduces pH by 2.', markingRubric: 'Correct MCQ = 10 pts', prerequisiteTopic: 'Logarithms', maxScore: 10 },
    ]);
  }

  // 5. Skills Catalog
  const skillSeeds = [
    { name: 'Python', category: 'technical', specialization: 'Software & Data' },
    { name: 'SQL', category: 'technical', specialization: 'Software & Data' },
    { name: 'TypeScript', category: 'technical', specialization: 'Software & Data' },
    { name: 'Data Structures & Algorithms', category: 'technical', specialization: 'Computer Science' },
    { name: 'Machine Learning', category: 'technical', specialization: 'AI & Data' },
    { name: 'Power BI / Tableau', category: 'domain_tool', specialization: 'Analytics' },
    { name: 'SolidWorks', category: 'domain_tool', specialization: 'Mechanical Engineering' },
    { name: 'ANSYS FEA', category: 'domain_tool', specialization: 'Mechanical Engineering' },
    { name: 'AutoCAD', category: 'domain_tool', specialization: 'Core Engineering' },
    { name: 'CATIA', category: 'domain_tool', specialization: 'Aerospace & Automotive' },
    { name: 'MATLAB / Simulink', category: 'domain_tool', specialization: 'Engineering' },
    { name: 'GD&T', category: 'technical', specialization: 'Manufacturing' },
    { name: 'Embedded C', category: 'technical', specialization: 'ECE' },
    { name: 'PCB Design', category: 'domain_tool', specialization: 'ECE' },
    { name: 'Financial Modelling', category: 'technical', specialization: 'Finance' },
    { name: 'Excel Advanced', category: 'domain_tool', specialization: 'General' },
    { name: 'Six Sigma / Quality Control', category: 'technical', specialization: 'Manufacturing' },
    { name: 'Technical Documentation', category: 'technical', specialization: 'General' },
    { name: 'React / Web Development', category: 'technical', specialization: 'Software & Data' },
    { name: 'Cloud Fundamentals (GCP/AWS)', category: 'technical', specialization: 'Software & Data' },
    { name: 'Communication', category: 'soft', specialization: 'General' },
    { name: 'Team Collaboration', category: 'soft', specialization: 'General' },
    { name: 'Leadership', category: 'soft', specialization: 'General' },
    { name: 'Time Management', category: 'soft', specialization: 'General' },
    { name: 'Presentation Skills', category: 'soft', specialization: 'General' },
    { name: 'Negotiation', category: 'soft', specialization: 'General' },
    { name: 'Adaptability', category: 'soft', specialization: 'General' },
    { name: 'Critical Thinking', category: 'soft', specialization: 'General' },
  ];

  for (const s of skillSeeds) {
    await db.insert(skills).values(s).onConflictDoNothing({ target: skills.name });
  }

  // 6. Structured Job Roles (14 diverse roles so Top 10 matching is always rich)
  const roleSeeds: Array<typeof jobRoles.$inferInsert> = [
    {
      title: 'Mechanical Design Engineer',
      industry: 'Core Engineering',
      description: 'Design, simulate, and validate mechanical components and assemblies using CAD and FEA workflows.',
      requiredQualification: 'B.E./B.Tech',
      allowedQualifications: ['Diploma', 'M.E./M.Tech'],
      requiredSpecialization: 'Mechanical Engineering',
      allowedSpecializations: ['Automobile Engineering', 'Aerospace Engineering', 'Mechatronics'],
      coreKnowledgeTopics: ['Strength of Materials', 'CAD/CAM', 'Thermodynamics', 'Heat Transfer'],
      requiredSkills: ['SolidWorks', 'ANSYS FEA', 'GD&T', 'AutoCAD'],
      softSkills: ['Communication', 'Team Collaboration', 'Critical Thinking'],
      experienceMinYears: 0,
      experienceMaxYears: 3,
      personalityWorkDemands: { Conscientiousness: 82, 'Problem-Solving': 85, Curiosity: 72 },
      aptitudeBenchmarks: { quantitative: 75, spatial: 80, logical: 72 },
      salaryRangeMin: 450000,
      salaryRangeMax: 900000,
      careerProgression: ['Graduate Engineer Trainee', 'Design Engineer', 'Senior Design Engineer', 'Engineering Lead'],
      growthOutlook: 'Steady demand in EV, aerospace, and precision manufacturing',
      locations: ['Chennai', 'Bengaluru', 'Pune', 'Coimbatore'],
      workEnvironments: ['Office', 'Industrial', 'Hybrid'],
      certifications: ['CSWA / CSWP SolidWorks', 'ASME GD&T'],
    },
    {
      title: 'CAD/CAE Simulation Analyst',
      industry: 'Aerospace',
      description: 'Perform structural, modal, and thermal finite element analyses to optimize lightweight aerospace and automotive parts.',
      requiredQualification: 'B.E./B.Tech',
      allowedQualifications: ['M.E./M.Tech'],
      requiredSpecialization: 'Mechanical Engineering',
      allowedSpecializations: ['Aerospace Engineering', 'Aeronautical Engineering', 'Automobile Engineering'],
      coreKnowledgeTopics: ['Strength of Materials', 'Fluid Mechanics', 'Heat Transfer', 'CAD/CAM'],
      requiredSkills: ['ANSYS FEA', 'SolidWorks', 'CATIA', 'MATLAB / Simulink'],
      softSkills: ['Technical Documentation', 'Critical Thinking'],
      experienceMinYears: 0,
      experienceMaxYears: 4,
      personalityWorkDemands: { Conscientiousness: 85, Openness: 75, Independence: 75 },
      aptitudeBenchmarks: { quantitative: 82, spatial: 80, scientific: 78 },
      salaryRangeMin: 550000,
      salaryRangeMax: 1200000,
      careerProgression: ['CAE Trainee', 'FEA Analyst', 'Lead Simulation Engineer', 'Principal Analyst'],
      growthOutlook: 'Strong growth driven by EV & aerospace simulation-first design',
      locations: ['Bengaluru', 'Hyderabad', 'Chennai', 'Pune'],
      workEnvironments: ['Office', 'Hybrid', 'Laboratory'],
      certifications: ['ANSYS Certified Professional', 'CATIA Part Design'],
    },
    {
      title: 'Manufacturing & Quality Engineer',
      industry: 'Manufacturing',
      description: 'Optimize machining processes, root-cause quality defects, and apply SPC and Six Sigma across production lines.',
      requiredQualification: 'B.E./B.Tech',
      allowedQualifications: ['Diploma'],
      requiredSpecialization: 'Mechanical Engineering',
      allowedSpecializations: ['Industrial Engineering', 'Production Engineering', 'Automobile Engineering'],
      coreKnowledgeTopics: ['Manufacturing Technology', 'Strength of Materials', 'GD&T'],
      requiredSkills: ['GD&T', 'Six Sigma / Quality Control', 'AutoCAD', 'Excel Advanced'],
      softSkills: ['Communication', 'Time Management', 'Team Collaboration'],
      experienceMinYears: 0,
      experienceMaxYears: 4,
      personalityWorkDemands: { Conscientiousness: 84, 'Decision-Making': 78, Adaptability: 76 },
      aptitudeBenchmarks: { quantitative: 70, attention: 85, logical: 70 },
      salaryRangeMin: 380000,
      salaryRangeMax: 800000,
      careerProgression: ['GET Production', 'Quality Engineer', 'Plant Quality Manager', 'Operations Head'],
      growthOutlook: 'High stability across industrial hubs',
      locations: ['Chennai', 'Pune', 'Sriperumbudur', 'Coimbatore'],
      workEnvironments: ['Industrial', 'Field-based'],
      certifications: ['Lean Six Sigma Green Belt', 'ASQ CQE'],
    },
    {
      title: 'Thermal Systems Engineer',
      industry: 'Automotive',
      description: 'Develop HVAC, battery thermal management, and powertrain cooling architectures.',
      requiredQualification: 'B.E./B.Tech',
      allowedQualifications: ['M.E./M.Tech'],
      requiredSpecialization: 'Mechanical Engineering',
      allowedSpecializations: ['Automobile Engineering', 'Chemical Engineering'],
      coreKnowledgeTopics: ['Thermodynamics', 'Heat Transfer', 'Fluid Mechanics'],
      requiredSkills: ['ANSYS FEA', 'MATLAB / Simulink', 'SolidWorks', 'Python'],
      softSkills: ['Critical Thinking', 'Team Collaboration'],
      experienceMinYears: 1,
      experienceMaxYears: 5,
      personalityWorkDemands: { Curiosity: 80, Conscientiousness: 82 },
      aptitudeBenchmarks: { quantitative: 80, scientific: 82 },
      salaryRangeMin: 600000,
      salaryRangeMax: 1300000,
      careerProgression: ['Thermal Engineer', 'Senior EV Thermal Lead', 'Principal Thermal Architect'],
      growthOutlook: 'Rapid expansion with EV battery cooling R&D',
      locations: ['Chennai', 'Bengaluru', 'Pune'],
      workEnvironments: ['Laboratory', 'Office', 'Hybrid'],
      certifications: ['CFD Specialization', 'EV Battery Thermal Modelling'],
    },
    {
      title: 'Software Developer',
      industry: 'IT and Software',
      description: 'Build, test, and maintain reliable web, backend, and cloud software systems.',
      requiredQualification: 'B.E./B.Tech',
      allowedQualifications: ['BCA', 'MCA', 'B.Sc.', 'M.Sc.'],
      requiredSpecialization: 'Computer Science',
      allowedSpecializations: ['Information Technology', 'Data Science', 'Electronics and Communication', 'Any'],
      coreKnowledgeTopics: ['Data Structures', 'Algorithms', 'Database Systems', 'Operating Systems'],
      requiredSkills: ['Python', 'SQL', 'TypeScript', 'React / Web Development', 'Data Structures & Algorithms'],
      softSkills: ['Communication', 'Team Collaboration', 'Adaptability'],
      experienceMinYears: 0,
      experienceMaxYears: 4,
      personalityWorkDemands: { Openness: 78, 'Problem-Solving': 85, Adaptability: 80 },
      aptitudeBenchmarks: { logical: 82, quantitative: 72, abstract: 78 },
      salaryRangeMin: 500000,
      salaryRangeMax: 1400000,
      careerProgression: ['Junior Software Engineer', 'Software Engineer', 'Senior Engineer', 'Tech Lead'],
      growthOutlook: 'High demand across product and enterprise firms',
      locations: ['Bengaluru', 'Chennai', 'Hyderabad', 'Pune', 'Remote'],
      workEnvironments: ['Office', 'Hybrid', 'Remote'],
      certifications: ['AWS Cloud Practitioner', 'GCP Associate Cloud Engineer'],
    },
    {
      title: 'Data Analyst',
      industry: 'IT and Software',
      description: 'Clean, analyze, and visualize operational and business datasets to inform stakeholder decisions.',
      requiredQualification: 'B.E./B.Tech',
      allowedQualifications: ['B.Sc.', 'B.Com.', 'BBA', 'BCA', 'MBA', 'M.Sc.'],
      requiredSpecialization: 'Any',
      allowedSpecializations: ['Computer Science', 'Mechanical Engineering', 'Mathematics', 'Statistics', 'Commerce'],
      coreKnowledgeTopics: ['Database Systems', 'Data Structures'],
      requiredSkills: ['SQL', 'Python', 'Power BI / Tableau', 'Excel Advanced'],
      softSkills: ['Communication', 'Critical Thinking', 'Presentation Skills'],
      experienceMinYears: 0,
      experienceMaxYears: 3,
      personalityWorkDemands: { Curiosity: 80, Conscientiousness: 78, Communication: 75 },
      aptitudeBenchmarks: { quantitative: 82, logical: 78, attention: 78 },
      salaryRangeMin: 450000,
      salaryRangeMax: 1050000,
      careerProgression: ['Junior Data Analyst', 'Data Analyst', 'Senior BI Analyst', 'Analytics Manager'],
      growthOutlook: 'Cross-industry growth in finance, manufacturing, and tech',
      locations: ['Bengaluru', 'Chennai', 'Mumbai', 'Hyderabad', 'Remote'],
      workEnvironments: ['Office', 'Hybrid', 'Remote'],
      certifications: ['Google Data Analytics Certificate', 'Microsoft Power BI PL-300'],
    },
    {
      title: 'Automation & Robotics Engineer',
      industry: 'Manufacturing',
      description: 'Integrate sensors, actuators, PLCs, and kinematics software for modern automated assembly systems.',
      requiredQualification: 'B.E./B.Tech',
      allowedQualifications: ['M.E./M.Tech'],
      requiredSpecialization: 'Mechatronics',
      allowedSpecializations: ['Mechanical Engineering', 'Electrical Engineering', 'Electronics and Communication', 'Robotics'],
      coreKnowledgeTopics: ['CAD/CAM', 'Embedded Systems', 'Manufacturing Technology'],
      requiredSkills: ['Python', 'MATLAB / Simulink', 'Embedded C', 'SolidWorks'],
      softSkills: ['Problem-Solving', 'Adaptability'],
      experienceMinYears: 0,
      experienceMaxYears: 4,
      personalityWorkDemands: { Openness: 82, Curiosity: 82, Conscientiousness: 75 },
      aptitudeBenchmarks: { logical: 80, spatial: 80, quantitative: 75 },
      salaryRangeMin: 500000,
      salaryRangeMax: 1150000,
      careerProgression: ['Robotics Trainee', 'Automation Engineer', 'Senior Controls Lead'],
      growthOutlook: 'Rapid Industry 4.0 adoption',
      locations: ['Chennai', 'Pune', 'Bengaluru'],
      workEnvironments: ['Industrial', 'Laboratory', 'Hybrid'],
      certifications: ['ROS2 Robotics Foundations', 'Industrial PLC Certification'],
    },
    {
      title: 'Embedded Systems Engineer',
      industry: 'Automotive',
      description: 'Write reliable firmware and interface microcontrollers for automotive ECUs, IoT devices, and industrial control.',
      requiredQualification: 'B.E./B.Tech',
      allowedQualifications: ['M.E./M.Tech'],
      requiredSpecialization: 'Electronics and Communication',
      allowedSpecializations: ['Electrical Engineering', 'Computer Science', 'Mechatronics'],
      coreKnowledgeTopics: ['Digital Electronics', 'Signals & Systems', 'Operating Systems'],
      requiredSkills: ['Embedded C', 'PCB Design', 'Python', 'MATLAB / Simulink'],
      softSkills: ['Critical Thinking', 'Technical Documentation'],
      experienceMinYears: 0,
      experienceMaxYears: 4,
      personalityWorkDemands: { Conscientiousness: 84, Independence: 78 },
      aptitudeBenchmarks: { logical: 82, scientific: 80, attention: 80 },
      salaryRangeMin: 520000,
      salaryRangeMax: 1200000,
      careerProgression: ['Firmware Engineer', 'Senior Embedded Engineer', 'ECU Architect'],
      growthOutlook: 'Strong EV & semiconductor demand',
      locations: ['Bengaluru', 'Hyderabad', 'Chennai', 'Noida'],
      workEnvironments: ['Laboratory', 'Office', 'Hybrid'],
      certifications: ['ARM Accredited Engineer', 'AUTOSAR Basics'],
    },
    {
      title: 'Technical Product Analyst',
      industry: 'Management',
      description: 'Bridge engineering teams and business goals by translating user requirements into structured roadmaps.',
      requiredQualification: 'B.E./B.Tech',
      allowedQualifications: ['BBA', 'MBA', 'B.Com.', 'BCA'],
      requiredSpecialization: 'Any',
      allowedSpecializations: ['Mechanical Engineering', 'Computer Science', 'Business Administration'],
      coreKnowledgeTopics: ['Database Systems', 'Software Engineering'],
      requiredSkills: ['SQL', 'Excel Advanced', 'Power BI / Tableau', 'Technical Documentation'],
      softSkills: ['Communication', 'Leadership', 'Presentation Skills', 'Negotiation'],
      experienceMinYears: 0,
      experienceMaxYears: 3,
      personalityWorkDemands: { Extraversion: 72, Communication: 84, 'Leadership Orientation': 75 },
      aptitudeBenchmarks: { verbal: 80, logical: 75, quantitative: 72 },
      salaryRangeMin: 550000,
      salaryRangeMax: 1200000,
      careerProgression: ['Business Analyst', 'Associate Product Manager', 'Product Manager'],
      growthOutlook: 'Strong cross-functional demand',
      locations: ['Bengaluru', 'Mumbai', 'Chennai', 'Gurugram', 'Remote'],
      workEnvironments: ['Office', 'Hybrid', 'Remote'],
      certifications: ['CSPO / Product Analytics'],
    },
    {
      title: 'Supply Chain & Operations Analyst',
      industry: 'Manufacturing',
      description: 'Optimize inventory planning, vendor lead times, and logistics cost structures using analytical tools.',
      requiredQualification: 'B.E./B.Tech',
      allowedQualifications: ['BBA', 'MBA', 'B.Com.'],
      requiredSpecialization: 'Any',
      allowedSpecializations: ['Mechanical Engineering', 'Industrial Engineering', 'Commerce', 'Business Administration'],
      coreKnowledgeTopics: ['Manufacturing Technology'],
      requiredSkills: ['Excel Advanced', 'SQL', 'Power BI / Tableau', 'Six Sigma / Quality Control'],
      softSkills: ['Negotiation', 'Time Management', 'Communication'],
      experienceMinYears: 0,
      experienceMaxYears: 4,
      personalityWorkDemands: { Conscientiousness: 80, 'Decision-Making': 80, Adaptability: 75 },
      aptitudeBenchmarks: { quantitative: 78, logical: 75 },
      salaryRangeMin: 420000,
      salaryRangeMax: 950000,
      careerProgression: ['Operations Analyst', 'Supply Chain Planner', 'Operations Manager'],
      growthOutlook: 'Consistent growth in e-commerce & manufacturing',
      locations: ['Chennai', 'Mumbai', 'Bengaluru', 'Pune'],
      workEnvironments: ['Office', 'Industrial', 'Hybrid'],
      certifications: ['APICS CPIM Foundations', 'Lean Six Sigma Yellow Belt'],
    },
    {
      title: 'Project Engineer',
      industry: 'Core Engineering',
      description: 'Coordinate multidisciplinary engineering deliverables, vendor timelines, budgets, and site readiness.',
      requiredQualification: 'B.E./B.Tech',
      allowedQualifications: ['Diploma'],
      requiredSpecialization: 'Mechanical Engineering',
      allowedSpecializations: ['Civil Engineering', 'Electrical Engineering'],
      coreKnowledgeTopics: ['Manufacturing Technology', 'Strength of Materials'],
      requiredSkills: ['AutoCAD', 'Excel Advanced', 'Technical Documentation'],
      softSkills: ['Leadership', 'Time Management', 'Communication', 'Negotiation'],
      experienceMinYears: 0,
      experienceMaxYears: 4,
      personalityWorkDemands: { 'Leadership Orientation': 78, Conscientiousness: 82, 'Pressure Handling': 78 },
      aptitudeBenchmarks: { logical: 70, attention: 78 },
      salaryRangeMin: 400000,
      salaryRangeMax: 850000,
      careerProgression: ['Site/Project Engineer', 'Assistant Project Manager', 'Project Manager'],
      growthOutlook: 'Steady infrastructure and industrial capex demand',
      locations: ['Chennai', 'Hyderabad', 'Mumbai', 'Pune'],
      workEnvironments: ['Field-based', 'Industrial', 'Office'],
      certifications: ['CAPM (PMI)', 'MS Project / Primavera P6'],
    },
    {
      title: 'Research & Development Engineer',
      industry: 'Research and Development',
      description: 'Investigate novel materials, algorithms, or mechanical systems through experimental prototyping and validation.',
      requiredQualification: 'M.E./M.Tech',
      allowedQualifications: ['B.E./B.Tech', 'M.Sc.'],
      requiredSpecialization: 'Any',
      allowedSpecializations: ['Mechanical Engineering', 'Computer Science', 'Aerospace Engineering', 'Physics'],
      coreKnowledgeTopics: ['Thermodynamics', 'Heat Transfer', 'Algorithms', 'Fluid Mechanics'],
      requiredSkills: ['Python', 'MATLAB / Simulink', 'ANSYS FEA', 'Technical Documentation'],
      softSkills: ['Critical Thinking', 'Curiosity', 'Adaptability'],
      experienceMinYears: 1,
      experienceMaxYears: 6,
      personalityWorkDemands: { Openness: 90, Curiosity: 90, Independence: 84 },
      aptitudeBenchmarks: { scientific: 85, analytical: 85, quantitative: 82 },
      salaryRangeMin: 700000,
      salaryRangeMax: 1600000,
      careerProgression: ['Junior Research Engineer', 'R&D Scientist', 'Principal Engineer'],
      growthOutlook: 'Growing investment in deep tech & clean energy',
      locations: ['Bengaluru', 'Chennai', 'Hyderabad', 'Pune'],
      workEnvironments: ['Laboratory', 'Hybrid'],
      certifications: ['Domain M.Tech / Research Publications'],
    },
    {
      title: 'Financial & Business Analyst',
      industry: 'Banking and Finance',
      description: 'Evaluate investment cases, budgeting variance, and operational KPIs using structured financial models.',
      requiredQualification: 'B.Com.',
      allowedQualifications: ['BBA', 'MBA', 'B.E./B.Tech', 'B.Sc.'],
      requiredSpecialization: 'Commerce',
      allowedSpecializations: ['Finance', 'Economics', 'Any'],
      coreKnowledgeTopics: ['Data Structures'],
      requiredSkills: ['Financial Modelling', 'Excel Advanced', 'SQL', 'Power BI / Tableau'],
      softSkills: ['Communication', 'Presentation Skills', 'Critical Thinking'],
      experienceMinYears: 0,
      experienceMaxYears: 3,
      personalityWorkDemands: { Conscientiousness: 84, Attention: 85 },
      aptitudeBenchmarks: { quantitative: 85, logical: 76 },
      salaryRangeMin: 480000,
      salaryRangeMax: 1100000,
      careerProgression: ['Financial Analyst', 'Senior Analyst', 'Finance Manager'],
      growthOutlook: 'High demand in fintech and corporate finance',
      locations: ['Mumbai', 'Bengaluru', 'Chennai', 'Hyderabad'],
      workEnvironments: ['Office', 'Hybrid'],
      certifications: ['CFA Level 1', 'FMVA'],
    },
    {
      title: 'Government Technical Officer (PSU / ESE Track)',
      industry: 'Government',
      description: 'Engineering, safety, and operations roles across public-sector enterprises and central/state technical cadres.',
      requiredQualification: 'B.E./B.Tech',
      allowedQualifications: ['M.E./M.Tech'],
      requiredSpecialization: 'Mechanical Engineering',
      allowedSpecializations: ['Electrical Engineering', 'Civil Engineering', 'Electronics and Communication', 'Computer Science'],
      coreKnowledgeTopics: ['Thermodynamics', 'Strength of Materials', 'Fluid Mechanics', 'Manufacturing Technology'],
      requiredSkills: ['Technical Documentation', 'AutoCAD', 'GD&T'],
      softSkills: ['Communication', 'Time Management'],
      experienceMinYears: 0,
      experienceMaxYears: 2,
      personalityWorkDemands: { Conscientiousness: 85, 'Structure Preference': 82 },
      aptitudeBenchmarks: { quantitative: 80, logical: 80, verbal: 72 },
      salaryRangeMin: 750000,
      salaryRangeMax: 1400000,
      careerProgression: ['Graduate Trainee Officer', 'Assistant Manager', 'Deputy General Manager'],
      growthOutlook: 'Competitive exam driven (GATE / ESE / State PSC)',
      locations: ['Pan-India'],
      workEnvironments: ['Industrial', 'Office', 'Field-based'],
      certifications: ['Valid GATE / ESE Qualification'],
      sector: 'government',
    },
  ];

  for (const r of roleSeeds) {
    await db.insert(jobRoles).values(r).onConflictDoNothing({ target: jobRoles.title });
  }

  // 7. Module 21: Degree Programs Catalogue (18 programmes across streams)
  const degreeSeeds = [
    { degreeName: 'B.Tech Computer Science Engineering', shortCode: 'B.Tech CSE', category: 'Engineering', durationYears: 4, requiredStreams: ['PCM', 'PCMB'], requiredSubjects: ['Mathematics', 'Physics', 'Chemistry'], minPercentageGeneral: 60, entranceExams: ['JEE Main', 'State CET (e.g., TNEA/MHT-CET)', 'CUET / University Exams'], curriculumHighlights: ['Data Structures', 'Algorithms', 'DBMS', 'OS', 'Computer Networks', 'AI/ML'], specializations: ['AI & ML', 'Cybersecurity', 'Cloud Computing', 'Systems'], careerOptions: ['Software Developer', 'AI Engineer', 'Data Engineer', 'Cybersecurity Analyst', 'Cloud Engineer'], higherEducationOptions: ['M.Tech CSE', 'MS Computer Science', 'MBA'], interestTags: ['coding', 'logic', 'computers', 'mathematics', 'technology', 'problem solving'], workEnvironments: ['Office', 'Hybrid', 'Remote'] },
    { degreeName: 'B.E. Mechanical Engineering', shortCode: 'B.E. Mech', category: 'Engineering', durationYears: 4, requiredStreams: ['PCM', 'PCMB'], requiredSubjects: ['Mathematics', 'Physics', 'Chemistry'], minPercentageGeneral: 55, entranceExams: ['JEE Main', 'State Engineering Counselling (e.g., TNEA)'], curriculumHighlights: ['Thermodynamics', 'Strength of Materials', 'CAD/CAM', 'Fluid Mechanics', 'Manufacturing'], specializations: ['Design', 'Thermal', 'Robotics', 'Automotive'], careerOptions: ['Design Engineer', 'Production Engineer', 'Quality Engineer', 'Automotive Engineer', 'Thermal Engineer'], higherEducationOptions: ['M.Tech Mechanical', 'MS Aerospace', 'MBA Operations'], interestTags: ['machines', 'physics', 'design', 'automotive', 'hardware', 'manufacturing'], workEnvironments: ['Industrial', 'Office', 'Laboratory'] },
    { degreeName: 'B.E. Aerospace / Aeronautical Engineering', shortCode: 'B.E. Aero', category: 'Engineering', durationYears: 4, requiredStreams: ['PCM', 'PCMB'], requiredSubjects: ['Mathematics', 'Physics', 'Chemistry'], minPercentageGeneral: 60, entranceExams: ['JEE Main / Advanced', 'IIST Counselling', 'State CET'], curriculumHighlights: ['Aerodynamics', 'Propulsion', 'Flight Mechanics', 'Aircraft Structures'], specializations: ['Aerodynamics', 'Avionics', 'Spacecraft Systems'], careerOptions: ['Aerospace Design Engineer', 'CAE Analyst', 'Avionics Engineer', 'Propulsion Engineer'], higherEducationOptions: ['M.Tech Aerospace', 'MS Aeronautics'], interestTags: ['aircraft', 'space', 'physics', 'mathematics', 'simulation'], workEnvironments: ['Laboratory', 'Office', 'Industrial'] },
    { degreeName: 'B.E. Electronics & Communication Engineering', shortCode: 'B.E. ECE', category: 'Engineering', durationYears: 4, requiredStreams: ['PCM', 'PCMB'], requiredSubjects: ['Mathematics', 'Physics', 'Chemistry'], minPercentageGeneral: 55, entranceExams: ['JEE Main', 'State CET'], curriculumHighlights: ['Digital Electronics', 'Embedded Systems', 'Signals', 'VLSI', 'Communication'], specializations: ['VLSI', 'Embedded Systems', 'IoT', 'Telecom'], careerOptions: ['Embedded Engineer', 'VLSI Engineer', 'RF Engineer', 'Software Developer'], higherEducationOptions: ['M.Tech VLSI/Embedded', 'MS ECE'], interestTags: ['electronics', 'circuits', 'hardware', 'physics', 'coding'], workEnvironments: ['Laboratory', 'Office', 'Hybrid'] },
    { degreeName: 'B.Tech Artificial Intelligence & Data Science', shortCode: 'B.Tech AI&DS', category: 'Engineering', durationYears: 4, requiredStreams: ['PCM', 'PCMB'], requiredSubjects: ['Mathematics', 'Physics'], minPercentageGeneral: 60, entranceExams: ['JEE Main', 'CUET', 'State CET'], curriculumHighlights: ['Statistics', 'Machine Learning', 'Deep Learning', 'Data Engineering'], specializations: ['NLP', 'Computer Vision', 'MLOps'], careerOptions: ['Data Scientist', 'ML Engineer', 'Data Analyst', 'AI Product Engineer'], higherEducationOptions: ['M.Tech AI', 'MS Data Science'], interestTags: ['data', 'mathematics', 'ai', 'coding', 'research'], workEnvironments: ['Office', 'Hybrid', 'Remote'] },
    { degreeName: 'B.Sc. Computer Science', shortCode: 'B.Sc. CS', category: 'Science', durationYears: 3, requiredStreams: ['PCM', 'PCMB', 'Commerce_Math'], requiredSubjects: ['Mathematics'], minPercentageGeneral: 50, entranceExams: ['CUET UG', 'Merit-based University Admission'], curriculumHighlights: ['Programming', 'Databases', 'Web Tech', 'Operating Systems'], specializations: ['Web Development', 'Data Analytics'], careerOptions: ['Junior Developer', 'QA Engineer', 'Data Analyst', 'IT Support Analyst'], higherEducationOptions: ['MCA', 'M.Sc. Computer Science', 'MBA'], interestTags: ['coding', 'computers', 'logic', 'technology'], workEnvironments: ['Office', 'Hybrid', 'Remote'] },
    { degreeName: 'B.Sc. Mathematics', shortCode: 'B.Sc. Math', category: 'Science', durationYears: 3, requiredStreams: ['PCM', 'PCMB', 'Commerce_Math'], requiredSubjects: ['Mathematics'], minPercentageGeneral: 50, entranceExams: ['CUET UG', 'Merit-based Admission'], curriculumHighlights: ['Linear Algebra', 'Real Analysis', 'Probability', 'Differential Equations'], specializations: ['Applied Math', 'Actuarial Foundations'], careerOptions: ['Data Analyst', 'Statistician', 'Actuarial Pathway', 'Mathematics Educator', 'Quantitative Analyst'], higherEducationOptions: ['M.Sc. Math', 'M.Stat (ISI)', 'MCA', 'Data Science'], interestTags: ['mathematics', 'logic', 'research', 'statistics', 'finance'], workEnvironments: ['Office', 'Remote', 'Laboratory'] },
    { degreeName: 'B.Sc. Biotechnology', shortCode: 'B.Sc. Biotech', category: 'Science', durationYears: 3, requiredStreams: ['PCB', 'PCMB'], requiredSubjects: ['Biology', 'Chemistry'], minPercentageGeneral: 50, entranceExams: ['CUET UG', 'University Entrance'], curriculumHighlights: ['Molecular Biology', 'Genetics', 'Biochemistry', 'Microbiology'], specializations: ['Genomics', 'Bioprocessing'], careerOptions: ['Lab Analyst', 'Clinical Research Associate', 'QC Executive', 'Biotech Associate'], higherEducationOptions: ['M.Sc. Biotech', 'PhD Life Sciences', 'MBA Pharma'], interestTags: ['biology', 'research', 'healthcare', 'laboratory', 'science'], workEnvironments: ['Laboratory', 'Office'] },
    { degreeName: 'MBBS', shortCode: 'MBBS', category: 'Medical_Healthcare', durationYears: 5.5, requiredStreams: ['PCB', 'PCMB'], requiredSubjects: ['Physics', 'Chemistry', 'Biology'], minPercentageGeneral: 50, entranceExams: ['NEET UG (Mandatory)'], regulatoryNote: 'Regulated by National Medical Commission (NMC); requires internship and licensing compliance.', curriculumHighlights: ['Anatomy', 'Physiology', 'Pathology', 'Medicine', 'Surgery'], specializations: ['MD/MS Postgraduation'], careerOptions: ['Medical Officer', 'Clinical Practitioner', 'Hospital Administrator', 'Medical Researcher'], higherEducationOptions: ['MD', 'MS', 'MPH'], interestTags: ['biology', 'medicine', 'healthcare', 'helping people', 'science'], workEnvironments: ['Laboratory', 'Field-based', 'Office'] },
    { degreeName: 'B.Pharm (Bachelor of Pharmacy)', shortCode: 'B.Pharm', category: 'Medical_Healthcare', durationYears: 4, requiredStreams: ['PCB', 'PCMB', 'PCM'], requiredSubjects: ['Physics', 'Chemistry'], minPercentageGeneral: 50, entranceExams: ['State Pharmacy CET', 'CUET', 'University Exams'], regulatoryNote: 'Regulated by Pharmacy Council of India (PCI) for registered pharmacist licensing.', curriculumHighlights: ['Pharmacology', 'Medicinal Chemistry', 'Pharmaceutics', 'Quality Assurance'], specializations: ['Clinical Pharmacy', 'Drug Regulatory Affairs'], careerOptions: ['Pharmacist', 'Regulatory Affairs Officer', 'QA/QC Analyst', 'Clinical Research Associate'], higherEducationOptions: ['M.Pharm', 'Pharm.D', 'MBA Pharma'], interestTags: ['chemistry', 'biology', 'healthcare', 'research'], workEnvironments: ['Laboratory', 'Industrial', 'Office'] },
    { degreeName: 'B.Sc. Nursing / Physiotherapy (BPT)', shortCode: 'B.Sc. Nursing', category: 'Medical_Healthcare', durationYears: 4, requiredStreams: ['PCB', 'PCMB'], requiredSubjects: ['Physics', 'Chemistry', 'Biology'], minPercentageGeneral: 45, entranceExams: ['NEET UG (some institutions)', 'State Nursing/Allied Health Counselling'], regulatoryNote: 'Requires state/national council registration to practice clinically.', curriculumHighlights: ['Clinical Care', 'Anatomy', 'Rehabilitation', 'Community Health'], specializations: ['Critical Care', 'Sports Physiotherapy'], careerOptions: ['Registered Nurse', 'Clinical Physiotherapist', 'Rehabilitation Specialist'], higherEducationOptions: ['M.Sc. Nursing', 'MPT', 'Hospital Management'], interestTags: ['healthcare', 'biology', 'helping people', 'social impact'], workEnvironments: ['Field-based', 'Laboratory'] },
    { degreeName: 'B.Com (Honours / Accounting & Finance)', shortCode: 'B.Com', category: 'Commerce_Management', durationYears: 3, requiredStreams: ['Commerce_Math', 'Commerce_NoMath', 'PCM', 'Arts_Humanities'], requiredSubjects: ['Accountancy'], minPercentageGeneral: 50, entranceExams: ['CUET UG', 'Merit-based Admission'], curriculumHighlights: ['Financial Accounting', 'Taxation', 'Corporate Law', 'Auditing'], specializations: ['Finance', 'Accounting', 'Banking'], careerOptions: ['Accountant', 'Tax Analyst', 'Audit Associate', 'Banking Officer', 'Financial Analyst'], higherEducationOptions: ['CA', 'CMA', 'CS', 'M.Com', 'MBA Finance'], interestTags: ['finance', 'accounting', 'business', 'economics', 'numbers'], workEnvironments: ['Office', 'Hybrid'] },
    { degreeName: 'BBA (Bachelor of Business Administration)', shortCode: 'BBA', category: 'Commerce_Management', durationYears: 3, requiredStreams: ['any'], requiredSubjects: [], minPercentageGeneral: 50, entranceExams: ['CUET UG', 'IPMAT (IIMs)', 'SET / Christ / University Tests'], curriculumHighlights: ['Marketing', 'Finance', 'Operations', 'HR', 'Strategy'], specializations: ['Business Analytics', 'Marketing', 'Finance', 'Operations'], careerOptions: ['Business Analyst', 'Marketing Associate', 'Operations Executive', 'HR Coordinator', 'Entrepreneur'], higherEducationOptions: ['MBA', 'PGDM', 'MIM'], interestTags: ['business', 'leadership', 'management', 'communication', 'entrepreneurship'], workEnvironments: ['Office', 'Hybrid', 'Remote'] },
    { degreeName: 'BA Economics', shortCode: 'BA Econ', category: 'Arts_Humanities', durationYears: 3, requiredStreams: ['any'], requiredSubjects: [], recommendedSubjects: ['Mathematics', 'Economics'], minPercentageGeneral: 50, entranceExams: ['CUET UG', 'Merit-based Admission'], curriculumHighlights: ['Microeconomics', 'Macroeconomics', 'Econometrics', 'Public Policy'], specializations: ['Econometrics', 'Development Economics'], careerOptions: ['Economic Analyst', 'Policy Researcher', 'Financial Analyst', 'Civil Services Pathway'], higherEducationOptions: ['MA Economics', 'MBA', 'Public Policy'], interestTags: ['economics', 'policy', 'mathematics', 'research', 'business'], workEnvironments: ['Office', 'Hybrid', 'Remote'] },
    { degreeName: 'BA Psychology', shortCode: 'BA Psych', category: 'Arts_Humanities', durationYears: 3, requiredStreams: ['any'], requiredSubjects: [], minPercentageGeneral: 45, entranceExams: ['CUET UG', 'University Merit/Entrance'], curriculumHighlights: ['Cognitive Psychology', 'Developmental Psychology', 'Research Methods', 'Social Psychology'], specializations: ['Organizational Psychology', 'Counselling Foundations'], careerOptions: ['HR Specialist', 'UX Researcher', 'Behavioural Analyst', 'School Counsellor (with PG)'], higherEducationOptions: ['MA/M.Sc. Psychology', 'M.Phil (RCI-regulated where required)'], interestTags: ['psychology', 'people', 'communication', 'research', 'social impact'], workEnvironments: ['Office', 'Hybrid'] },
    { degreeName: 'BA LLB (5-Year Integrated Law)', shortCode: 'BA LLB', category: 'Law', durationYears: 5, requiredStreams: ['any'], requiredSubjects: [], minPercentageGeneral: 45, entranceExams: ['CLAT UG', 'AILET', 'SLAT', 'State Law CET'], regulatoryNote: 'Practice as an advocate requires Bar Council of India (BCI) enrollment & AIBE.', curriculumHighlights: ['Constitutional Law', 'Contracts', 'Corporate Law', 'Criminal Law', 'IPR'], specializations: ['Corporate Law', 'IP Law', 'Litigation', 'Tech Law'], careerOptions: ['Corporate Counsel', 'Litigation Lawyer', 'Legal Analyst', 'Policy Advisor'], higherEducationOptions: ['LLM', 'Judicial Services', 'Civil Services'], interestTags: ['law', 'debate', 'writing', 'policy', 'logic', 'leadership'], workEnvironments: ['Office', 'Hybrid'] },
    { degreeName: 'B.Des (Product / UX / Communication Design)', shortCode: 'B.Des', category: 'Design_Creative', durationYears: 4, requiredStreams: ['any'], requiredSubjects: [], minPercentageGeneral: 50, entranceExams: ['UCEED', 'NID DAT', 'NIFT (for fashion)'], curriculumHighlights: ['Design Thinking', 'Typography', 'Prototyping', 'Interaction Design', 'User Research'], specializations: ['UX/UI Design', 'Product Design', 'Animation', 'Graphic Design'], careerOptions: ['UX/UI Designer', 'Product Designer', 'Visual Designer', 'Design Researcher'], higherEducationOptions: ['M.Des', 'Design Management'], interestTags: ['design', 'creative', 'art', 'visual', 'technology', 'problem solving'], workEnvironments: ['Office', 'Hybrid', 'Remote'] },
    { degreeName: 'B.Voc (Software / Mechatronics / Healthcare Tech)', shortCode: 'B.Voc', category: 'Vocational', durationYears: 3, requiredStreams: ['any'], requiredSubjects: [], minPercentageGeneral: 45, entranceExams: ['CUET / Direct Institution Counselling'], curriculumHighlights: ['Industry Apprenticeship', 'Applied Lab Work', 'NSQF Certified Skill Modules'], specializations: ['Manufacturing Tech', 'Software Dev', 'Medical Lab Tech'], careerOptions: ['Technician Lead', 'Junior Developer', 'Service Engineer', 'Lab Technologist'], higherEducationOptions: ['M.Voc', 'Lateral Engineering Entry'], interestTags: ['hands-on', 'practical', 'technical', 'vocational'], workEnvironments: ['Industrial', 'Laboratory', 'Field-based'] },
  ];

  for (const d of degreeSeeds) {
    await db.insert(degreePrograms).values(d).onConflictDoNothing({ target: degreePrograms.degreeName });
  }

  // 8. Reference Institutions (clearly marked reference directory)
  const existingInst = await db.select().from(institutions).limit(1);
  if (existingInst.length === 0) {
    await db.insert(institutions).values([
      { name: 'Indian Institute of Technology Madras', institutionType: 'university', state: 'Tamil Nadu', country: 'India', accreditation: 'Institute of National Importance', affiliation: 'Autonomous (MoE)', website: 'https://www.iitm.ac.in', departments: ['Mechanical Engineering', 'Computer Science', 'Aerospace Engineering', 'Electrical Engineering'], courses: ['B.Tech', 'M.Tech', 'BS Data Science'], academicBatches: ['2024', '2025', '2026'], isPartnerVerified: true, lastVerifiedDate: '2026-12' },
      { name: 'Anna University (CEG Campus)', institutionType: 'university', state: 'Tamil Nadu', country: 'India', accreditation: 'NAAC A++ (verify current cycle)', affiliation: 'State University', website: 'https://www.annauniv.edu', departments: ['Mechanical Engineering', 'CSE', 'ECE', 'Civil'], courses: ['B.E.', 'M.E.', 'MCA'], academicBatches: ['2024', '2025', '2026'], isPartnerVerified: true, lastVerifiedDate: '2026-12' },
      { name: 'National Institute of Technology Tiruchirappalli', institutionType: 'university', state: 'Tamil Nadu', country: 'India', accreditation: 'Institute of National Importance', affiliation: 'Autonomous (MoE)', website: 'https://www.nitt.edu', departments: ['Mechanical Engineering', 'Computer Science', 'ECE', 'Production'], courses: ['B.Tech', 'M.Tech', 'MBA'], academicBatches: ['2024', '2025', '2026'], isPartnerVerified: true, lastVerifiedDate: '2026-12' },
      { name: 'PSG College of Technology', institutionType: 'college', state: 'Tamil Nadu', country: 'India', accreditation: 'Autonomous Affiliated', affiliation: 'Anna University', website: 'https://www.psgtech.edu', departments: ['Mechanical', 'CSE', 'Robotics', 'Automobile'], courses: ['B.E.', 'B.Tech', 'M.E.'], academicBatches: ['2024', '2025', '2026'], isPartnerVerified: true, lastVerifiedDate: '2026-12' },
      { name: 'National Law School of India University', institutionType: 'university', state: 'Karnataka', country: 'India', accreditation: 'BCI Recognized', affiliation: 'Autonomous', website: 'https://www.nls.ac.in', departments: ['Constitutional Law', 'Corporate Law'], courses: ['BA LLB (Hons)', 'LLM'], academicBatches: ['2024', '2025', '2026'], isPartnerVerified: true, lastVerifiedDate: '2026-12' },
      { name: 'Sri Ramachandra Institute of Higher Education', institutionType: 'university', state: 'Tamil Nadu', country: 'India', accreditation: 'Deemed University', affiliation: 'UGC / NMC', website: 'https://www.sriramachandra.edu.in', departments: ['MBBS', 'Allied Health', 'Physiotherapy', 'Pharmacy'], courses: ['MBBS', 'B.Pharm', 'BPT'], academicBatches: ['2024', '2025', '2026'], isPartnerVerified: true, lastVerifiedDate: '2026-12' },
    ]);
  }

  // 9. Learning Resources
  const existingRes = await db.select().from(learningResources).limit(1);
  if (existingRes.length === 0) {
    await db.insert(learningResources).values([
      { title: 'NPTEL Heat Transfer Fundamentals', category: 'Knowledge', specialization: 'Mechanical Engineering', provider: 'NPTEL / IIT Madras', url: 'https://nptel.ac.in', languageCode: 'en', difficulty: 'intermediate', durationHours: 40, description: 'Structured undergraduate lectures with graded assignments.' },
      { title: 'SWAYAM Engineering Mechanics (Multilingual Subtitles)', category: 'Knowledge', specialization: 'Mechanical Engineering', provider: 'SWAYAM', url: 'https://swayam.gov.in', languageCode: 'ta', difficulty: 'fundamental', durationHours: 36, description: 'Free national portal course with regional language transcript support.' },
      { title: 'SQL for Data Analytics & Engineering', category: 'Technical Skill', specialization: 'General', provider: 'PostgreSQL Docs / Interactive', url: 'https://www.postgresql.org/docs/', languageCode: 'en', difficulty: 'fundamental', durationHours: 24, description: 'Hands-on queries, joins, indexing, and aggregations.' },
      { title: 'ANSYS Structural FEA Convergence Workshop', category: 'Practical Project', specialization: 'Mechanical Engineering', provider: 'ANSYS Innovation Courses', url: 'https://innovationspace.ansys.com', languageCode: 'en', difficulty: 'intermediate', durationHours: 18, description: 'Mesh refinement, contact setup, and validation best practices.' },
      { title: 'Python for Scientific & Engineering Analysis', category: 'Technical Skill', specialization: 'General', provider: 'MIT OpenCourseWare', url: 'https://ocw.mit.edu', languageCode: 'en', difficulty: 'fundamental', durationHours: 30, description: 'NumPy, Pandas, plotting, and numerical modeling.' },
    ]);
  }

  // 10. Sample Demo Candidate Account (clearly flagged isDemo=true, read-only public preview + cloneable)
  const existingDemo = await db.select().from(users).where(eq(users.uid, 'demo-candidate-aarav')).limit(1);
  if (existingDemo.length === 0) {
    const [demoUser] = await db
      .insert(users)
      .values({
        uid: 'demo-candidate-aarav',
        email: 'demo.aarav@careeriq.example',
        fullName: 'Aarav Krishnan (Sample Profile)',
        role: 'student_candidate',
        institutionName: 'Anna University (CEG Campus)',
        department: 'Mechanical Engineering',
        preferredLanguage: 'en',
        consentGiven: true,
        consentAt: new Date(),
        isDemo: true,
      })
      .returning();

    await db.insert(candidateProfiles).values({
      userId: demoUser.id,
      age: 22,
      gender: 'Prefer not to specify',
      country: 'India',
      location: 'Chennai, Tamil Nadu',
      phone: '+91-XXXXXXXXXX',
      employmentStatus: 'fresher',
      careerStage: 'graduate',
      languagesKnown: ['English', 'Tamil'],
      preferredLocations: ['Chennai', 'Bengaluru', 'Pune'],
      certifications: ['CSWA SolidWorks Associate', 'NPTEL Heat Transfer Elite'],
      labExperience: 'Thermal engineering lab, CNC machining lab, metrology calibration.',
      internships: '6-week summer intern at a precision automotive component supplier in Sriperumbudur.',
      projectsSummary: [
        {
          title: 'EV Battery Cold-Plate Thermal Simulation',
          description: 'Designed a serpentine cooling plate in SolidWorks and evaluated pressure drop and peak cell temperatures using ANSYS.',
          technologies: ['SolidWorks', 'ANSYS FEA', 'Heat Transfer'],
        },
        {
          title: 'Bearing Vibration Monitoring Dashboard',
          description: 'Logged FFT vibration trends in Python and plotted threshold alerts for predictive maintenance.',
          technologies: ['Python', 'SQL', 'Excel Advanced'],
        },
      ],
      bio: 'Sample mechanical engineering graduate profile demonstrating a complete CareerIQ assessment cycle from personality to job compatibility and roadmap.',
      avatarUrl: '/src/assets/images/avatar_demo_candidate_1798709174077.jpg',
    });

    await db.insert(educationDetails).values({
      userId: demoUser.id,
      qualification: 'B.E./B.Tech',
      institution: 'College of Engineering Guindy',
      university: 'Anna University',
      specialization: 'Mechanical Engineering',
      graduationYear: 2025,
      scoreType: 'CGPA',
      scoreValue: '8.3',
      subjects: ['Thermodynamics', 'Strength of Materials', 'Fluid Mechanics', 'Heat Transfer', 'CAD/CAM', 'Manufacturing Technology'],
      isPrimary: true,
    });

    await db.insert(workExperience).values({
      userId: demoUser.id,
      company: 'Precision Auto Components (Sample Internship)',
      roleTitle: 'Engineering Intern',
      domain: 'Automotive Manufacturing',
      startDate: '2024-05-01',
      endDate: '2024-07-15',
      isCurrent: false,
      description: 'Assisted quality engineering team with GD&T inspection reports and fixture redesign checks.',
      achievements: 'Reduced manual inspection logging time during pilot study.',
      skillsUsed: ['SolidWorks', 'GD&T', 'Excel Advanced'],
    });

    await db.insert(class12Profiles).values({
      userId: demoUser.id,
      educationBoard: 'Tamil Nadu State Board',
      country: 'India',
      state: 'Tamil Nadu',
      completionStatus: 'completed',
      stream: 'PCM',
      overallPercentage: 89.5,
      subjectMarks: { Mathematics: 92, Physics: 88, Chemistry: 86, 'Computer Science': 94, English: 87 },
      entranceExams: [{ name: 'TNEA Counselling', status: 'completed', scoreOrPercentile: 'Cutoff 188.5' }],
      favouriteSubjects: ['Physics', 'Mathematics', 'Design'],
      curiosityAreas: ['Automotive', 'Aerospace', 'Simulation', 'Coding'],
      preferredCollegeLocations: ['Chennai', 'Coimbatore', 'Bengaluru'],
      preferredStudyLanguage: 'English',
      budgetPreference: 'government_low',
      preferredLearningStyle: 'hands_on_practical',
      longTermAmbition: 'Design Engineer or EV Thermal Systems Specialist',
    });

    // Demo Skills
    await db.insert(candidateSkills).values([
      { userId: demoUser.id, skillName: 'SolidWorks', category: 'domain_tool', selfReportedLevel: 85, assessedLevel: 82, evidenceNotes: 'CSWA certified + EV cooling plate CAD model.', assessmentSource: 'project_demonstrated', verified: true },
      { userId: demoUser.id, skillName: 'ANSYS FEA', category: 'domain_tool', selfReportedLevel: 72, assessedLevel: 68, evidenceNotes: 'Thermal simulation project completed.', assessmentSource: 'project_demonstrated', verified: true },
      { userId: demoUser.id, skillName: 'AutoCAD', category: 'domain_tool', selfReportedLevel: 78, assessedLevel: 75, evidenceNotes: 'Drafting coursework and internship drawings.', assessmentSource: 'knowledge_verified', verified: true },
      { userId: demoUser.id, skillName: 'GD&T', category: 'technical', selfReportedLevel: 65, assessedLevel: 58, evidenceNotes: 'Basic tolerance interpretation during internship.', assessmentSource: 'knowledge_verified', verified: false },
      { userId: demoUser.id, skillName: 'Python', category: 'technical', selfReportedLevel: 68, assessedLevel: 64, evidenceNotes: 'Used for FFT signal plotting.', assessmentSource: 'project_demonstrated', verified: true },
      { userId: demoUser.id, skillName: 'SQL', category: 'technical', selfReportedLevel: 55, assessedLevel: null, evidenceNotes: 'Self-declared introductory knowledge.', assessmentSource: 'self_declared', verified: false },
      { userId: demoUser.id, skillName: 'MATLAB / Simulink', category: 'domain_tool', selfReportedLevel: 60, assessedLevel: null, evidenceNotes: 'Self-declared coursework exposure.', assessmentSource: 'self_declared', verified: false },
      { userId: demoUser.id, skillName: 'Excel Advanced', category: 'domain_tool', selfReportedLevel: 80, assessedLevel: 78, evidenceNotes: 'Pivot tables and SPC charts.', assessmentSource: 'project_demonstrated', verified: true },
      { userId: demoUser.id, skillName: 'Communication', category: 'soft', selfReportedLevel: 76, assessedLevel: 74, evidenceNotes: 'Final year presentation feedback.', assessmentSource: 'knowledge_verified', verified: true },
      { userId: demoUser.id, skillName: 'Team Collaboration', category: 'soft', selfReportedLevel: 82, assessedLevel: null, evidenceNotes: 'Group capstone project.', assessmentSource: 'self_declared', verified: false },
    ]);

    // Demo Career Preferences
    await db.insert(careerPreferences).values({
      userId: demoUser.id,
      industryPreferences: ['Core Engineering', 'Automotive', 'Aerospace', 'Manufacturing'],
      rolePreferences: ['Design Engineer', 'Technical Engineer', 'Data Analyst', 'Research Engineer'],
      workEnvironments: ['Office', 'Hybrid', 'Laboratory'],
      careerPrioritiesRanked: ['Learning opportunities', 'Career growth', 'Salary', 'Innovation', 'Work-life balance', 'Job security'],
      relocate: true,
      travel: true,
      higherEducation: true,
      learnNewTech: true,
      workingHours: 'standard',
      salaryExpectationMin: 500000,
      salaryExpectationMax: 900000,
      companySize: 'any',
      sectorPreference: 'both',
      notes: 'Interested in EV thermal & simulation engineering, open to data analytics roles that bridge mechanical systems.',
    });

    // Demo Personality Responses
    const allPQs = await db.select().from(personalityQuestions);
    const demoScoreMap: Record<string, number> = {
      PQ01: 4, PQ02: 2, PQ03: 5, PQ04: 2, PQ05: 3, PQ06: 3, PQ07: 4, PQ08: 4,
      PQ09: 4, PQ10: 4, PQ11: 4, PQ12: 5, PQ13: 4, PQ14: 4, PQ15: 5, PQ16: 5,
      PQ17: 5, PQ18: 4, PQ19: 4, PQ20: 4, PQ21: 4, PQ22: 4, PQ23: 4, PQ24: 4,
    };
    for (const q of allPQs) {
      const score = demoScoreMap[q.questionCode] ?? 4;
      await db.insert(personalityResponses).values({
        userId: demoUser.id,
        questionId: q.id,
        languageUsed: 'en',
        responseValue: String(score),
        scoreNumeric: score,
      });
    }

    // Demo Aptitude Responses
    const allAQs = await db.select().from(aptitudeQuestions);
    for (let i = 0; i < allAQs.length; i++) {
      const q = allAQs[i];
      const isCorrect = i % 5 !== 4; // 80% accuracy realistically
      await db.insert(aptitudeResponses).values({
        userId: demoUser.id,
        questionId: q.id,
        languageUsed: 'en',
        selectedAnswer: isCorrect ? q.correctAnswer : q.options.find((o) => o !== q.correctAnswer) || q.correctAnswer,
        isCorrect,
        score: isCorrect ? 10 : 0,
        timeSpentSec: 38 + (i % 4) * 12,
      });
    }

    // Demo Knowledge Responses (Mechanical)
    const mechQs = await db.select().from(knowledgeQuestions);
    const filteredMech = mechQs.filter((q) => q.specialization === 'Mechanical Engineering');
    for (let i = 0; i < filteredMech.length; i++) {
      const q = filteredMech[i];
      const score = q.difficulty === 'fundamental' ? 10 : q.difficulty === 'intermediate' ? 8 : q.difficulty === 'practical' ? 7.5 : 6.5;
      await db.insert(knowledgeResponses).values({
        userId: demoUser.id,
        questionId: q.id,
        languageUsed: 'en',
        submittedAnswer:
          q.format === 'mcq'
            ? score >= 7
              ? (q.correctAnswer ?? '')
              : ((q.options ?? [])[0] ?? '')
            : 'Explained convective resistance and local mesh refinement with convergence verification.',
        score,
        maxScore: q.maxScore,
        isCorrect: score >= 7,
        difficultyAtAttempt: q.difficulty,
        evaluatedBy: q.format === 'mcq' ? 'auto' : 'ai_rubric',
        aiFeedback: q.format === 'mcq' ? 'Automated objective check.' : 'Strong practical awareness; deepen quantitative boundary-layer justification.',
      });
    }

    // Compute and store Demo Job Compatibility Results deterministically
    const pSum = computePersonalitySummary(allPQs, await db.select().from(personalityResponses).where(eq(personalityResponses.userId, demoUser.id)));
    const aSum = computeAptitudeSummary(allAQs, await db.select().from(aptitudeResponses).where(eq(aptitudeResponses.userId, demoUser.id)));
    const kRows = await db.select().from(knowledgeResponses).where(eq(knowledgeResponses.userId, demoUser.id));
    const kQMap = new Map(mechQs.map((q) => [q.id, q]));
    const kSum = computeKnowledgeSummary(
      kRows.map((kr) => {
        const q = kQMap.get(kr.questionId);
        return {
          score: kr.score,
          maxScore: kr.maxScore,
          difficulty: q?.difficulty ?? 'fundamental',
          subjectArea: q?.subjectArea ?? 'General',
          prerequisiteTopic: q?.prerequisiteTopic,
          isCorrect: kr.isCorrect,
        };
      }),
    );

    const allRoles = await db.select().from(jobRoles);
    const demoSkills = await db.select().from(candidateSkills).where(eq(candidateSkills.userId, demoUser.id));
    const demoExps = await db.select().from(workExperience).where(eq(workExperience.userId, demoUser.id));
    const demoEdus = await db.select().from(educationDetails).where(eq(educationDetails.userId, demoUser.id));
    const demoPref = (await db.select().from(careerPreferences).where(eq(careerPreferences.userId, demoUser.id)))[0] ?? null;

    for (const role of allRoles) {
      const res = computeJobCompatibility(
        {
          educations: demoEdus,
          knowledgeOverall: kSum.overallScore,
          knowledgeBySubject: kSum.subjectBreakdown,
          skills: demoSkills,
          aptitudeOverall: aSum.overallScore,
          aptitudeByDomain: aSum.domains,
          personalityDims: pSum.dimensions,
          preferences: demoPref
            ? {
                industryPreferences: demoPref.industryPreferences ?? [],
                rolePreferences: demoPref.rolePreferences ?? [],
                workEnvironments: demoPref.workEnvironments ?? [],
                sectorPreference: demoPref.sectorPreference ?? 'both',
              }
            : null,
          yearsExperience: estimateYearsExperience(demoExps),
          hasExperienceRecords: demoExps.length > 0,
        },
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
        DEFAULT_JOB_WEIGHTS,
      );

      await db.insert(jobCompatibilityResults).values({
        userId: demoUser.id,
        jobRoleId: role.id,
        ...res,
      });
    }

    // Demo Career Recommendations
    await db.insert(careerRecommendations).values([
      { userId: demoUser.id, pathTier: 'immediate', jobTitle: 'Mechanical Design Engineer', suitabilityReason: 'Strong B.E. Mechanical foundation, verified SolidWorks/AutoCAD evidence, and high conscientiousness align well with entry-level design workflows.', strengths: ['SolidWorks & CAD', 'Thermodynamics Fundamentals', 'Structured Problem Solving'], knowledgeGaps: ['Applied GD&T stack-up tolerances'], requiredCertifications: ['CSWP SolidWorks Professional'], recommendedCourses: ['ASME GD&T Fundamentals'], skillsToDevelop: ['Tolerance Analysis', 'DFMA'], suggestedProjects: ['Sheet-metal enclosure with complete GD&T drawing package'], preparationDuration: '0–4 weeks', careerProgression: ['GET Design', 'Design Engineer', 'Senior Design Engineer'], targetEmployers: ['Automotive Tier-1 suppliers', 'Industrial Equipment OEMs'], isAiGenerated: true },
      { userId: demoUser.id, pathTier: 'short_term', jobTitle: 'CAD/CAE Simulation Analyst', suitabilityReason: 'Direct overlap with EV cold-plate ANSYS simulation project and strong quantitative aptitude.', strengths: ['ANSYS FEA Project', 'Quantitative Reasoning'], knowledgeGaps: ['Mesh convergence automation', 'Nonlinear material models'], requiredCertifications: ['ANSYS Certified Associate'], recommendedCourses: ['ANSYS Innovation Thermal & Structural'], skillsToDevelop: ['CATIA', 'MATLAB / Simulink'], suggestedProjects: ['Full mesh-independent bracket optimization with hand-calc validation'], preparationDuration: '3–5 months', careerProgression: ['CAE Trainee', 'FEA Analyst', 'Lead Simulation Engineer'], targetEmployers: ['Aerospace engineering centers', 'EV R&D units'], isAiGenerated: true },
      { userId: demoUser.id, pathTier: 'long_term', jobTitle: 'Thermal Systems Engineer', suitabilityReason: 'Matches stated ambition in EV battery thermal systems once deeper CFD and experimental validation experience is built.', strengths: ['Thermodynamics', 'Curiosity', 'Python basics'], knowledgeGaps: ['Transient conjugate heat transfer', 'Battery thermal runaway modeling'], requiredCertifications: ['CFD Specialization'], recommendedCourses: ['NPTEL Advanced Heat Transfer & CFD'], skillsToDevelop: ['Simulink Thermal Blocks', 'Python Post-processing'], suggestedProjects: ['2D transient battery module cooling simulation'], preparationDuration: '12–24 months', careerProgression: ['Thermal Engineer', 'EV Thermal Systems Lead'], targetEmployers: ['EV OEMs', 'Clean Energy R&D'], isAiGenerated: true },
      { userId: demoUser.id, pathTier: 'alternative', jobTitle: 'Data Analyst (Engineering & Operations)', suitabilityReason: 'Strong quantitative aptitude and existing Python/Excel foundation make industrial analytics a realistic alternative path.', strengths: ['Quantitative Aptitude', 'Excel Advanced', 'Python'], knowledgeGaps: ['SQL joins & window functions', 'Power BI / Tableau'], requiredCertifications: ['Google Data Analytics Certificate'], recommendedCourses: ['SQL for Analytics'], skillsToDevelop: ['SQL', 'Power BI'], suggestedProjects: ['Manufacturing defect Pareto & OEE analytics dashboard'], preparationDuration: '3–4 months', careerProgression: ['Junior Analyst', 'Operations Data Analyst', 'Analytics Manager'], targetEmployers: ['Manufacturing tech firms', 'Supply chain enterprises'], isAiGenerated: true },
    ]);

    // Demo 7-Phase Roadmap
    await db.insert(learningRoadmaps).values([
      { userId: demoUser.id, targetRoleTitle: 'CAD/CAE Simulation Analyst', phaseNumber: 1, phaseTitle: 'Phase 1: Foundation Improvement', objective: 'Close prerequisite gaps in GD&T, stress concentrations, and analytical hand-calculations.', durationWeeks: 3, weeklyObjectives: ['Revise bending, torsion, and von Mises criteria', 'Practice GD&T tolerance stack-up worksheets'], dailyActivities: ['45 min textbook problem solving', '20 min flashcard review of formulas'], resources: [{ title: 'NPTEL Strength of Materials', type: 'Course', provider: 'NPTEL' }], assignments: ['Solve 10 beam & bracket stress concentration problems by hand'], assessmentTests: ['Diagnostic SOM & GD&T Quiz'], projectMilestones: ['Documented hand-calc validation notebook'] },
      { userId: demoUser.id, targetRoleTitle: 'CAD/CAE Simulation Analyst', phaseNumber: 2, phaseTitle: 'Phase 2: Domain Knowledge Development', objective: 'Deepen heat transfer, CFD, and finite element theory.', durationWeeks: 4, weeklyObjectives: ['Study mesh quality metrics (skewness, aspect ratio)', 'Review gas vs. liquid convection mechanisms'], dailyActivities: ['1 hr conceptual video + worked derivation', '30 min technical note summary'], resources: [{ title: 'NPTEL Heat Transfer', type: 'Course', provider: 'NPTEL / IIT Madras' }], assignments: ['Write a 1-page mesh independence protocol'], assessmentTests: ['Intermediate FEA & Thermal Quiz'], projectMilestones: ['Published study brief on fin efficiency'] },
      { userId: demoUser.id, targetRoleTitle: 'CAD/CAE Simulation Analyst', phaseNumber: 3, phaseTitle: 'Phase 3: Technical Skill Development', objective: 'Build fluency in ANSYS Workbench, CATIA/SolidWorks surfacing, and Python scripting.', durationWeeks: 5, weeklyObjectives: ['Automate post-processing plots in Python', 'Run modal & thermal-structural coupled setups'], dailyActivities: ['60 min CAD/CAE lab practice'], resources: [{ title: 'ANSYS Innovation Courses', type: 'Lab', provider: 'ANSYS' }], assignments: ['Re-mesh and compare 3 bracket geometries'], assessmentTests: ['Practical Modeling Check'], projectMilestones: ['Parametric design table in SolidWorks'] },
      { userId: demoUser.id, targetRoleTitle: 'CAD/CAE Simulation Analyst', phaseNumber: 4, phaseTitle: 'Phase 4: Practical Projects', objective: 'Publish a portfolio-grade simulation report with validation data.', durationWeeks: 4, weeklyObjectives: ['Complete EV cold-plate mesh sensitivity study', 'Record assumptions, BCs, and convergence errors'], dailyActivities: ['90 min focused project execution'], resources: [{ title: 'Engineering Technical Report Guide', type: 'Guide', provider: 'CareerIQ' }], assignments: ['Draft a 6-page executive CAE summary PDF'], assessmentTests: ['Peer/Counsellor Portfolio Review'], projectMilestones: ['Portfolio case study published'] },
      { userId: demoUser.id, targetRoleTitle: 'CAD/CAE Simulation Analyst', phaseNumber: 5, phaseTitle: 'Phase 5: Industry Certification', objective: 'Earn one recognized credential verifying CAD/CAE readiness.', durationWeeks: 3, weeklyObjectives: ['Complete CSWP / ANSYS practice exams under timed limits'], dailyActivities: ['45 min timed practice test'], resources: [{ title: 'SolidWorks CSWP Prep', type: 'Cert Prep', provider: 'Dassault' }], assignments: ['Pass 2 full-length mock exams'], assessmentTests: ['Official Certification Attempt'], projectMilestones: ['Verified badge added to CareerIQ'] },
      { userId: demoUser.id, targetRoleTitle: 'CAD/CAE Simulation Analyst', phaseNumber: 6, phaseTitle: 'Phase 6: Interview Preparation', objective: 'Practice explaining trade-offs, validation methods, and boundary conditions clearly.', durationWeeks: 2, weeklyObjectives: ['Rehearse 15 core CAE technical questions', 'Prepare STAR stories from internship'], dailyActivities: ['30 min mock verbal explanation'], resources: [{ title: 'Mechanical Interview Guide', type: 'Guide', provider: 'CareerIQ' }], assignments: ['Record a 3-minute project walkthrough'], assessmentTests: ['Mock Technical Interview'], projectMilestones: ['Refined interview deck'] },
      { userId: demoUser.id, targetRoleTitle: 'CAD/CAE Simulation Analyst', phaseNumber: 7, phaseTitle: 'Phase 7: Employment Readiness', objective: 'Target role-aligned employers with tailored resume and project proofs.', durationWeeks: 2, weeklyObjectives: ['Tailor resume keywords to JD specs', 'Apply systematically to 10 verified roles/week'], dailyActivities: ['45 min outreach & application tracking'], resources: [{ title: 'ATS Resume Checklist', type: 'Checklist', provider: 'CareerIQ' }], assignments: ['Submit 3 tailored portfolio applications'], assessmentTests: ['CareerIQ Reassessment & Delta Check'], projectMilestones: ['First-round technical interviews booked'] },
    ]);
  }
}
