import { prisma } from './prisma';

export interface User {
  id?: string;
  name: string;
  email: string;
  target_role?: string;
  readiness_score: number;
  created_at?: string;
}

export interface Resume {
  id?: string;
  user_id: string;
  filename: string;
  file_url?: string;
  raw_text: string;
  ats_score: number;
  skills_json?: string;
  insights_json?: string;
  created_at?: string;
}

export interface DocumentRecord {
  id?: string;
  filename: string;
  file_url?: string;
  chunk_count: number;
  created_at?: string;
}

export interface MockInterview {
  id?: string;
  user_id: string;
  topic: string;
  role: string;
  questions_json: string;
  answers_json: string;
  score: number;
  created_at?: string;
}

class DatabaseManager {
  public async initDb() {
    console.log('Initializing Database connection...');
    try {
      await prisma.$connect();
      console.log('MongoDB (via Prisma) connection initialized successfully.');
    } catch (err) {
      console.error('MongoDB connection error:', err);
      throw err;
    }
  }

  public async saveUser(name: string, email: string, targetRole: string, readinessScore: number): Promise<User> {
    try {
      const user = await prisma.user.upsert({
        where: { email },
        update: {
          name,
          target_role: targetRole,
          readiness_score: readinessScore,
        },
        create: {
          name,
          email,
          target_role: targetRole,
          readiness_score: readinessScore,
        },
      });
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        target_role: user.target_role || undefined,
        readiness_score: user.readiness_score,
        created_at: user.created_at.toISOString(),
      };
    } catch (err) {
      console.error('Error saving user via Prisma:', err);
      throw err;
    }
  }

  public async getUser(email: string): Promise<User | null> {
    try {
      const user = await prisma.user.findUnique({
        where: { email },
      });
      if (!user) return null;
      return {
        id: user.id,
        name: user.name,
        email: user.email,
        target_role: user.target_role || undefined,
        readiness_score: user.readiness_score,
        created_at: user.created_at.toISOString(),
      };
    } catch (err) {
      console.error('Error getting user via Prisma:', err);
      throw err;
    }
  }

  public async saveResume(userId: string, filename: string, rawText: string, atsScore: number, fileUrl?: string): Promise<Resume> {
    try {
      const resume = await prisma.resume.create({
        data: {
          user_id: userId,
          filename,
          raw_text: rawText,
          ats_score: atsScore,
          file_url: fileUrl || null,
        },
      });
      return {
        id: resume.id,
        user_id: resume.user_id,
        filename: resume.filename,
        file_url: resume.file_url || undefined,
        raw_text: resume.raw_text,
        ats_score: resume.ats_score,
        created_at: resume.created_at.toISOString(),
      };
    } catch (err) {
      console.error('Error saving resume via Prisma:', err);
      throw err;
    }
  }

  public async saveDocument(filename: string, chunks: string[], fileUrl?: string): Promise<DocumentRecord> {
    try {
      const doc = await prisma.document.create({
        data: {
          filename,
          file_url: fileUrl || null,
          chunk_count: chunks.length,
          chunks: {
            create: chunks.map((chunk, index) => ({
              chunk_index: index,
              text_content: chunk,
            })),
          },
        },
      });
      return {
        id: doc.id,
        filename: doc.filename,
        file_url: doc.file_url || undefined,
        chunk_count: doc.chunk_count,
        created_at: doc.created_at.toISOString(),
      };
    } catch (err) {
      console.error('Error saving document and chunks via Prisma:', err);
      throw err;
    }
  }

  public async getDiagnostics() {
    const data = {
      databaseType: 'MongoDB (Prisma)',
      usersCount: 0,
      resumesCount: 0,
      documentsCount: 0,
      mockInterviewsCount: 0,
      dbHealthy: false,
    };

    try {
      const [usersCount, resumesCount, documentsCount, mockInterviewsCount] = await Promise.all([
        prisma.user.count(),
        prisma.resume.count(),
        prisma.document.count(),
        prisma.mockInterview.count(),
      ]);
      data.usersCount = usersCount;
      data.resumesCount = resumesCount;
      data.documentsCount = documentsCount;
      data.mockInterviewsCount = mockInterviewsCount;
      data.dbHealthy = true;
    } catch (err) {
      console.error('Db Diagnostics query failure:', err);
    }
    return data;
  }

  public async savePipelineSession(email: string, data: any): Promise<any> {
    try {
      const session = await prisma.pipelineSession.upsert({
        where: { email },
        update: {
          data: data as any,
        },
        create: {
          email,
          data: data as any,
        },
      });
      return session;
    } catch (err) {
      console.error('Failed to save pipeline session via Prisma:', err);
      throw err;
    }
  }

  public async getPipelineSession(email: string): Promise<any | null> {
    try {
      const session = await prisma.pipelineSession.findUnique({
        where: { email },
      });
      if (session) {
        return typeof session.data === 'string' ? JSON.parse(session.data) : session.data;
      }
      return null;
    } catch (err) {
      console.error('Failed to get pipeline session via Prisma:', err);
      throw err;
    }
  }

  public async searchDocumentChunks(query: string, limit = 4): Promise<any[]> {
    try {
      const chunks = await prisma.documentChunk.findMany({
        include: { document: true },
        orderBy: { created_at: 'desc' },
        take: 250,
      });

      if (chunks.length === 0) return [];

      const stopwords = new Set([
        'what', 'where', 'when', 'which', 'who', 'whom', 'whose', 'why', 'how',
        'is', 'are', 'was', 'were', 'be', 'been', 'being', 'the', 'a', 'an',
        'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'from', 'as',
        'used', 'use', 'using', 'project', 'document', 'resume', 'tell', 'me', 'about', 'and', 'or'
      ]);

      const queryLower = query.toLowerCase();
      const rawTokens = queryLower.match(/[a-z0-9.+#-]+/g) || [];
      const queryTokens = Array.from(
        new Set(rawTokens.filter((t) => t.length >= 2 && !stopwords.has(t)))
      );
      const effectiveTokens = queryTokens.length > 0 ? queryTokens : rawTokens;

      const seenContent = new Set<string>();
      const scored: any[] = [];

      for (const chunk of chunks) {
        const dedupeKey = `${chunk.document.filename}::${chunk.chunk_index}::${chunk.text_content.slice(0, 120)}`;
        if (seenContent.has(dedupeKey)) continue;
        seenContent.add(dedupeKey);

        const contentLower = chunk.text_content.toLowerCase();
        const docLower = chunk.document.filename.toLowerCase();
        let score = 0;

        for (const tok of effectiveTokens) {
          const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const matches = contentLower.match(new RegExp(`\\b${escaped}\\b`, 'g'));
          if (matches) {
            score += 2 + Math.min(matches.length, 4) * 0.5;
          } else if (contentLower.includes(tok)) {
            score += 1;
          }
          if (docLower.includes(tok)) {
            score += 0.5;
          }
        }

        if (score > 0 || effectiveTokens.length === 0) {
          scored.push({
            id: chunk.id,
            score,
            payload: {
              document_name: chunk.document.filename,
              chunk_index: chunk.chunk_index,
            },
            content: chunk.text_content,
          });
        }
      }

      scored.sort((a, b) => b.score - a.score);
      // If no keyword matched directly, still return most recent unique chunks as context
      if (scored.length === 0) {
        for (const chunk of chunks) {
          const dedupeKey = `${chunk.document.filename}::${chunk.chunk_index}::${chunk.text_content.slice(0, 120)}`;
          if (seenContent.has(dedupeKey)) continue;
          seenContent.add(dedupeKey);
          scored.push({
            id: chunk.id,
            score: 0.1,
            payload: {
              document_name: chunk.document.filename,
              chunk_index: chunk.chunk_index,
            },
            content: chunk.text_content,
          });
          if (scored.length >= limit) break;
        }
      }

      return scored.slice(0, limit);
    } catch (err) {
      console.error('Failed to search document chunks via Prisma:', err);
      return [];
    }
  }
}

export const dbManager = new DatabaseManager();
