import type {
  Agent,
  AgentStat,
  AppInfo,
  AppSettings,
  Approval,
  ApprovalRule,
  Attachment,
  BackupFile,
  Budget,
  ChecklistItem,
  DashboardSummary,
  DetectedCli,
  EventItem,
  ExtensionItem,
  Message,
  Project,
  Provider,
  ReviewDiff,
  ReviewFile,
  ReviewSnapshot,
  Run,
  ScopedUsage,
  Seat,
  Task,
  TaskDependency,
  Team,
  TeamTemplate,
  ToolCall,
  UsagePoint,
  UsageSummary,
} from './types';
import {
  canCancelStatus,
  canChangeManualStatus,
  canDispatchStatus,
  canReassignStatus,
  canResetStatus,
  canResumeStatus,
  canRetryStatus,
  isActiveStatus,
  isReviewLockedStatus,
  isTaskStatus,
  needsYouTask,
} from './taskLifecycle';
import { emitLocal } from './events';
import {
  DAY,
  load,
  mockBackups,
  save,
  saveMockBackups,
  uid,
  type MockDB,
} from './preview/store';
import { createPreviewContext } from './preview/context';
import { findPreviewHandler } from './preview/registry';
import { trackEvent } from './preview/telemetry';
import { agentNameById } from './preview/usage';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function mockInvoke<T>(cmd: string, rawArgs?: Record<string, unknown>): Promise<T> {
  await delay(50 + Math.random() * 90);
  const db = load();
  const args = (rawArgs ?? {}) as Record<string, any>;
  const now = Date.now();

  const previewHandler = findPreviewHandler(cmd);
  if (previewHandler) {
    return previewHandler(createPreviewContext(db, now), args) as T;
  }

  switch (cmd) {
    default:
      throw new Error(`未实现的命令：${cmd}`);
  }
}

export { resetMockData } from './preview/store';
