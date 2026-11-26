export interface InterviewQuestionItem {
  question: string;
  category: string;
  beginner_answer: string;
  intermediate_answer: string;
  expert_answer: string;
}

interface RoleQuestionTemplate {
  match: RegExp;
  questions: InterviewQuestionItem[];
}

const SKILL_QUESTION_BANK: { match: RegExp; item: InterviewQuestionItem }[] = [
  {
    match: /react|next\.js/i,
    item: {
      question: 'In React and Next.js, how do Server Components differ from Client Components, and how do you avoid unnecessary re-renders?',
      category: 'Technical',
      beginner_answer: 'Server Components render on the server and reduce client JavaScript, while Client Components handle browser events and state using "use client". Memoization and keeping state local prevent extra re-renders.',
      intermediate_answer: 'Server Components fetch data directly on the server without shipping component code to the bundle, whereas Client Components hydrate for interactivity. You minimize re-renders by lifting state down, splitting components, and using React.memo, useMemo, and stable callbacks.',
      expert_answer: 'RSCs stream serialized UI trees over the wire, eliminating client waterfalls and keeping secrets/SDKs server-side. Optimal architectures push "use client" boundaries to leaf interactive nodes, leverage Suspense streaming, and profile reconciliation with React DevTools before applying memoization.'
    }
  },
  {
    match: /typescript|javascript/i,
    item: {
      question: 'Explain how the JavaScript event loop works with microtasks vs macrotasks, and how TypeScript narrows union types safely.',
      category: 'Technical',
      beginner_answer: 'The event loop runs synchronous code first, then Promise callbacks (microtasks), then timers like setTimeout (macrotasks). TypeScript narrows union types with checks like typeof or in.',
      intermediate_answer: 'After the call stack clears, the runtime drains the entire microtask queue (Promises, queueMicrotask) before picking the next macrotask (setTimeout, I/O). TypeScript narrows unions via control-flow analysis using discriminated unions, typeof, instanceof, and custom type predicates.',
      expert_answer: 'Microtask starvation can block rendering if recursive Promises continuously enqueue work before the browser paint phase. In TypeScript, exhaustive discriminated unions paired with `never` assertions enforce compile-time completeness across evolving state machines and API payloads.'
    }
  },
  {
    match: /node\.js|express|backend|api/i,
    item: {
      question: 'How do you design a resilient REST API in Node.js with proper validation, error handling, and rate limiting?',
      category: 'Technical',
      beginner_answer: 'Validate incoming request bodies, use try/catch with proper HTTP status codes (400, 404, 500), and limit repeated requests per IP.',
      intermediate_answer: 'Use schema validation (e.g., Zod), centralized error middleware that maps domain errors to status codes without leaking stack traces, and token-bucket/sliding-window rate limiting backed by Redis.',
      expert_answer: 'Combine strict boundary validation, idempotency keys for mutating endpoints, structured correlation logging, circuit breakers for downstream dependencies, and distributed sliding-window rate limiting with graceful 429 Retry-After headers.'
    }
  },
  {
    match: /sql|mysql|postgresql|dbms|database/i,
    item: {
      question: 'How do database indexes speed up SQL queries, and when can over-indexing hurt write performance?',
      category: 'Technical',
      beginner_answer: 'Indexes act like a book index so the database finds rows without scanning the whole table, though every insert or update must also update the index.',
      intermediate_answer: 'B-Tree indexes allow O(log n) lookups on equality and range predicates, and composite indexes follow the leftmost-prefix rule. Too many indexes slow down INSERT/UPDATE/DELETE operations and increase storage/memory pressure.',
      expert_answer: 'Choosing between B-Tree, GIN, and partial/covering indexes depends on query selectivity, sort order, and heap-fetch avoidance (index-only scans). Analyze execution plans with EXPLAIN ANALYZE to catch sequential scan fallbacks, index bloat, and lock contention on high-write tables.'
    }
  },
  {
    match: /java|oop/i,
    item: {
      question: 'How do Java interfaces, abstract classes, and SOLID principles help keep large codebases extensible?',
      category: 'Technical',
      beginner_answer: 'Interfaces define contracts a class must implement, abstract classes share common base code, and SOLID principles keep classes focused and easy to update.',
      intermediate_answer: 'Prefer composition and small focused interfaces (Interface Segregation, Dependency Inversion) so modules depend on abstractions rather than concrete implementations, making unit testing and swapping providers straightforward.',
      expert_answer: 'Applying Dependency Inversion with constructor injection decouples domain logic from infrastructure adapters (hexagonal architecture), while Liskov Substitution and Open/Closed prevent brittle inheritance hierarchies and cross-module regression.'
    }
  },
  {
    match: /dsa|data structures|algorithms/i,
    item: {
      question: 'When would you choose a Hash Map vs a Heap vs a Trie, and what are their time/space tradeoffs?',
      category: 'Technical',
      beginner_answer: 'A Hash Map gives fast O(1) key lookups, a Heap tracks the min or max element in O(log n), and a Trie stores strings by prefix for autocomplete.',
      intermediate_answer: 'Hash Maps excel at O(1) average lookup/insert without ordering; Heaps support O(log n) push/pop and O(1) peek for top-K or scheduling problems; Tries trade higher memory for O(L) prefix search independent of dictionary size.',
      expert_answer: 'Beyond asymptotic bounds, consider cache locality, hash-collision worst cases, and memory overhead—for example, compressed radix trees reduce Trie pointer overhead, and bounded min-heaps solve streaming top-K in O(N log K) with O(K) memory.'
    }
  },
  {
    match: /rag|pinecone|mistral|ai|vector|llm|ocr/i,
    item: {
      question: 'How do chunking strategy, embedding quality, and retrieval ranking impact accuracy in a RAG pipeline?',
      category: 'Technical',
      beginner_answer: 'Splitting documents into well-sized overlapping chunks and converting them to embeddings lets vector search retrieve the most relevant context for the LLM.',
      intermediate_answer: 'Chunk size and overlap balance semantic completeness against retrieval noise; cosine similarity over embeddings finds relevant passages, while metadata filtering and prompt grounding reduce hallucinations.',
      expert_answer: 'Production RAG combines semantic/structure-aware chunking, hybrid dense + BM25 sparse retrieval, cross-encoder reranking, and deterministic fallback parsers or citation checks so downstream outputs remain accurate even when LLM calls degrade.'
    }
  },
  {
    match: /docker|kubernetes|container/i,
    item: {
      question: 'How do multi-stage Docker builds reduce image size and improve production security?',
      category: 'Technical',
      beginner_answer: 'Multi-stage builds use one stage to compile the app and a smaller final stage containing only the files needed to run it.',
      intermediate_answer: 'Separating build dependencies (compilers, devDependencies) from the runtime image (Alpine/distroless) shrinks image size, speeds up CI/CD pulls, and lowers the vulnerability surface.',
      expert_answer: 'Combining multi-stage builds with pinned base digests, non-root runtime users, minimal distroless images, and ordered layer caching prevents secret leakage in build layers and keeps container startup fast and reproducible.'
    }
  },
  {
    match: /git|ci\/cd|testing|unit testing|agile/i,
    item: {
      question: 'How do you structure unit, integration, and end-to-end tests in a CI/CD pipeline for fast, reliable releases?',
      category: 'Technical',
      beginner_answer: 'Run fast unit tests on every commit, integration tests for APIs and databases, and end-to-end tests on key user flows before deploying.',
      intermediate_answer: 'Follow the testing pyramid: keep unit tests fast and isolated, use integration tests against containerized or test databases for API contracts, and gate merges in CI with typechecking, linting, and critical E2E checks.',
      expert_answer: 'Optimize CI feedback loops via parallel test sharding, deterministic fixtures, contract testing at service boundaries, and canary/rollback deployment gates so regressions are caught prior to full traffic cutover.'
    }
  },
  {
    match: /system design|scalability|caching|redis|microservices/i,
    item: {
      question: 'How do you design a caching strategy (cache-aside vs write-through) and prevent cache stampedes under high traffic?',
      category: 'Technical',
      beginner_answer: 'Caching stores frequently read data in fast memory like Redis so requests do not hit the database every time.',
      intermediate_answer: 'Cache-aside checks Redis first and populates on miss with a TTL, while write-through updates cache and DB together. You prevent stampedes using request coalescing (singleflight), jittered TTLs, or background refresh.',
      expert_answer: 'At scale, pair cache-aside with probabilistic early expiration or distributed mutexes on hot keys, handle stale-while-revalidate gracefully, and avoid thundering herds during cold starts or mass invalidations.'
    }
  },
  {
    match: /css|html|bootstrap|tailwind|frontend/i,
    item: {
      question: 'How do you ensure responsive layout performance, accessibility (a11y), and low CLS in modern web UIs?',
      category: 'Technical',
      beginner_answer: 'Use semantic HTML, responsive CSS Flexbox/Grid, proper alt text and labels, and fixed sizes for images/containers so the layout does not jump.',
      intermediate_answer: 'Use semantic landmarks, keyboard-focusable controls with ARIA attributes, mobile-first Grid/Flex layouts, and explicit dimensions/skeletons to prevent Cumulative Layout Shift (CLS).',
      expert_answer: 'Minimize main-thread style recalculations and layout thrashing by animating compositor-only properties (transform/opacity), auditing contrast and focus traps against WCAG 2.1 AA, and code-splitting heavy interactive views.'
    }
  }
];

