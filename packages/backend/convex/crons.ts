import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Poll Messenger conversations as a fallback when Meta webhook delivery is delayed or missed.
crons.interval(
  "facebook-webhook-gap-fallback",
  { minutes: 1 },
  internal.private.socialWatchdog.pollFacebookWebhookGapFallback,
);

// Reconcile KB file statuses when RAG indexing completed asynchronously.
crons.interval(
  "knowledge-file-status-reconcile",
  { minutes: 1 },
  (internal as any).private.files.reconcilePendingKnowledgeFiles,
  { limit: 30 },
);

export default crons;
