export interface ParsedResumeData {
  name: string;
  email: string;
  phone: string;
  location: string;
  links: string[];
  skills: string[];
  education: string[];
  experience: string[];
  projects: string[];
  achievements: string[];
  years_of_experience: number;
}

export interface AtsAndCareerFallback {
  ats_score: number;
  strengths: string[];
  weaknesses_improvements: string[];
  matched_keywords: string[];
  missing_keywords: string[];
  career_recommendations: {
    role_name: string;
    description: string;
    growth_trend: string;
  }[];
  skills_present: string[];
  skills_missing: {
    skill_name: string;
    current_proficiency: string;
    required_proficiency: string;
    estimated_learning_hours: number;
  }[];
  weekly_plan: {
    week_number: number;
    topic: string;
    resource_link: string;
    milestone: string;
  }[];
}

const KNOWN_SKILLS: string[] = [
  'Java', 'Python', 'JavaScript', 'TypeScript', 'C++', 'C#', 'Go', 'Rust', 'SQL',
  'HTML', 'CSS', 'Bootstrap', 'Tailwind CSS', 'React.js', 'React', 'Next.js', 'Node.js',
  'Express.js', 'Flask', 'Django', 'FastAPI', 'Spring Boot',
  'MySQL', 'PostgreSQL', 'MongoDB', 'Redis', 'Prisma', 'Pinecone',
  'Git', 'GitHub', 'VS Code', 'Docker', 'Kubernetes', 'AWS', 'Azure', 'GCP', 'CI/CD',
  'Three.js', 'Mistral AI', 'OpenAI', 'LangChain', 'RAG', 'OCR',
  'REST API', 'GraphQL', 'Microservices', 'System Design',
  'DBMS', 'OOPs', 'OOP', 'Data Structures & Algorithms', 'DSA', 'Computer Networks',
  'SDLC', 'Agile', 'Unit Testing', 'Jest', 'Linux', 'Machine Learning', 'NLP'
];

const STOPWORDS = new Set([
  'about', 'above', 'after', 'again', 'against', 'along', 'already', 'also',
  'their', 'there', 'these', 'those', 'which', 'while', 'would', 'should', 'could',
  'with', 'from', 'into', 'your', 'have', 'will', 'that', 'this', 'they', 'them',
  'such', 'using', 'used', 'work', 'working', 'experience', 'knowledge', 'skills',
  'strong', 'ability', 'build', 'building', 'role', 'team', 'years', 'year',
  'candidate', 'responsibilities', 'requirements', 'preferred', 'required', 'looking',
  'good', 'excellent', 'understanding', 'familiarity', 'including', 'must', 'plus',
  'well', 'more', 'other', 'than', 'when', 'where', 'what', 'were', 'been', 'being'
]);

type SectionKey =
  | 'header'
  | 'objective'
  | 'education'
  | 'skills'
  | 'experience'
  | 'projects'
  | 'achievements'
  | 'other';

function detectSectionHeading(line: string): SectionKey | null {
  const normalized = line
    .replace(/[:\-–—|]+$/g, '')
    .trim()
    .toUpperCase();

  if (!normalized || normalized.length > 55) return null;

  if (/^(OBJECTIVE|SUMMARY|CAREER OBJECTIVE|PROFESSIONAL SUMMARY|PROFILE|ABOUT ME)$/.test(normalized)) {
    return 'objective';
  }
  if (/^(EDUCATION|ACADEMIC BACKGROUND|ACADEMICS|QUALIFICATIONS)$/.test(normalized)) {
    return 'education';
  }
  if (/^(SKILLS|TECHNICAL SKILLS|CORE COMPETENCIES|TECH STACK|TECHNOLOGIES)$/.test(normalized)) {
    return 'skills';
  }
  if (/^(EXPERIENCE|WORK EXPERIENCE|PROFESSIONAL EXPERIENCE|INTERNSHIPS|INTERNSHIP EXPERIENCE|EMPLOYMENT|CAREER HISTORY)$/.test(normalized)) {
    return 'experience';
  }
  if (/^(PROJECTS|KEY PROJECTS|ACADEMIC PROJECTS|PERSONAL PROJECTS|SELECTED PROJECTS)$/.test(normalized)) {
    return 'projects';
  }
  if (/^(ACHIEVEMENTS|ACHIEVEMENTS\s*&\s*EXTRA\s*CURRICULAR\s*ACTIVITIES|EXTRA\s*CURRICULAR\s*ACTIVITIES|CERTIFICATIONS|AWARDS|HONORS|ACTIVITIES)$/.test(normalized)) {
    return 'achievements';
  }
  if (/^(DECLARATION|REFERENCES|LANGUAGES|INTERESTS|HOBBIES)$/.test(normalized)) {
    return 'other';
  }

  return null;
}