const ROLE_QUESTION_BANKS: RoleQuestionTemplate[] = [
  {
    match: /full\s*stack/i,
    questions: [
      {
        question: 'Walk through how data flows end-to-end in a Full Stack web app from form submission to database persistence and UI state updates.',
        category: 'Technical',
        beginner_answer: 'The browser sends a fetch/POST request to a backend route, the server validates and saves the data to the database, and returns JSON so the frontend updates state.',
        intermediate_answer: 'Client validation improves UX, then an API route validates the payload with a schema, executes parameterized/ORM queries (like Prisma), returns proper status codes, and updates React state or invalidates cached queries.',
        expert_answer: 'Consider optimistic UI updates with rollback, request deduplication, idempotent mutations, transactional DB writes with outbox events for async jobs, and type-safe contracts shared between client and server.'
      },
      {
        question: 'How do you handle authentication, session security, and authorization checks across frontend routes and backend APIs?',
        category: 'Technical',
        beginner_answer: 'Use secure login tokens or HTTP-only cookies, protect private pages in the UI, and verify permissions on every backend API endpoint.',
        intermediate_answer: 'Store session tokens in HttpOnly, Secure, SameSite cookies (or short-lived JWTs with refresh rotation), enforce route guards on the client for UX, and always authorize user identity and resource ownership server-side.',
        expert_answer: 'Defense-in-depth combines CSRF protection, short-lived signed sessions/OAuth PKCE, RBAC/ABAC middleware on every server handler, audit logging, and strict separation of client UI state from server trust boundaries.'
      },
      {
        question: 'What causes N+1 query bottlenecks in full-stack applications, and how do you diagnose and eliminate them?',
        category: 'Technical',
        beginner_answer: 'An N+1 problem happens when fetching a list of N items and then running a separate database query inside a loop for each item.',
        intermediate_answer: 'Fix N+1 queries by eager-loading relations (JOINs or Prisma `include`), batching IDs with `WHERE id IN (...)`, or using DataLoader in GraphQL/API resolvers.',
        expert_answer: 'Detect N+1 patterns via ORM query logging and APM traces, resolve them with batched relational loads or denormalized read views, and combine cursor-based pagination with projection (`select`) to minimize payload and DB roundtrips.'
      }
    ]
  },
  {
    match: /ai|ml|rag|llm/i,
    questions: [
      {
        question: 'How do you handle LLM latency, JSON parsing failures, and API rate-limit errors in a production AI application?',
        category: 'Technical',
        beginner_answer: 'Show loading states, retry failed requests, validate the JSON output, and provide a safe fallback response if the AI API fails.',
        intermediate_answer: 'Stream responses for perceived latency, enforce structured JSON schemas with validation and repair/retry logic, and implement exponential backoff plus deterministic fallbacks when upstream AI providers return 402/429/5xx.',
        expert_answer: 'Design tiered model routing (fast small models for extraction, larger models for synthesis), semantic caching of embeddings/completions, circuit breakers, and deterministic rule-based pipelines so core product workflows never break.'
      },
      {
        question: 'How do you evaluate the quality of a RAG system beyond subjective spot-checks?',
        category: 'Technical',
        beginner_answer: 'Create a test set of questions and expected answers, then check whether the system retrieves the right chunks and produces accurate answers.',
        intermediate_answer: 'Separate retrieval evaluation (Recall@K, MRR, NDCG on golden query-chunk pairs) from generation evaluation (faithfulness/groundedness and answer relevance).',
        expert_answer: 'Track offline regression suites alongside online telemetry—citation hit rate, abstention accuracy, context precision/recall, and user feedback signals—to isolate whether failures stem from chunking, embeddings, or prompting.'
      }
    ]
  },
  {
    match: /frontend/i,
    questions: [
      {
        question: 'How do you diagnose and fix bundle bloat and slow Core Web Vitals (LCP, INP, CLS) in a React/Next.js frontend?',
        category: 'Technical',
        beginner_answer: 'Use smaller packages, lazy-load heavy components, optimize images, and reserve space for content so nothing shifts while loading.',
        intermediate_answer: 'Inspect bundle composition with `@next/bundle-analyzer`, dynamically import non-critical charts/3D views, optimize images with `next/image`, and keep client state updates lightweight for fast INP.',
        expert_answer: 'Profile hydration cost, split vendor chunks, stream above-the-fold HTML via SSR/RSC for low LCP, defer heavy WebGL/canvas initialization off the critical path, and eliminate long tasks blocking main-thread input handling.'
      },
      {
        question: 'When should state live in React local state vs Context vs URL search params vs a server-state cache?',
        category: 'Technical',
        beginner_answer: 'Use local state for single components, Context for shared app state like auth, URL params for filters/tabs, and a cache for fetched API data.',
        intermediate_answer: 'Keep ephemeral UI state local, put shareable navigation/filter state in URL params, use Context for low-frequency globals (theme/session), and use React Query/SWR for server-state deduplication and revalidation.',
        expert_answer: 'Separating client UI state from asynchronous server cache prevents stale synchronization bugs and Context-wide re-render cascades; normalize or selector-scope shared state when update frequency is high.'
      }
    ]
  },
  {
    match: /backend|data|devops|software/i,
    questions: [
      {
        question: 'How do you design idempotent background jobs and handle partial failures across databases and external APIs?',
        category: 'Technical',
        beginner_answer: 'Use unique job IDs so running a job twice does not duplicate data, and retry failed jobs safely.',
        intermediate_answer: 'Persist an idempotency key or status state machine in the database, make writes upserts/conditional updates, and retry transient failures with dead-letter queues for poison messages.',
        expert_answer: 'Use the transactional outbox pattern to atomically commit state changes and enqueue events, enforce consumer idempotency with unique constraints/version checks, and implement bounded exponential backoff with jitter.'
      },
      {
        question: 'Explain the tradeoff between vertical scaling, read replicas, and sharding when a database becomes the bottleneck.',
        category: 'Technical',
        beginner_answer: 'Vertical scaling upgrades one server, read replicas share read traffic, and sharding splits data across multiple database servers.',
        intermediate_answer: 'Optimize queries/indexes and scale vertically first; add read replicas for read-heavy workloads (accepting replication lag); shard only when write throughput or dataset size exceeds a single node.',
        expert_answer: 'Before sharding, exhaust connection pooling, query tuning, caching, and partitioning; sharding introduces cross-shard join/transaction complexity and requires careful shard-key selection to avoid hot spots.'
      }
    ]
  }
];

