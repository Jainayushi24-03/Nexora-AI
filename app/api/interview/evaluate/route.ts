import { NextResponse } from 'next/server';
import { mistralService } from '@/lib/mistral';

export async function POST(request: Request) {
  try {
    const { question, candidateResponse } = await request.json();

    if (!question || !candidateResponse) {
      return NextResponse.json({ error: 'Missing question or response' }, { status: 400 });
    }

    const prompt = `
    Question: ${question}
    Candidate Response: ${candidateResponse}
    
    Evaluate the response on:
    1. Score out of 100.
    2. Missing keywords or technical concepts.
    3. How to improve the answer.
    Output a JSON object with keys: "score", "missing_keywords", "improvements".
    `;

    const systemInstruction = "You are a technical interviewer grading answers. Output your evaluation in JSON format.";

    const evaluation = await mistralService.generateStructuredCompletion(
      prompt,
      systemInstruction,
      'InterviewEvaluation'
    );

    // Provide context-aware fallback evaluation if LLM fields are missing
    const matches: string[] = question.toLowerCase().match(/\b[a-zA-Z]{4,16}\b/g) || [];
    const qTokens: string[] = Array.from(new Set(matches)).filter(
      (w) => !new Set(['what', 'when', 'where', 'which', 'explain', 'describe', 'about', 'would', 'should', 'could', 'your', 'with', 'from', 'that', 'this', 'have', 'into']).has(w)
    );
    const ansLower = candidateResponse.toLowerCase();
    const matched = qTokens.filter((t) => ansLower.includes(t));
    const missing = qTokens.filter((t) => !ansLower.includes(t)).slice(0, 4);
    const wordCount = candidateResponse.trim().split(/\s+/).filter(Boolean).length;

    const fallbackScore = Math.min(
      92,
      Math.max(
        40,
        Math.round(
          45 +
            Math.min(wordCount, 80) * 0.35 +
            (qTokens.length > 0 ? (matched.length / qTokens.length) * 25 : 15)
        )
      )
    );

    const score = typeof evaluation?.score === 'number' ? evaluation.score : fallbackScore;
    const missing_keywords =
      Array.isArray(evaluation?.missing_keywords) && evaluation.missing_keywords.length > 0
        ? evaluation.missing_keywords
        : missing.length > 0
          ? missing
          : ['Tradeoffs', 'Concrete example', 'Edge cases'];
    const improvements =
      typeof evaluation?.improvements === 'string' && evaluation.improvements.trim()
        ? evaluation.improvements
        : wordCount < 25
          ? 'Expand your answer with concrete implementation details, architectural tradeoffs, and a specific example from your projects.'
          : 'Strengthen your answer by explicitly addressing scalability tradeoffs, failure handling, and measurable outcomes.';

    return NextResponse.json({
      score,
      missing_keywords,
      improvements
    });
  } catch (err) {
    console.error('Interview evaluation endpoint failed:', err);
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
