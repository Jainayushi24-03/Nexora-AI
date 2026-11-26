import { NextResponse } from 'next/server';
import { mistralService } from '@/lib/mistral';
import { pineconeService } from '@/lib/pinecone';
import { dbManager } from '@/lib/db';

function synthesizeExtractiveAnswer(query: string, hits: any[]): string {
  if (!hits || hits.length === 0) {
    return 'No matching document context found. Please upload your resume or reference documents in the Document Hub first.';
  }

  const stopwords = new Set([
    'what', 'where', 'when', 'which', 'who', 'why', 'how', 'is', 'are', 'was',
    'the', 'a', 'an', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from',
    'used', 'use', 'using', 'project', 'document', 'resume', 'and', 'or', 'this', 'that'
  ]);

  const tokens = Array.from(
    new Set(
      (query.toLowerCase().match(/[a-z0-9.+#-]+/g) || []).filter(
        (t) => t.length >= 2 && !stopwords.has(t)
      )
    )
  );

  const scoredSentences: { source: string; sentence: string; score: number }[] = [];
  const seenSentences = new Set<string>();

  for (const hit of hits) {
    const docName = hit.payload?.document_name || 'Uploaded Document';
    const rawContent = String(hit.content || '')
      .replace(/-\r?\n\s*/g, '')
      .replace(/\r?\n+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
    const parts = rawContent.split(/(?<=[.!?])\s+|•\s*/).map((s) => s.trim()).filter((s) => s.length > 20);

    for (const sentence of parts) {
      const key = sentence.toLowerCase().replace(/\(github\)/g, '').replace(/[^a-z0-9]/g, '');
      if (seenSentences.has(key)) continue;
      seenSentences.add(key);

      const lower = sentence.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (lower.includes(tok)) score += 1;
      }
      scoredSentences.push({ source: docName, sentence, score });
    }
  }

  scoredSentences.sort((a, b) => b.score - a.score);
  const topLines = scoredSentences.filter((s) => s.score > 0).slice(0, 4);
  const chosen = topLines.length > 0 ? topLines : scoredSentences.slice(0, 3);

  if (chosen.length === 0) {
    const topHit = hits[0];
    return `Relevant excerpt from ${topHit.payload?.document_name || 'your document'}:\n${String(topHit.content || '').slice(0, 500)}`;
  }

  const primarySource = chosen[0].source;
  const bullets = chosen.map((item) => `• ${item.sentence}`).join('\n');
  return `Based on ${primarySource}:\n${bullets}`;
}

export async function POST(request: Request) {
  try {
    const { query } = await request.json();

    if (!query) {
      return NextResponse.json({ error: 'Query is required' }, { status: 400 });
    }

    // 1. Generate query embedding
    const queryVector = await mistralService.getEmbedding(query);

    // 2. Hybrid retrieval: Pinecone vector search + MongoDB DocumentChunk search
    const [pineconeHits, dbHits] = await Promise.all([
      pineconeService.similaritySearch(queryVector, 4),
      dbManager.searchDocumentChunks(query, 4),
    ]);

    const combinedHits: any[] = [];
    const seenContent = new Set<string>();
    for (const hit of [...dbHits, ...pineconeHits]) {
      const content = String(hit.content || '').trim();
      if (!content) continue;
      const key = content.slice(0, 120).toLowerCase();
      if (seenContent.has(key)) continue;
      seenContent.add(key);
      combinedHits.push(hit);
      if (combinedHits.length >= 4) break;
    }

    // 3. Format retrieved context
    let contextString = 'No relevant context found in uploaded documents.';
    if (combinedHits.length > 0) {
      contextString = combinedHits.map((hit, i) => {
        const docName = hit.payload?.document_name || 'Uploaded Document';
        const content = hit.content || '';
        return `--- Context Chunk ${i + 1} (Source: ${docName}) ---\n${content}`;
      }).join('\n\n');
    }

    // 4. Generate answer via Mistral completions (with extractive fallback)
    const systemPrompt = "You are a helpful Career Intelligence Assistant. Answer the question using ONLY the provided document context.";
    
    const userPrompt = `
    Use the following context to answer the user question. If you don't know the answer, state that it's not present in the context.
    
    Context:
    ${contextString}
    
    Question:
    ${query}
    `;

    let answer = await mistralService.chatCompletion(
      [{ role: 'user', content: userPrompt }],
      systemPrompt
    );

    if (
      !answer ||
      answer.startsWith('Failed to connect to Mistral API') ||
      answer.startsWith('Mock AI Response')
    ) {
      answer = synthesizeExtractiveAnswer(query, combinedHits);
    }

    return NextResponse.json({
      answer,
      context: contextString
    });
  } catch (err) {
    console.error('RAG query endpoint failed:', err);
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }
}