const GENERAL_SOFTWARE_BANK: InterviewQuestionItem[] = [
  {
    question: 'How do you debug an intermittent production bug that you cannot immediately reproduce locally?',
    category: 'Technical',
    beginner_answer: 'Check error logs, compare environment variables and data differences between local and production, and add targeted logging to narrow down the cause.',
    intermediate_answer: 'Inspect structured logs with request correlation IDs, check recent deployments/dependency changes, isolate race conditions or input edge cases, and reproduce using anonymized production-like state.',
    expert_answer: 'Combine distributed tracing, metrics anomalies, feature-flag bisection, and deterministic replay tests; once root-caused, add a regression test and observability alert before shipping the fix.'
  },
  {
    question: 'What is the difference between authentication and authorization, and how do you secure sensitive environment credentials?',
    category: 'Technical',
    beginner_answer: 'Authentication verifies who the user is, authorization checks what they are allowed to do, and secrets stay in `.env` files excluded from Git.',
    intermediate_answer: 'Authentication establishes identity (OAuth/session/JWT), while authorization enforces permissions per resource/role. Secrets live in server-only environment variables, never prefixed for client bundles or committed to version control.',
    expert_answer: 'Enforce least-privilege IAM/DB credentials, rotate keys on exposure, keep `.env*` out of VCS and client bundles, validate authorization at every service boundary, and isolate secret management via KMS/vaults in production.'
  },
  {
    question: 'Explain time vs space complexity tradeoffs when optimizing a slow API endpoint or data processing pipeline.',
    category: 'Technical',
    beginner_answer: 'Often you can make code run faster by using extra memory (like a hash map or cache) instead of repeating work.',
    intermediate_answer: 'Precomputing lookup maps (O(N) space to turn O(N^2) nested loops into O(N) time), batching I/O, and streaming large files instead of loading everything in memory balance latency against RAM limits.',
    expert_answer: 'Profile CPU vs I/O wait vs heap allocation first; choose streaming parsers, bounded concurrency pools, and appropriate data structures to maximize throughput without triggering GC pauses or OOM kills.'
  }
];

