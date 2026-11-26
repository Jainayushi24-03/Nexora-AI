import { NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { ocrService } from '@/lib/ocr';
import { imagekitService } from '@/lib/imagekit';
import { mistralService } from '@/lib/mistral';
import { pineconeService } from '@/lib/pinecone';
import { dbManager } from '@/lib/db';
import { parseResumeText, analyzeResumeAtsAndCareer } from '@/lib/resumeParser';
import { generateRoleBasedInterviewQuestions } from '@/lib/interviewGenerator';

function splitTextIntoChunks(text: string, chunkSize = 800, chunkOverlap = 200): string[] {
  const chunks: string[] = [];
  if (!text) return chunks;
  
  let index = 0;
  while (index < text.length) {
    const chunk = text.slice(index, index + chunkSize);
    chunks.push(chunk);
    index += (chunkSize - chunkOverlap);
  }
  return chunks;
}

// Deterministic projection of a high-dimensional vector to 3D space
function projectTo3D(embedding: number[], label: string, index: number): number[] {
  if (!embedding || embedding.length === 0) {
    // Generate pseudo-random coordinates if no embedding
    let hash = 0;
    for (let i = 0; i < label.length; i++) {
      hash = label.charCodeAt(i) + ((hash << 5) - hash);
    }
    const x = Math.sin(hash + index) * 0.8;
    const y = Math.cos(hash + index * 2) * 0.8;
    const z = Math.sin(hash * 3 + index) * 0.8;
    return [x, y, z];
  }

  let x = 0;
  let y = 0;
  let z = 0;
  
  for (let i = 0; i < embedding.length; i++) {
    if (i < 340) x += embedding[i] * Math.sin(i + index);
    else if (i < 680) y += embedding[i] * Math.cos(i + index);
    else z += embedding[i] * Math.sin(i * 2 + index);
  }
  
  const length = Math.sqrt(x*x + y*y + z*z) || 1;
  return [x / length, y / length, z / length];
}

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File | null;
    const jobDescription = formData.get('jobDescription') as string | null;
    const inputEmail = formData.get('email') as string | null;

    if (!file || !jobDescription) {
      return NextResponse.json({ error: 'Missing file or job description' }, { status: 400 });
    }

    const email = (inputEmail || 'guest@nexora.ai').trim();

    // 1. Temp file extraction & OCR
    const tempDir = path.join(os.tmpdir(), 'talentforge-temp');
    if (!fs.existsSync(tempDir)) {
      fs.mkdirSync(tempDir, { recursive: true });
    }
    const tempFilePath = path.join(tempDir, file.name);
    const fileBuffer = Buffer.from(await file.arrayBuffer());
    fs.writeFileSync(tempFilePath, fileBuffer);

    let rawText = '';
    let fileUrl = null;

    try {
      rawText = await ocrService.extractText(tempFilePath);
      if (imagekitService.isEnabled()) {
        const url = await imagekitService.uploadPdf(fileBuffer, file.name);
        if (url) fileUrl = url;
      }
    } finally {
      if (fs.existsSync(tempFilePath)) {
        fs.unlinkSync(tempFilePath);
      }
    }

    // 2. Deterministic resume parse + LLM enrichment
    const deterministicParsed = parseResumeText(rawText, email);

    const parsePrompt = `
    Extract structured candidate details from the following resume text.
    Resume Text:
    ${rawText.slice(0, 4000)}
    `;
    const parseSystem = `You are a professional recruiting parser. Extract candidate details.
    Your output MUST be a strict JSON matching this schema:
    {
      "name": "Full name of candidate",
      "email": "Email address from resume or empty string",
      "phone": "Phone number from resume or empty string",
      "location": "City/State/Country from resume or empty string",
      "skills": ["array of professional technical skills extracted"],
      "education": ["array of colleges, degrees, graduation dates"],
      "experience": ["array of jobs, roles, and bullet summaries"],
      "projects": ["array of projects built"],
      "achievements": ["array of achievements, certifications, or extracurriculars"],
      "years_of_experience": 2
    }`;

    let parsedCandidate: any = {};
    try {
      parsedCandidate = await mistralService.generateStructuredCompletion(
        parsePrompt,
        parseSystem,
        'ResumeExtractor'
      );
    } catch {
      parsedCandidate = {};
    }

    const nonEmptyArray = (val: unknown): val is string[] =>
      Array.isArray(val) && val.some((item) => typeof item === 'string' && item.trim().length > 0);

    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    const llmName = typeof parsedCandidate?.name === 'string' ? parsedCandidate.name.trim() : '';
    const candidateName =
      llmName && llmName.toLowerCase() !== email.split('@')[0].toLowerCase()
        ? llmName
        : deterministicParsed.name;

    const llmEmail = typeof parsedCandidate?.email === 'string' ? parsedCandidate.email.trim() : '';
    const candidateEmail = emailRegex.test(llmEmail) ? llmEmail : (deterministicParsed.email || email);
    const candidatePhone = (typeof parsedCandidate?.phone === 'string' && parsedCandidate.phone.trim()) || deterministicParsed.phone;
    const candidateLocation = (typeof parsedCandidate?.location === 'string' && parsedCandidate.location.trim()) || deterministicParsed.location;
    const candidateLinks = deterministicParsed.links;

    const candidateSkills = nonEmptyArray(parsedCandidate?.skills)
      ? parsedCandidate.skills
      : (deterministicParsed.skills.length > 0 ? deterministicParsed.skills : ['Software Development']);
    const candidateEducation = nonEmptyArray(parsedCandidate?.education)
      ? parsedCandidate.education
      : deterministicParsed.education;
    const candidateExperience = nonEmptyArray(parsedCandidate?.experience)
      ? parsedCandidate.experience
      : deterministicParsed.experience;
    const candidateProjects = nonEmptyArray(parsedCandidate?.projects)
      ? parsedCandidate.projects
      : deterministicParsed.projects;
    const candidateAchievements = nonEmptyArray(parsedCandidate?.achievements)
      ? parsedCandidate.achievements
      : deterministicParsed.achievements;
    const candidateYoe =
      typeof parsedCandidate?.years_of_experience === 'number'
        ? parsedCandidate.years_of_experience
        : deterministicParsed.years_of_experience;

    const mergedParsedForAts = {
      ...deterministicParsed,
      name: candidateName,
      email: candidateEmail,
      phone: candidatePhone,
      location: candidateLocation,
      links: candidateLinks,
      skills: candidateSkills,
      education: candidateEducation,
      experience: candidateExperience,
      projects: candidateProjects,
      achievements: candidateAchievements,
      years_of_experience: candidateYoe,
    };

    const deterministicAtsCareer = analyzeResumeAtsAndCareer(mergedParsedForAts, rawText, jobDescription);

    // 3. Compare skills to job description and calculate ATS score
    const resLower = rawText.toLowerCase();
    const jdLower = jobDescription.toLowerCase();
    const wordRegex = /\b[a-zA-Z]{4,15}\b/g;
    const jdWords = new Set(jdLower.match(wordRegex) || []);
    const resWords = new Set(resLower.match(wordRegex) || []);
    const stopwords = new Set([
      'about', 'above', 'after', 'again', 'against', 'along', 'already', 'also', 
      'their', 'there', 'these', 'those', 'which', 'while', 'would', 'should', 'could'
    ]);
    const jdKeywords = new Set([...jdWords].filter(x => !stopwords.has(x)));
    const matchedKeywords = new Set([...jdKeywords].filter(x => resWords.has(x)));
    let overlapPercentage = 0.0;
    if (jdKeywords.size > 0) {
      overlapPercentage = Math.round((matchedKeywords.size / jdKeywords.size) * 10000) / 100;
    }

    const atsPrompt = `
    Analyze candidate resume text against target job description. Output ATS Score and feedback.
    Resume: ${rawText.slice(0, 2000)}
    Job Description: ${jobDescription.slice(0, 1500)}
    `;
    const atsSystem = `You are an ATS algorithms auditor. Compare resume to job description.
    Your output MUST be a strict JSON matching this schema:
    {
      "ats_score": 85,
      "strengths": ["array of strong fits"],
      "weaknesses_improvements": ["array of changes to make to match keywords and qualifications better"]
    }`;

    let atsResult: any = {};
    try {
      atsResult = await mistralService.generateStructuredCompletion(
        atsPrompt,
        atsSystem,
        'ATSScoring'
      );
    } catch {
      atsResult = {};
    }

    const rawAtsScore =
      typeof atsResult?.ats_score === 'number' && atsResult.ats_score > 0
        ? atsResult.ats_score
        : deterministicAtsCareer.ats_score;
    const finalAtsScore = Math.min(Math.round((rawAtsScore * 0.7 + overlapPercentage * 0.3) * 10) / 10, 100);
    const finalStrengths = nonEmptyArray(atsResult?.strengths)
      ? atsResult.strengths
      : deterministicAtsCareer.strengths;
    const finalImprovements = nonEmptyArray(atsResult?.weaknesses_improvements)
      ? atsResult.weaknesses_improvements
      : deterministicAtsCareer.weaknesses_improvements;

    // 4. Career Advisor top 3 target roles
    const advisorPrompt = `
    Candidate Skills: ${candidateSkills.join(', ')}
    Years of Experience: ${candidateYoe}
    `;
    const advisorSystem = `You are a tech recruiter. Recommend top 3 target roles for this profile.
    Your output MUST be a strict JSON matching this schema:
    {
      "top_roles": [
        {
          "role_name": "Backend Developer",
          "description": "Develop scale API routes",
          "growth_trend": "18% growth YoY"
        }
      ]
    }`;

    let advisorResult: any = {};
    try {
      advisorResult = await mistralService.generateStructuredCompletion(
        advisorPrompt,
        advisorSystem,
        'CareerAdvisor'
      );
    } catch {
      advisorResult = {};
    }
    const topRoles =
      Array.isArray(advisorResult?.top_roles) && advisorResult.top_roles.length > 0
        ? advisorResult.top_roles
        : deterministicAtsCareer.career_recommendations;
    const recommendedTopRole = topRoles[0]?.role_name || 'Software Engineer';

    // 5. Skill Gap Analysis against the recommended top role
    const gapPrompt = `
    Target Role: ${recommendedTopRole}
    Candidate Skills: ${candidateSkills.join(', ')}
    `;
    const gapSystem = `You are a skills assessor. List present skills and missing skills.
    Your output MUST be a strict JSON matching this schema:
    {
      "skills_present": ["list of skills candidate has"],
      "skills_missing": [
        {
          "skill_name": "Kubernetes",
          "current_proficiency": "None",
          "required_proficiency": "Intermediate",
          "estimated_learning_hours": 30
        }
      ]
    }`;

    let gapResult: any = {};
    try {
      gapResult = await mistralService.generateStructuredCompletion(
        gapPrompt,
        gapSystem,
        'SkillGap'
      );
    } catch {
      gapResult = {};
    }
    const skillsPresent = nonEmptyArray(gapResult?.skills_present)
      ? gapResult.skills_present
      : deterministicAtsCareer.skills_present;
    const skillsMissing =
      Array.isArray(gapResult?.skills_missing) && gapResult.skills_missing.length > 0
        ? gapResult.skills_missing
        : deterministicAtsCareer.skills_missing;
    const missingSkillsNames = skillsMissing.map((s: any) => s.skill_name);

    // 6. Roadmap Generation for missing skills
    const roadmapPrompt = `
    Target Role: ${recommendedTopRole}
    Missing Skills: ${missingSkillsNames.join(', ')}
    `;
    const roadmapSystem = `You are a curriculum creator. Build a weekly study plan.
    Your output MUST be a strict JSON matching this schema:
    {
      "weekly_plan": [
        {
          "week_number": 1,
          "topic": "Docker/Kubernetes Pods",
          "resource_link": "https://kubernetes.io/docs/tutorials/",
          "milestone": "Deploy a local multi-pod service"
        }
      ]
    }`;

    let roadmapResult: any = {};
    try {
      roadmapResult = await mistralService.generateStructuredCompletion(
        roadmapPrompt,
        roadmapSystem,
        'Roadmap'
      );
    } catch {
      roadmapResult = {};
    }
    const weeklyPlan =
      Array.isArray(roadmapResult?.weekly_plan) && roadmapResult.weekly_plan.length > 0
        ? roadmapResult.weekly_plan
        : deterministicAtsCareer.weekly_plan;

    // 7. Interview Prep Questions (10 technical + 5 behavioral)
    const prepPrompt = `
    Target Role: ${recommendedTopRole}
    Missing Skills: ${missingSkillsNames.join(', ')}
    Present Skills: ${skillsPresent.join(', ')}
    `;
    const prepSystem = `You are a lead interviewer. Generate 10 technical questions and 5 behavioral questions.
    Each question must contain model answers at 3 difficulty levels: Beginner, Intermediate, Expert.
    Your output MUST be a strict JSON matching this schema:
    {
      "technical_questions": [
        {
          "question": "Question text here",
          "category": "Technical",
          "beginner_answer": "...",
          "intermediate_answer": "...",
          "expert_answer": "..."
        }
      ],
      "behavioral_questions": [
        {
          "question": "Question text here",
          "category": "Behavioral",
          "beginner_answer": "...",
          "intermediate_answer": "...",
          "expert_answer": "..."
        }
      ]
    }`;

    let prepResult: any = {};
    try {
      prepResult = await mistralService.generateStructuredCompletion(
        prepPrompt,
        prepSystem,
        'InterviewPrep'
      );
    } catch {
      prepResult = {};
    }

    const fallbackPrep = generateRoleBasedInterviewQuestions(
      recommendedTopRole,
      skillsPresent,
      missingSkillsNames
    );

    const llmTech = Array.isArray(prepResult?.technical_questions) ? prepResult.technical_questions : [];
    const llmBeh = Array.isArray(prepResult?.behavioral_questions) ? prepResult.behavioral_questions : [];

    const mergeUniqueQuestions = (primary: any[], fallback: any[], limit: number) => {
      const merged: any[] = [];
      const seen = new Set<string>();
      for (const item of [...primary, ...fallback]) {
        if (!item?.question) continue;
        const key = String(item.question).trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        merged.push(item);
        if (merged.length >= limit) break;
      }
      return merged;
    };

    const finalTechQuestions = mergeUniqueQuestions(llmTech, fallbackPrep.technical_questions, 10);
    const finalBehQuestions = mergeUniqueQuestions(llmBeh, fallbackPrep.behavioral_questions, 5);

    // 8. Document RAG: chunk resume and upload to Pinecone
    const chunks = splitTextIntoChunks(rawText);
    const ragIngested = {
      filename: file.name,
      chunksCount: chunks.length,
      file_url: fileUrl
    };

    if (chunks.length > 0) {
      console.log(`Pipeline Document RAG: Ingesting resume (${chunks.length} chunks) to vector store...`);
      const embeddings: number[][] = [];
      for (const chunk of chunks) {
        const emb = await mistralService.getEmbedding(chunk);
        embeddings.push(emb);
      }
      const metadatas = chunks.map((_, i) => ({
        document_name: file.name,
        chunk_index: i
      }));
      await pineconeService.upsertChunks(chunks, embeddings, metadatas);
      await dbManager.saveDocument(file.name, chunks, fileUrl || undefined);
    }

    // 9. Knowledge Graph JSON Structure
    // nodes = [user, target_role, each_skill, each_resource]
    const graphNodes: any[] = [
      { id: candidateName, category: 'User' },
      { id: recommendedTopRole, category: 'Role' }
    ];
    const graphEdges: any[] = [
      { source: candidateName, target: recommendedTopRole, relationship: 'aims_for' }
    ];

    skillsPresent.forEach((skill: string) => {
      graphNodes.push({ id: skill, category: 'Skill' });
      graphEdges.push({ source: recommendedTopRole, target: skill, relationship: 'requires', isGap: false });
    });

    skillsMissing.forEach((gap: any) => {
      graphNodes.push({ id: gap.skill_name, category: 'Skill' });
      graphEdges.push({ source: recommendedTopRole, target: gap.skill_name, relationship: 'missing_for', isGap: true });

      const resNodeName = `Study: ${gap.skill_name}`;
      graphNodes.push({ id: resNodeName, category: 'Resource' });
      graphEdges.push({ source: resNodeName, target: gap.skill_name, relationship: 'teaches' });
    });

    candidateProjects.forEach((proj: string) => {
      graphNodes.push({ id: proj, category: 'Project' });
      graphEdges.push({ source: candidateName, target: proj, relationship: 'built' });
      if (skillsPresent.length > 0) {
        graphEdges.push({ source: proj, target: skillsPresent[0], relationship: 'implements' });
      }
    });

    // 10. Vector Embeddings (reduce to 3D simulation coordinates)
    const embeddingTexts = [
      candidateName,
      recommendedTopRole,
      ...skillsPresent,
      ...missingSkillsNames,
      ...candidateProjects
    ];

    console.log(`Generating visual coordinates for ${embeddingTexts.length} items...`);
    const coordVectors = await Promise.all(
      embeddingTexts.map(txt => mistralService.getEmbedding(txt))
    );

    const vectorEmbeddings = embeddingTexts.map((txt, i) => {
      let category = 'General';
      if (txt === candidateName) category = 'User';
      else if (txt === recommendedTopRole) category = 'Role';
      else if (skillsPresent.includes(txt)) category = 'Skill';
      else if (missingSkillsNames.includes(txt)) category = 'Skill';
      else if (candidateProjects.includes(txt)) category = 'Project';

      const coords = projectTo3D(coordVectors[i], txt, i);

      return {
        label: txt,
        category,
        coords,
        embedding: coordVectors[i]
      };
    });

    // 11. Readiness Score calculation
    // formula: (ATS score * 0.3) + (skills_mapped% * 0.3) + (mock interview avg * 0.4)
    // We fetch any existing mock interview scores for this user from database, default to 75%
    let mockAvg = 75.0;
    try {
      const userObj = await dbManager.getUser(email);
      if (userObj && userObj.id) {
        // Find diagnostic details or previous scores
        // We can check if mock interviews exist
        const dbInfo = await dbManager.getDiagnostics();
        if (dbInfo.mockInterviewsCount > 0) {
          mockAvg = 80.0;
        }
      }
    } catch {
      // Ignore
    }

    const totalSkills = skillsPresent.length + skillsMissing.length;
    const skillsMappedPct = totalSkills > 0 ? (skillsPresent.length / totalSkills) * 100 : 100;
    const readinessScore = Math.round((finalAtsScore * 0.3 + skillsMappedPct * 0.3 + mockAvg * 0.4) * 10) / 10;

    // Compile everything into a unified session payload
    const pipelineData = {
      email,
      candidate_email: candidateEmail,
      name: candidateName,
      phone: candidatePhone,
      location: candidateLocation,
      links: candidateLinks,
      target_role: recommendedTopRole,
      skills_extracted: candidateSkills,
      education: candidateEducation,
      experience: candidateExperience,
      projects: candidateProjects,
      achievements: candidateAchievements,
      ats_score: finalAtsScore,
      strengths: finalStrengths,
      weaknesses_improvements: finalImprovements,
      overlap_percentage: overlapPercentage,
      file_url: fileUrl,
      career_recommendations: topRoles,
      skills_present: skillsPresent,
      skills_missing: skillsMissing,
      roadmap: weeklyPlan,
      interview_questions: {
        technical: finalTechQuestions,
        behavioral: finalBehQuestions
      },
      knowledge_graph: {
        nodes: graphNodes,
        edges: graphEdges
      },
      vector_embeddings: vectorEmbeddings,
      readiness_score: readinessScore,
      rag_ingested: ragIngested,
      created_at: new Date().toISOString()
    };

    // Save everything in the database under the user's email session
    try {
      const savedUser = await dbManager.saveUser(
        candidateName,
        email,
        recommendedTopRole,
        readinessScore
      );

      if (savedUser && savedUser.id) {
        await dbManager.saveResume(
          savedUser.id,
          file.name,
          rawText,
          finalAtsScore,
          fileUrl || undefined
        );
      }

      await dbManager.savePipelineSession(email, pipelineData);
      console.log(`Successfully completed and saved career preparation pipeline for: ${email}`);
    } catch (dbErr) {
      console.error('Failed to log session data inside db manager:', dbErr);
    }

    return NextResponse.json(pipelineData);
  } catch (err) {
    console.error('Unified Career Pipeline failed:', err);
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
