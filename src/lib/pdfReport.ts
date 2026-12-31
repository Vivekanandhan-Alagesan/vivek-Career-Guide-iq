import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { DashboardPayload } from '../types.ts';
import { languageName } from './i18n.ts';

function drawHorizontalBarChart(
  doc: jsPDF,
  title: string,
  items: Array<{ label: string; value: number; color?: [number, number, number] }>,
  x: number,
  y: number,
  width: number,
): number {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(title, x, y);
  let curY = y + 6;
  const labelW = 62;
  const barW = width - labelW - 18;

  for (const item of items.slice(0, 10)) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(51, 65, 85);
    const shortLabel = item.label.length > 34 ? `${item.label.slice(0, 32)}..` : item.label;
    doc.text(shortLabel, x, curY + 3.2);

    doc.setFillColor(241, 245, 249);
    doc.rect(x + labelW, curY, barW, 4.2, 'F');

    const safeVal = Math.min(100, Math.max(0, item.value));
    const col = item.color ?? [30, 58, 138];
    doc.setFillColor(col[0], col[1], col[2]);
    doc.rect(x + labelW, curY, (barW * safeVal) / 100, 4.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(`${safeVal.toFixed(1)}%`, x + labelW + barW + 2.5, curY + 3.3);
    curY += 6.5;
  }
  return curY + 2;
}

function drawRadarChart(
  doc: jsPDF,
  title: string,
  dims: Array<{ dimension: string; score: number }>,
  cx: number,
  cy: number,
  radius: number,
) {
  if (dims.length < 3) return;
  const subset = dims.slice(0, 8);
  const n = subset.length;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(title, cx - radius - 8, cy - radius - 10);

  // Concentric polygons
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.25);
  for (const frac of [0.25, 0.5, 0.75, 1]) {
    const r = radius * frac;
    for (let i = 0; i < n; i++) {
      const a1 = (Math.PI * 2 * i) / n - Math.PI / 2;
      const a2 = (Math.PI * 2 * (i + 1)) / n - Math.PI / 2;
      doc.line(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, cx + Math.cos(a2) * r, cy + Math.sin(a2) * r);
    }
  }

  // Spokes & labels
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(71, 85, 105);
  for (let i = 0; i < n; i++) {
    const a = (Math.PI * 2 * i) / n - Math.PI / 2;
    const ex = cx + Math.cos(a) * radius;
    const ey = cy + Math.sin(a) * radius;
    doc.line(cx, cy, ex, ey);
    const lx = cx + Math.cos(a) * (radius + 6);
    const ly = cy + Math.sin(a) * (radius + 4);
    const label = subset[i].dimension.slice(0, 14);
    doc.text(label, lx, ly, { align: Math.cos(a) > 0.2 ? 'left' : Math.cos(a) < -0.2 ? 'right' : 'center' });
  }

  // Data polygon outline
  doc.setDrawColor(30, 58, 138);
  doc.setLineWidth(0.7);
  for (let i = 0; i < n; i++) {
    const a1 = (Math.PI * 2 * i) / n - Math.PI / 2;
    const a2 = (Math.PI * 2 * ((i + 1) % n)) / n - Math.PI / 2;
    const r1 = (Math.min(100, Math.max(0, subset[i].score)) / 100) * radius;
    const r2 = (Math.min(100, Math.max(0, subset[(i + 1) % n].score)) / 100) * radius;
    doc.line(cx + Math.cos(a1) * r1, cy + Math.sin(a1) * r1, cx + Math.cos(a2) * r2, cy + Math.sin(a2) * r2);
  }
}