const BEHAVIORAL_BANK: InterviewQuestionItem[] = [
  {
    question: 'Tell me about a challenging technical bug or architecture issue you solved in one of your projects. How did you approach it?',
    category: 'Behavioral',
    beginner_answer: 'Describe the project, what broke, the steps you took to investigate it, and what you learned.',
    intermediate_answer: 'Use STAR: explain the Situation and Task, the systematic debugging Actions you took (isolating logs, testing hypotheses, fixing the root cause), and the measurable Result.',
    expert_answer: 'Frame the incident with root-cause analysis, tradeoffs of your fix vs quick workarounds, and the preventive safeguards (tests, fallbacks, validation) you added afterward.'
  },
  {
    question: 'Describe a time you had to quickly learn an unfamiliar technology or close a skill gap to deliver a project on time.',
    category: 'Behavioral',
    beginner_answer: 'Share a tool or framework you had not used before, how you studied it, and how you applied it to finish your feature.',
    intermediate_answer: 'Detail how you broke down documentation, built a minimal proof-of-concept to validate assumptions, integrated it into the project, and verified edge cases under deadline.',
    expert_answer: 'Highlight how you evaluated technology fit vs risk, accelerated learning through targeted prototypes and peer feedback, and documented patterns so the team could maintain it cleanly.'
  },
  {
    question: 'How do you prioritize tasks and handle scope tradeoffs when facing a tight deadline?',
    category: 'Behavioral',
    beginner_answer: 'Focus on the most important core features first, communicate early if something needs to wait, and finish reliably.',
    intermediate_answer: 'Separate must-have user/business requirements from nice-to-haves, estimate effort transparently, communicate tradeoffs to stakeholders early, and ship a working vertical slice first.',
    expert_answer: 'Apply impact-vs-effort triage, de-risk critical path dependencies upfront, negotiate clean MVP boundaries without sacrificing security/correctness, and log deferred items as tracked follow-ups.'
  },
  {
    question: 'Tell me about a time you disagreed with a teammate or reviewer on a technical approach. How did you resolve it?',
    category: 'Behavioral',
    beginner_answer: 'Listen to their point of view, compare pros and cons calmly, and agree on the best solution for the project.',
    intermediate_answer: 'Focus on objective criteria—performance, maintainability, delivery time—test both options if needed, and align behind the team decision professionally.',
    expert_answer: 'Demonstrate psychological safety and data-driven persuasion: present concrete benchmarks/prototypes, acknowledge valid concerns, co-design a hybrid solution when appropriate, and commit fully once decided.'
  },
  {
    question: 'What project are you most proud of building, and what would you redesign if you rebuilt it for 100x scale?',
    category: 'Behavioral',
    beginner_answer: 'Walk through the project goal, tech stack, your personal contribution, and one improvement you would make for larger scale.',
    intermediate_answer: 'Explain the architecture you built, the key user problem it solved, and concrete scaling upgrades like caching, async queues, automated tests, and monitoring.',
    expert_answer: 'Articulate your original architectural constraints, identify the first bottlenecks under 100x load (DB contention, LLM latency, memory), and propose an incremental evolution plan.'
  }
];