function cleanPdfSpacing(text: string): string {
  return text
    .replace(/\u22c4|\u2022|\u25cf|\u25aa/g, (m) => (m === '\u22c4' ? ' • ' : '• '))
    .replace(/([a-zA-Z])(\d{4}\s*[–\-]\s*(?:\d{4}|Present|Current))/gi, '$1 ($2)')
    .replace(/([a-zA-Z])(\d{4})$/g, '$1 ($2)')
    .replace(/([a-zA-Z])(CGPA|GPA|Percentage)/gi, '$1 — $2')
    .replace(/:([A-Za-z0-9])/g, ': $1')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function toTitleCase(name: string): string {
  if (name !== name.toUpperCase()) return name.trim();
  return name
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function splitSections(rawText: string): Record<SectionKey, string[]> {
  const sections: Record<SectionKey, string[]> = {
    header: [],
    objective: [],
    education: [],
    skills: [],
    experience: [],
    projects: [],
    achievements: [],
    other: [],
  };

  let current: SectionKey = 'header';
  const lines = rawText.split(/\r?\n/);

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    // Skip lone page numbers at bottom of PDF
    if (/^\d{1,2}$/.test(trimmed)) continue;

    const heading = detectSectionHeading(trimmed);
    if (heading) {
      current = heading;
      continue;
    }

    sections[current].push(trimmed);
  }

  return sections;
}

function extractName(headerLines: string[], fallbackEmail?: string): string {
  for (const line of headerLines.slice(0, 8)) {
    const cleaned = line.replace(/^name\s*:\s*/i, '').trim();
    if (!cleaned) continue;
    if (/^(resume|curriculum vitae|cv)$/i.test(cleaned)) continue;
    if (cleaned.includes('@')) continue;
    if (/https?:\/\/|www\.|linkedin|github|leetcode/i.test(cleaned)) continue;
    if (/(\+?\d[\d\s\-()]{7,})/.test(cleaned)) continue;
    if (/^\d+$/.test(cleaned)) continue;

    const words = cleaned.split(/\s+/);
    if (words.length >= 1 && words.length <= 5 && /^[a-zA-Z.\s'-]+$/.test(cleaned)) {
      return toTitleCase(cleaned);
    }
  }

  return fallbackEmail ? fallbackEmail.split('@')[0] : 'Candidate';
}

function extractEducationEntries(lines: string[]): string[] {
  if (lines.length === 0) return [];
  const entries: string[] = [];
  let buffer = '';

  for (const rawLine of lines) {
    const line = cleanPdfSpacing(rawLine);
    const startsNewInstitution =
      /(university|college|institute|school|academy|polytechnic)/i.test(line) &&
      !/^(bachelor|master|b\.?tech|m\.?tech|b\.?sc|m\.?sc|b\.?e|class\s+[xvi]|cgpa|gpa)/i.test(line);

    if (startsNewInstitution && buffer) {
      entries.push(buffer);
      buffer = line;
    } else if (buffer) {
      buffer = `${buffer} — ${line}`;
    } else {
      buffer = line;
    }
  }

  if (buffer) {
    entries.push(buffer);
  }

  return entries;
}

function extractBulletGroupedEntries(lines: string[]): string[] {
  if (lines.length === 0) return [];
  const entries: string[] = [];
  let currentTitle = '';
  let bullets: string[] = [];

  const flush = () => {
    if (!currentTitle && bullets.length === 0) return;
    if (currentTitle && bullets.length > 0) {
      entries.push(`${currentTitle}: ${bullets.join(' ')}`);
    } else if (currentTitle) {
      entries.push(currentTitle);
    } else {
      entries.push(...bullets);
    }
    currentTitle = '';
    bullets = [];
  };

  for (const rawLine of lines) {
    const isBullet = /^[•\-\*\u2022\u25cf\u25aa]/.test(rawLine);
    const cleaned = rawLine.replace(/^[•\-\*\u2022\u25cf\u25aa]\s*/, '').replace(/\s{2,}/g, ' ').trim();
    if (!cleaned) continue;

    if (isBullet) {
      bullets.push(cleaned);
    } else if (
      bullets.length > 0 &&
      (/^[a-z]/.test(cleaned) || /[,;\-]$/.test(bullets[bullets.length - 1]))
    ) {
      // Continuation of wrapped bullet line from PDF
      const prev = bullets[bullets.length - 1];
      const joiner = prev.endsWith('-') ? '' : ' ';
      bullets[bullets.length - 1] = `${prev.replace(/-$/, '')}${joiner}${cleaned}`;
    } else {
      flush();
      currentTitle = cleanPdfSpacing(cleaned);
    }
  }
  flush();

  return entries;
}

function extractSkills(skillsLines: string[], fullText: string): string[] {
  const found = new Set<string>();

  // 1. Parse explicit skills lines like "Frontend: HTML, CSS, Javascript, Bootstrap, React.js."
  for (const rawLine of skillsLines) {
    const withoutLabel = rawLine.includes(':') ? rawLine.split(':').slice(1).join(':') : rawLine;
    const parts = withoutLabel
      .split(/[,|•;]+/)
      .map((p) => p.replace(/\.$/, '').trim())
      .filter((p) => p.length > 1 && p.length < 45);

    for (const part of parts) {
      // Clean parenthetical hints like "Node.js (Learning)" -> "Node.js"
      const cleanSkill = part.replace(/\s*\([^)]*\)\s*/g, '').replace(/\s+/g, ' ').trim();
      if (cleanSkill) found.add(cleanSkill);
    }
  }

  // 2. Scan normalized full text against known technical skills dictionary
  const normalizedText = fullText.replace(/\s+/g, ' ');
  for (const skill of KNOWN_SKILLS) {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, 'i');
    if (regex.test(normalizedText)) {
      found.add(skill);
    }
  }

  // Deduplicate case-insensitively while preserving cleaner casing
  const deduped = new Map<string, string>();
  for (const skill of found) {
    const key = skill.toLowerCase().replace(/\.js$/i, '');
    if (!deduped.has(key)) {
      deduped.set(key, skill);
    }
  }

  return Array.from(deduped.values());
}