export function exportCareerPdfReport(dashboard: DashboardPayload, languageCode: string) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const margin = 15;
  const contentW = pageW - margin * 2;
  const dateStr = new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' });

  // Cover Header Band
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageW, 38, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('CareerIQ', margin, 17);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(203, 213, 225);
  doc.text('Comprehensive AI Career Intelligence & Guidance Report', margin, 25);
  doc.setFontSize(8.5);
  doc.text(`Assessment Date: ${dateStr}  |  Preferred Language: ${languageName(languageCode)}  |  Scoring Model: v1.0-transparent`, margin, 32);

  let y = 47;

  // 1. Candidate Profile Summary
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('1. Candidate Profile Summary', margin, y);
  y += 4;

  const primaryEdu = dashboard.educations[0];
  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 58, 138] },
    body: [
      ['Full Name', dashboard.user.fullName || 'Not provided', 'Email', dashboard.user.email],
      ['Location', dashboard.profile?.location || 'Not provided', 'Career Stage', dashboard.profile?.careerStage || 'Student'],
      ['Primary Education', primaryEdu ? `${primaryEdu.qualification} – ${primaryEdu.specialization}` : 'Not provided', 'Score', primaryEdu?.scoreValue ? `${primaryEdu.scoreValue} (${primaryEdu.scoreType})` : 'Not provided'],
      ['Assessment Completion', `${dashboard.completionPercentage}%`, 'Languages', (dashboard.profile?.languagesKnown || ['English']).join(', ')],
    ],
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

  // 2. Subject Knowledge Depth Analysis
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('2. Educational & Subject Knowledge Depth Analysis', margin, y);
  y += 5;

  const k = dashboard.knowledgeSummary;
  const kBars = [
    { label: 'Fundamentals', value: k.fundamentals ?? 0 },
    { label: 'Intermediate Knowledge', value: k.intermediate ?? 0 },
    { label: 'Advanced Knowledge', value: k.advanced ?? 0 },
    { label: 'Practical Application', value: k.practical ?? 0 },
    { label: 'Analytical Ability', value: k.analytical ?? 0 },
    { label: 'Domain Expertise', value: k.domainExpertise ?? 0 },
  ];
  y = drawHorizontalBarChart(doc, `Overall Knowledge Score: ${k.overallScore !== null ? `${k.overallScore}%` : 'Unassessed'} (${k.totalAttempts} attempts)`, kBars, margin, y, contentW);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Strong Subjects: ${k.strongSubjects.join(', ') || 'None recorded yet'}`, margin, y + 2);
  doc.text(`Weak / Gap Subjects: ${k.weakSubjects.join(', ') || 'None identified'}`, margin, y + 6.5);
  doc.text(`Missing Foundations: ${k.missingFoundations.join(', ') || 'None flagged'}`, margin, y + 11);
  y += 18;

  // 3. Personality Radar + Aptitude Summary
  if (y > 205) {
    doc.addPage();
    y = 18;
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('3. Personality, Behavioural & Aptitude Profile', margin, y);
  y += 6;

  drawRadarChart(doc, 'Personality & Work-Style Dimensions (Non-Clinical)', dashboard.personalitySummary.dimensions, margin + 42, y + 34, 24);

  const aptItems = dashboard.aptitudeSummary.domains.map((d) => ({
    label: d.domain.replace(/_/g, ' '),
    value: d.score,
    color: [15, 118, 110] as [number, number, number],
  }));
  if (aptItems.length > 0) {
    drawHorizontalBarChart(doc, `Aptitude (${dashboard.aptitudeSummary.overallScore ?? 0}%)`, aptItems, margin + 92, y + 4, contentW - 92);
  }
  y += 72;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(71, 85, 105);
  doc.text(`Consistency Check: ${dashboard.personalitySummary.consistencyStatus}. Personality traits are advisory and never used to reject candidates.`, margin, y);
  y += 8;

  // 4. Skills Table (Self-Reported vs Assessed)
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('4. Technical & Soft Skills Assessment', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: [30, 58, 138] },
    head: [['Skill', 'Category', 'Self-Reported', 'Assessed', 'Evidence Source']],
    body: dashboard.skills.slice(0, 14).map((s) => [
      s.skillName,
      s.category,
      `${s.selfReportedLevel}%`,
      s.assessedLevel !== null ? `${s.assessedLevel}%` : 'Unassessed',
      s.assessmentSource.replace(/_/g, ' '),
    ]),
  });

  // Page 2: Top 10 Job Compatibility
  doc.addPage();
  y = 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('5. Top 10 Job Role Compatibility Comparison', margin, y);
  y += 6;

  const top10 = dashboard.compatibility.slice(0, 10);
  y = drawHorizontalBarChart(
    doc,
    'Weighted Job Compatibility Score (Missing dimensions excluded from denominator)',
    top10.map((c) => ({
      label: c.jobTitle,
      value: c.overallScore,
      color: c.overallScore >= 80 ? [21, 128, 61] : c.overallScore >= 70 ? [30, 58, 138] : [180, 83, 9],
    })),
    margin,
    y,
    contentW,
  );
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'grid',
    styles: { fontSize: 7.5, cellPadding: 2 },
    headStyles: { fillColor: [15, 23, 42] },
    head: [['Role', 'Industry', 'Overall', 'Band', 'Qual', 'Know.', 'Skills', 'Apt.', 'Coverage']],
    body: top10.map((c) => [
      c.jobTitle,
      c.industry,
      `${c.overallScore.toFixed(1)}%`,
      c.classification,
      c.qualificationScore !== null ? `${c.qualificationScore.toFixed(0)}%` : '—',
      c.knowledgeScore !== null ? `${c.knowledgeScore.toFixed(0)}%` : '—',
      c.skillsScore !== null ? `${c.skillsScore.toFixed(0)}%` : '—',
      c.aptitudeScore !== null ? `${c.aptitudeScore.toFixed(0)}%` : '—',
      `${c.measuredCoveragePct.toFixed(0)}%`,
    ]),
  });
  y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9;

  // 6. Career Recommendations
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('6. Recommended Career Paths (Immediate, Short-Term, Long-Term & Alternative)', margin, y);
  y += 3;

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: 'striped',
    styles: { fontSize: 7.8, cellPadding: 2.2 },
    headStyles: { fillColor: [30, 58, 138] },
    head: [['Horizon', 'Role Title', 'Prep Window', 'Key Suitability Reason', 'Certifications / Gaps']],
    body: dashboard.recommendations.map((r) => [
      r.pathTier.replace(/_/g, ' '),
      r.jobTitle,
      r.preparationDuration || '—',
      r.suitabilityReason,
      [...(r.requiredCertifications || []).slice(0, 2), ...(r.knowledgeGaps || []).slice(0, 2)].join('; ') || '—',
    ]),
  });

  // Page 3: Roadmap + Methodology & Ethics
  doc.addPage();
  y = 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text('7. Personalized Development Roadmap', margin, y);
  y += 3;

  if (dashboard.roadmaps.length > 0) {
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'grid',
      styles: { fontSize: 8, cellPadding: 2.2 },
      headStyles: { fillColor: [15, 23, 42] },
      head: [['Phase', 'Duration', 'Core Objective', 'Milestone']],
      body: dashboard.roadmaps.map((rm) => [
        rm.phaseTitle,
        `${rm.durationWeeks} weeks`,
        rm.objective,
        (rm.projectMilestones || [])[0] || '—',
      ]),
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 9;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text('No personalized learning roadmap generated yet. Visit the Learning Roadmap tab to generate one.', margin, y + 6);
    y += 14;
  }

  // Class 12 Section if populated
  if (dashboard.degreeMatches.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('8. Class 12 Degree Pathway Matches', margin, y);
    y += 3;
    autoTable(doc, {
      startY: y,
      margin: { left: margin, right: margin },
      theme: 'striped',
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [30, 58, 138] },
      head: [['Degree Programme', 'Category', 'Suitability', 'Eligibility Status', 'Entrance Exams']],
      body: dashboard.degreeMatches.slice(0, 8).map((dm) => [
        dm.degree.degreeName,
        dm.degree.category.replace(/_/g, ' '),
        `${dm.suitabilityScore.toFixed(1)}%`,
        dm.eligibilityStatus.replace(/_/g, ' '),
        (dm.degree.entranceExams || []).slice(0, 2).join(', '),
      ]),
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  }

  // Scoring Methodology & Limitations Footer Box
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y, contentW, 38, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 23, 42);
  doc.text('Scoring Methodology, Limitations & Ethical Notice', margin + 4, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(71, 85, 105);
  const w = dashboard.weights;
  const lines = doc.splitTextToSize(
    `Configured Weights: Qualification ${w.education}%, Subject Knowledge ${w.knowledge}%, Technical & Soft Skills ${w.skills}%, Aptitude ${w.aptitude}%, Personality & Work-Style ${w.personality}%, Career Interest ${w.interest}%, Experience ${w.experience}%. ` +
      `Missing assessment dimensions are excluded from the denominator and flagged as "Unknown" rather than zero. ` +
      `This report provides exploratory, non-clinical AI-assisted career guidance. Personality results never serve as automatic rejection criteria, and suitability scores do not guarantee admission or employment. Consult a qualified human career counsellor for major educational or occupational decisions. Salary figures are indicative benchmarks only and should be verified against current market listings.`,
    contentW - 8,
  );
  doc.text(lines, margin + 4, y + 13);

  const safeName = (dashboard.user.fullName || 'Candidate').replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`CareerIQ_Report_${safeName}.pdf`);
}