export function generateRoleBasedInterviewQuestions(
  targetRole: string,
  presentSkills: string[],
  missingSkills: string[]
): {
  technical_questions: InterviewQuestionItem[];
  behavioral_questions: InterviewQuestionItem[];
} {
  const role = (targetRole || 'Software Engineer').trim();
  const combinedSkills = [...presentSkills, ...missingSkills];
  const skillsText = combinedSkills.join(' ');

  const selectedTech: InterviewQuestionItem[] = [];
  const seen = new Set<string>();

  const addIfUnique = (item: InterviewQuestionItem) => {
    const key = item.question.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      selectedTech.push(item);
    }
  };

  // 1. Add role-specific questions first
  for (const bank of ROLE_QUESTION_BANKS) {
    if (bank.match.test(role)) {
      for (const q of bank.questions) {
        addIfUnique(q);
      }
    }
  }

  // 2. Add missing-skill targeted questions (high interview priority)
  const missingText = missingSkills.join(' ');
  for (const entry of SKILL_QUESTION_BANK) {
    if (missingText && entry.match.test(missingText) && selectedTech.length < 10) {
      addIfUnique(entry.item);
    }
  }

  // 3. Add present-skill verification questions
  for (const entry of SKILL_QUESTION_BANK) {
    if (skillsText && entry.match.test(skillsText) && selectedTech.length < 10) {
      addIfUnique(entry.item);
    }
  }

  // 4. Fill remaining up to 10 with general software engineering & remaining skill questions
  for (const q of GENERAL_SOFTWARE_BANK) {
    if (selectedTech.length >= 10) break;
    addIfUnique(q);
  }
  for (const entry of SKILL_QUESTION_BANK) {
    if (selectedTech.length >= 10) break;
    addIfUnique(entry.item);
  }

  return {
    technical_questions: selectedTech.slice(0, 10),
    behavioral_questions: BEHAVIORAL_BANK.slice(0, 5),
  };
}