export function parseResumeText(rawText: string, fallbackEmail?: string): ParsedResumeData {
  const sections = splitSections(rawText);

  const emailMatch = rawText.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  const extractedEmail = emailMatch ? emailMatch[0].trim() : (fallbackEmail || '');

  const phoneMatch = rawText.match(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,6}/);
  const extractedPhone = phoneMatch && phoneMatch[0].replace(/\D/g, '').length >= 10
    ? phoneMatch[0].trim()
    : '';

  const links: string[] = [];
  const urlMatches = rawText.match(/https?:\/\/[^\s)⋄•]+/gi) || [];
  for (const url of urlMatches) {
    if (!links.includes(url)) links.push(url);
  }
  if (links.length === 0) {
    for (const label of ['LinkedIn', 'GitHub', 'LeetCode', 'Portfolio']) {
      if (new RegExp(`\\b${label}\\b`, 'i').test(rawText)) {
        links.push(label);
      }
    }
  }

  let location = '';
  for (const line of sections.header) {
    const parts = line.split(/[⋄|•]/).map((p) => p.trim());
    for (const part of parts) {
      if (
        part &&
        !part.includes('@') &&
        !/\d{5,}/.test(part) &&
        /(india|usa|uk|madhya pradesh|maharashtra|karnataka|delhi|bhopal|bangalore|mumbai|pune|hyderabad|remote|,)/i.test(part)
      ) {
        location = part;
        break;
      }
    }
    if (location) break;
  }

  const name = extractName(sections.header, fallbackEmail);
  const education = extractEducationEntries(sections.education);
  const experience = extractBulletGroupedEntries(sections.experience);
  const projects = extractBulletGroupedEntries(sections.projects);
  const achievements = extractBulletGroupedEntries(sections.achievements);
  const skills = extractSkills(sections.skills, rawText);

  const yoeMatch = rawText.match(/(\d+)\+?\s+years?\s+of\s+experience/i);
  const years_of_experience = yoeMatch ? parseInt(yoeMatch[1], 10) : (experience.length > 0 ? Math.max(1, experience.length) : 0);

  return {
    name,
    email: extractedEmail,
    phone: extractedPhone,
    location,
    links,
    skills,
    education,
    experience,
    projects,
    achievements,
    years_of_experience,
  };
}

