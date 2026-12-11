export type Platform = "FACEBOOK" | "INSTAGRAM";

export type PostStatus =
  | "DRAFT"
  | "PENDING_APPROVAL"
  | "APPROVED"
  | "REJECTED"
  | "SCHEDULED"
  | "QUEUED"
  | "PROCESSING"
  | "PUBLISHED"
  | "FAILED"
  | "CANCELLED";

export type JobStatus =
  | "SCHEDULED"
  | "QUEUED"
  | "PROCESSING"
  | "PUBLISHED"
  | "FAILED"
  | "CANCELLED";

export type Finding = {
  id: string;
  rule: string;
  severity: "block" | "warn" | "info";
  title: string;
  detail: string;
  match?: string;
  suggestion?: string;
  platform?: Platform;
};

export type ComplianceReport = {
  score: number;
  blocking: number;
  warnings: number;
  infos: number;
  passed: boolean;
  findings: Finding[];
  stats: {
    captionLength: number;
    wordCount: number;
    hashtagCount: number;
    emojiCount: number;
    readingTimeSec: number;
  };
  checkedAt: string;
};

export type JobSummary = {
  id: string;
  platform: Platform;
  status: JobStatus;
  runAt: string;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  nextRetryAt: string | null;
  externalId: string | null;
  permalink: string | null;
};

export type PostListItem = {
  id: string;
  title: string;
  topic: string;
  audience: string;
  tone: string;
  caption: string;
  hashtags: string[];
  cta: string | null;
  imageIdea: string | null;
  mediaUrl: string | null;
  platforms: Platform[];
  status: PostStatus;
  scheduledAt: string | null;
  approvedAt: string | null;
  rejectedReason: string | null;
  publishedAt: string | null;
  compliance: ComplianceReport | null;
  complianceScore: number;
  blockingIssues: number;
  version: number;
  aiProvider: string | null;
  aiModel: string | null;
  aiDegraded: boolean;
  createdAt: string;
  updatedAt: string;
  author?: { id: string; name: string; avatarColor: string } | null;
  jobs: JobSummary[];
};

export type AttemptRecord = {
  id: string;
  attemptNumber: number;
  status: "SUCCESS" | "FAILED";
  errorCode: string | null;
  errorMessage: string | null;
  retryable: boolean;
  durationMs: number;
  response: Record<string, unknown> | null;
  createdAt: string;
};

export type JobRecord = JobSummary & {
  postId: string;
  postVersion: number;
  idempotencyKey: string;
  lastErrorCode: string | null;
  simulateFailures: number;
  queueDriver: string;
  lockedAt: string | null;
  lockedBy: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  post: { id: string; title: string; status: PostStatus; version: number } | null;
  attemptsLog: AttemptRecord[];
  publish: { externalPostId: string; permalink: string | null } | null;
};

export type ApprovalRecord = {
  id: string;
  action: "SUBMITTED" | "APPROVED" | "REJECTED" | "EDITED" | "REOPENED";
  comment: string | null;
  fromStatus: PostStatus | null;
  toStatus: PostStatus | null;
  snapshot: Record<string, unknown> | null;
  createdAt: string;
  actor: { id: string; name: string; avatarColor: string; role: string } | null;
};

export type PublishRecord = {
  id: string;
  platform: Platform;
  externalPostId: string;
  permalink: string | null;
  provider: string;
  publishedAt: string;
};

export type PostDetail = Omit<PostListItem, "author" | "jobs"> & {
  author: { id: string; name: string; email: string; avatarColor: string } | null;
  aiRunId: string | null;
  approvals: ApprovalRecord[];
  jobs: JobRecord[];
  publishes: PublishRecord[];
};

export type ActivityRecord = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  actor?: { id: string; name: string; avatarColor: string } | null;
};

export type PostDetailResponse = {
  post: PostDetail;
  aiRun: AiRunRecord | null;
  latestRuns: AiRunRecord[];
  activity: ActivityRecord[];
};

export type JobsListResponse = {
  items: JobRecord[];
  pagination: { page: number; limit: number; total: number; pages: number };
  counts: Record<string, number>;
};

export type JobDetailRecord = Omit<JobRecord, "post"> & {
  post: {
    id: string;
    title: string;
    status: PostStatus;
    version: number;
    approvedAt: string | null;
  } | null;
};

export type AiStep = {
  id: string;
  label: string;
  status: "ok" | "skipped" | "failed";
  durationMs: number;
  summary: string;
  meta?: Record<string, unknown>;
};

export type AiRunRecord = {
  id: string;
  provider: string;
  model: string;
  status: string;
  latencyMs: number;
  findingsCount: number;
  degraded: boolean;
  createdAt: string;
  steps: AiStep[] | null;
  promptTokens: number;
  outputTokens: number;
  error: string | null;
};

export type GenerationResponse = {
  content: {
    caption: string;
    hashtags: string[];
    cta: string;
    imageIdea: string;
    claims: string[];
  };
  compliance: ComplianceReport;
  aiRunId: string | null;
  provider: string;
  model: string;
  offline: boolean;
  degraded: boolean;
  steps: AiStep[];
  usage: { promptTokens: number; outputTokens: number };
  latencyMs: number;
  notice?: string;
  post?: PostListItem | null;
};

export type DashboardData = {
  generatedAt: string;
  totals: {
    posts: number;
    scheduled: number;
    published: number;
    failedJobs: number;
    drafts: number;
    pendingApproval: number;
    activeJobs: number;
    inFlight: number;
  };
  weekly: { published: number; previous: number; changePct: number };
  statusCounts: Record<string, number>;
  jobCounts: Record<string, number>;
  trend: Array<{ day: string; count: number }>;
  recentPosts: PostListItem[];
  recentJobs: Array<{
    id: string;
    platform: Platform;
    status: JobStatus;
    attempts: number;
    lastError: string | null;
    runAt: string;
    updatedAt: string;
    post: { id: string; title: string; status: PostStatus };
  }>;
  activity: Array<{
    id: string;
    action: string;
    entityType: string;
    entityId: string | null;
    metadata: Record<string, unknown> | null;
    createdAt: string;
    actor: { id: string; name: string; avatarColor: string } | null;
  }>;
  upcoming: Array<{
    id: string;
    title: string;
    scheduledAt: string | null;
    platforms: Platform[];
    jobs: Array<{ platform: Platform; status: JobStatus }>;
  }>;
  ai: { runs30d: number; avgLatencyMs: number; tokens: number };
};

export type WorkspaceRecord = {
  id: string;
  name: string;
  slug: string;
  businessName: string;
  businessDescription: string;
  industry: string | null;
  website: string | null;
  targetAudience: string | null;
  defaultTone: string;
  brandKeywords: string[];
  bannedPhrases: string[];
  timezone: string;
};

export type AiStatusResponse = {
  ai: {
    activeProvider: string;
    model: string;
    offline: boolean;
    configuredProviders: string[];
    requestedProvider: string;
    notice?: string;
  };
  queue: { driver: string; configured: string };
  publisher: { provider: string; simulated: boolean; failureRate: number };
  config: {
    appUrl: string;
    workerName: string;
    jobPolicy: { maxAttempts: number; backoffBaseMs: number; backoffMaxMs: number };
  };
  recentRuns: Array<{
    id: string;
    provider: string;
    model: string;
    status: string;
    latencyMs: number;
    findingsCount: number;
    degraded: boolean;
    createdAt: string;
  }>;
};
