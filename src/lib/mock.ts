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
    case 'approvals_list': {
      let list = [...db.approvals];
      if (args.status) list = list.filter((a) => a.status === args.status);
      return list
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((a) => ({
          ...a,
          taskTitle: db.tasks.find((t) => t.id === a.taskId)?.title ?? a.taskTitle ?? null,
        })) as T;
    }
    case 'approvals_pending':
      return db.approvals.filter((a) => a.status === 'pending').length as T;
    case 'approval_decide': {
      const approval = db.approvals.find((a) => a.id === args.approvalId);
      if (!approval) throw new Error('审批不存在');
      if (approval.status !== 'pending') throw new Error('该审批已处理');
      approval.status = args.approve ? 'approved' : 'denied';
      approval.decidedBy = 'user';
      approval.decisionNote = args.note ? String(args.note) : '';
      approval.decidedAt = now;

      if (args.remember && approval.type === 'tool_permission') {
        const detail = approval.detail as Record<string, any>;
        const tool = detail?.toolName;
        if (tool) {
          const matcher: Record<string, unknown> = { tool };
          const command = detail?.toolInput?.command;
          if (tool === 'Bash' && typeof command === 'string') {
            matcher.commandContains = command.split(/\s+/).slice(0, 2).join(' ');
          }
          db.rules.unshift({
            id: uid('r'),
            scopeType: 'global',
            scopeId: null,
            match: matcher,
            action: args.approve ? 'allow' : 'deny',
            priority: 10,
            enabled: true,
            createdAt: now,
          });
        }
      }

      if (approval.type === 'stage_gate' && approval.taskId) {
        const task = db.tasks.find((t) => t.id === approval.taskId);
        const detail = approval.detail as Record<string, any>;
        if (task) {
          if (args.approve) {
            task.status = 'running';
            task.stageIndex = Number(detail?.nextStageIndex ?? task.stageIndex + 1);
          } else {
            task.status = 'blocked';
          }
          emitLocal('task.updated', {
            taskId: task.id,
            status: task.status,
            stageIndex: task.stageIndex,
          });
        }
      }
      save();
      trackEvent(
        'approval.decided',
        { approvalId: approval.id, approved: Boolean(args.approve), remember: Boolean(args.remember) },
        approval.taskId,
      );
      save();
      emitLocal('approval.decided', { approvalId: approval.id, approved: Boolean(args.approve) });
      emitLocal('approvals.changed', {});
      return undefined as T;
    }
    case 'approval_rules_list':
      return [...db.rules].sort((a, b) => a.priority - b.priority) as T;
    case 'approval_rule_upsert': {
      const action = String(args.action ?? 'ask');
      if (!['allow', 'deny', 'ask'].includes(action)) {
        throw new Error('规则动作必须是 allow/deny/ask');
      }
      const matcher = (args.matcher ?? {}) as Record<string, unknown>;
      if (!matcher.tool && !matcher.commandContains && !matcher.pathGlob) {
        throw new Error('请至少填写工具、命令或路径条件');
      }
      const existing = args.id ? db.rules.find((r) => r.id === args.id) : undefined;
      const rule: ApprovalRule = {
        id: existing?.id ?? uid('r'),
        scopeType: 'global',
        scopeId: null,
        match: matcher,
        action,
        priority: Number(args.priority ?? 100),
        enabled: existing?.enabled ?? true,
        createdAt: existing?.createdAt ?? now,
      };
      if (existing) db.rules = db.rules.map((r) => (r.id === existing.id ? rule : r));
      else db.rules.unshift(rule);
      save();
      return rule.id as T;
    }
    case 'approval_rule_toggle': {
      const rule = db.rules.find((r) => r.id === args.id);
      if (!rule) throw new Error('规则不存在');
      rule.enabled = Boolean(args.enabled);
      save();
      return undefined as T;
    }
    case 'approval_rule_delete': {
      db.rules = db.rules.filter((r) => r.id !== args.id);
      save();
      return undefined as T;
    }
    default:
      throw new Error(`未实现的命令：${cmd}`);
  }
}

export { resetMockData } from './preview/store';