export function analyzeResumeAtsAndCareer(
  parsed: ParsedResumeData,
  rawText: string,
  jobDescription: string
): AtsAndCareerFallback {
  const resLower = rawText.toLowerCase();
  const jdLower = jobDescription.toLowerCase();

  // Extract JD keywords (4..18 chars, non-stopwords)
  const jdTokens = Array.from(new Set((jdLower.match(/\b[a-zA-Z][a-zA-Z0-9.+#-]{2,18}\b/g) || [])))
    .filter((w) => !STOPWORDS.has(w) && w.length >= 3);

  const jdTechSkills = KNOWN_SKILLS.filter((skill) => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, 'i').test(jobDescription);
  });

  const normalizedRaw = rawText.replace(/\s+/g, ' ');
  const matchedSkills = jdTechSkills.filter((skill) => {
    const escaped = skill.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    if (new RegExp(`(^|[^a-zA-Z0-9])${escaped}([^a-zA-Z0-9]|$)`, 'i').test(normalizedRaw)) {
      return true;
    }
    if (skill === 'SQL' && /(mysql|postgresql|sqlite|tsql|pl\/sql)/i.test(normalizedRaw)) {
      return true;
    }
    return false;
  });

  const missingSkills = jdTechSkills.filter((s) => !matchedSkills.includes(s));

  const matchedKeywords = jdTokens.filter((tok) => resLower.includes(tok)).slice(0, 15);
  const missingKeywords = jdTokens.filter((tok) => !resLower.includes(tok)).slice(0, 12);

  // Score calculation
  let score = 50;
  if (parsed.email) score += 5;
  if (parsed.phone) score += 4;
  if (parsed.education.length > 0) score += 8;
  if (parsed.projects.length > 0) score += 8;
  if (parsed.experience.length > 0) score += 10;
  if (parsed.skills.length >= 5) score += 8;
  if (jdTechSkills.length > 0) {
    score += Math.round((matchedSkills.length / jdTechSkills.length) * 15);
  } else if (jdTokens.length > 0) {
    score += Math.round((matchedKeywords.length / jdTokens.length) * 15);
  }
  const ats_score = Math.min(Math.max(score, 45), 96);

  // Strengths
  const strengths: string[] = [];
  if (matchedSkills.length > 0) {
    strengths.push(`Strong technical alignment with the job description across ${matchedSkills.slice(0, 6).join(', ')}.`);
  } else if (parsed.skills.length > 0) {
    strengths.push(`Solid technical stack covering ${parsed.skills.slice(0, 8).join(', ')}.`);
  }
  if (parsed.projects.length > 0) {
    strengths.push(`Demonstrated hands-on implementation through ${parsed.projects.length} project(s), including ${parsed.projects[0].split(':')[0]}.`);
  }
  if (parsed.education.length > 0) {
    const cgpaMatch = rawText.match(/(?:CGPA|GPA)\s*[:\-–]?\s*([0-9.]+)/i);
    strengths.push(
      cgpaMatch
        ? `Strong academic foundation (${parsed.education[0].split('—')[0].trim()}, CGPA ${cgpaMatch[1]}).`
        : `Clear academic background (${parsed.education[0].split('—')[0].trim()}).`
    );
  }
  if (parsed.achievements.length > 0) {
    strengths.push(`Verified extracurricular & problem-solving credentials: ${parsed.achievements[0]}`);
  }
  if (parsed.email && parsed.phone) {
    strengths.push(`Complete ATS-readable contact header (${parsed.email}${parsed.links.length > 0 ? ` and ${parsed.links.join(', ')} profiles` : ''}).`);
  }

  // Improvement areas
  const weaknesses_improvements: string[] = [];
  if (missingSkills.length > 0) {
    weaknesses_improvements.push(
      `Add missing job-description skills where applicable: ${missingSkills.slice(0, 6).join(', ')}.`
    );
  } else if (missingKeywords.length > 0) {
    weaknesses_improvements.push(
      `Incorporate more target job-description terminology into bullet points (e.g., ${missingKeywords.slice(0, 6).join(', ')}).`
    );
  }
  if (parsed.experience.length === 0) {
    weaknesses_improvements.push(
      'No dedicated Work Experience / Internship section detected — add internships, freelance work, or open-source contributions with role dates.'
    );
  }
  const hasQuantifiedProjectImpact = /(?:%|\b\d+x\b|\b\d+\s*(?:ms|users|requests|hours|days|reduction|faster|improvement)\b)/i.test(
    [...parsed.experience, ...parsed.projects].join(' ')
  );
  if (!hasQuantifiedProjectImpact) {
    weaknesses_improvements.push(
      'Quantify project and engineering impact with concrete metrics (e.g., latency reduced by X%, users served, or test coverage achieved).'
    );
  }
  if (parsed.links.length > 0 && !parsed.links.some((l) => l.startsWith('http'))) {
    weaknesses_improvements.push(
      'Replace plain text profile labels (LinkedIn, GitHub, LeetCode) with full clickable HTTPS URLs so ATS parsers and recruiters can verify links directly.'
    );
  }
  if (/(\(learning\)|basic|familiar)/i.test(rawText)) {
    weaknesses_improvements.push(
      'Remove qualifiers like "(Learning)" next to core stack items and instead demonstrate hands-on usage inside a project bullet.'
    );
  }
  if (weaknesses_improvements.length < 3) {
    weaknesses_improvements.push(
      'Tailor the Objective/Summary section directly to the target role title and core deliverables from the job description.'
    );
  }

  // Career Recommendations based on extracted skills
  const hasFrontend = parsed.skills.some((s) => /react|next\.js|html|css|javascript|typescript/i.test(s));
  const hasBackendOrDb = parsed.skills.some((s) => /node|java|python|sql|mysql|postgresql|mongodb|prisma/i.test(s));
  const hasAiRag = parsed.skills.some((s) => /mistral|pinecone|rag|ocr|langchain|machine learning/i.test(s));

  const career_recommendations = [];
  if (hasFrontend && hasBackendOrDb) {
    career_recommendations.push({
      role_name: 'Full Stack Software Engineer',
      description: 'Combines React/Next.js frontend engineering with backend APIs and relational/vector databases.',
      growth_trend: '21% YoY growth',
    });
  }
  if (hasAiRag) {
    career_recommendations.push({
      role_name: 'AI Application Engineer',
      description: 'Builds production LLM, RAG, and semantic search workflows integrated into modern web apps.',
      growth_trend: '34% YoY growth',
    });
  }
  if (hasFrontend) {
    career_recommendations.push({
      role_name: 'Frontend Engineer',
      description: 'Architects responsive, accessible user interfaces using React, TypeScript, and modern CSS frameworks.',
      growth_trend: '17% YoY growth',
    });
  }
  if (career_recommendations.length < 3) {
    career_recommendations.push({
      role_name: 'Software Development Engineer (SDE)',
      description: 'Designs scalable software modules backed by strong DSA, OOP, and database fundamentals.',
      growth_trend: '18% YoY growth',
    });
  }
  if (career_recommendations.length < 3) {
    career_recommendations.push({
      role_name: 'Backend Developer',
      description: 'Develops robust REST APIs, database schemas, and server-side services.',
      growth_trend: '16% YoY growth',
    });
  }

  // Skills present & missing
  const skills_present = parsed.skills.slice(0, 15);
  const gapSeedSkills = missingSkills.length > 0
    ? missingSkills
    : ['Docker', 'CI/CD Pipelines', 'Automated Testing (Jest / Playwright)', 'System Design'].filter(
        (s) => !skills_present.some((p) => p.toLowerCase() === s.toLowerCase())
      );

  const skills_missing = gapSeedSkills.slice(0, 5).map((skill) => ({
    skill_name: skill,
    current_proficiency: 'None',
    required_proficiency: 'Intermediate',
    estimated_learning_hours: 15,
  }));

  const weekly_plan = skills_missing.slice(0, 4).map((gap, idx) => ({
    week_number: idx + 1,
    topic: `${gap.skill_name} Fundamentals & Practical Integration`,
    resource_link: `https://roadmap.sh/`,
    milestone: `Build and document a hands-on feature using ${gap.skill_name} in a portfolio project.`,
  }));

  return {
    ats_score,
    strengths,
    weaknesses_improvements,
    matched_keywords: matchedKeywords,
    missing_keywords: missingKeywords,
    career_recommendations: career_recommendations.slice(0, 3),
    skills_present,
    skills_missing,
    weekly_plan,
  };
}
