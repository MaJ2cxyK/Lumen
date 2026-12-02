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

function requireReviewIdle(task: Task | undefined): Task {
  if (!task) throw new Error('任务不存在');
  if (!isTaskStatus(task.status)) {
    throw new Error('任务状态未知，请先重置后再操作隔离工作区');
  }
  if (isReviewLockedStatus(task.status)) {
    throw new Error('任务正在运行，请先停止后再操作隔离工作区');
  }
  return task;
}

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
    case 'task_review': {
      const task = db.tasks.find((t) => t.id === args.taskId);
      if (!task) throw new Error('任务不存在');
      if (!task.workDir) {
        return {
          available: false,
          reason: '未启用隔离工作区，改动直接写入项目目录',
          workDir: null,
          repoRoot: null,
          files: [],
          additions: 0,
          deletions: 0,
          pendingCommits: 0,
          canApply: false,
          truncated: false,
        } as T;
      }
      let review = db.reviews.find((r) => r.taskId === task.id);
      if (!review) {
        review = { taskId: task.id, files: [], pendingCommits: 0, diffs: {} };
        db.reviews.push(review);
        save();
      }
      const files = review.files.map((file) => ({ ...file }));
      const snapshot: ReviewSnapshot = {
        available: true,
        reason: null,
        workDir: task.workDir,
        repoRoot: db.projects.find((p) => p.id === task.projectId)?.path ?? null,
        files,
        additions: files.reduce((sum, file) => sum + file.additions, 0),
        deletions: files.reduce((sum, file) => sum + file.deletions, 0),
        pendingCommits: review.pendingCommits,
        canApply: review.pendingCommits > 0,
        truncated: false,
      };
      return snapshot as T;
    }
    case 'task_review_diff': {
      const review = db.reviews.find((r) => r.taskId === args.taskId);
      const path = String(args.path ?? '');
      if (!review) throw new Error('隔离工作区已不存在');
      const diff: ReviewDiff = {
        path,
        patch: review.diffs[path] ?? '（无差异）',
        truncated: false,
        binary: false,
      };
      return diff as T;
    }
    case 'task_review_revert': {
      const review = db.reviews.find((r) => r.taskId === args.taskId);
      if (!review) throw new Error('隔离工作区已不存在');
      const task = requireReviewIdle(db.tasks.find((t) => t.id === args.taskId));
      review.files = review.files.filter((file) => file.path !== args.path);
      task.reviewPending = review.files.length > 0 || review.pendingCommits > 0;
      save();
      return undefined as T;
    }
    case 'task_review_revert_all': {
      const review = db.reviews.find((r) => r.taskId === args.taskId);
      if (!review) throw new Error('隔离工作区已不存在');
      const task = requireReviewIdle(db.tasks.find((t) => t.id === args.taskId));
      review.files = [];
      task.reviewPending = review.pendingCommits > 0;
      save();
      return undefined as T;
    }
    case 'task_review_commit': {
      const review = db.reviews.find((r) => r.taskId === args.taskId);
      if (!review) throw new Error('隔离工作区已不存在');
      const task = requireReviewIdle(db.tasks.find((t) => t.id === args.taskId));
      if (review.files.length === 0) throw new Error('没有可提交的改动');
      review.files = [];
      review.pendingCommits += 1;
      task.reviewPending = true;
      save();
      trackEvent('task.reviewed', { pendingCommits: review.pendingCommits }, String(args.taskId));
      save();
      return 'c0mm17a' as T;
    }
    case 'task_review_apply': {
      const review = db.reviews.find((r) => r.taskId === args.taskId);
      if (!review) throw new Error('隔离工作区已不存在');
      const task = requireReviewIdle(db.tasks.find((t) => t.id === args.taskId));
      if (review.pendingCommits <= 0) throw new Error('没有待应用的提交');
      review.pendingCommits = 0;
      task.reviewPending = review.files.length > 0;
      save();
      return 'a991c3d' as T;
    }
    case 'task_review_cleanup': {
      const task = requireReviewIdle(db.tasks.find((t) => t.id === args.taskId));
      task.workDir = null;
      task.reviewPending = false;
      db.reviews = db.reviews.filter((r) => r.taskId !== task.id);
      save();
      return undefined as T;
    }
    case 'task_review_branch_info': {
      const task = db.tasks.find((t) => t.id === args.taskId);
      if (!task) throw new Error('任务不存在');
      const available = Boolean(task.workDir);
      const current = available ? `lumen/${task.id.slice(0, 6)}` : null;
      return {
        available,
        reason: available ? null : '分支操作仅用于隔离工作区',
        current,
        detached: false,
        branches: current ? ['main', current] : [],
      } as T;
    }
    case 'task_review_branch_create':
    case 'task_review_branch_switch':
      return String(args.name ?? '') as T;
    case 'task_snapshots':
      return [] as T;
    case 'task_snapshot_rollback':
      return '已回滚到快照（预览模式）' as T;
    case 'task_review_pr':
      return {
        mode: 'manual',
        url: null,
        command:
          'git push -u origin lumen/task\ngh pr create --head lumen/task --title "Lumen 任务交付" --body ""',
        message: '预览模式未调用 gh；请手动执行命令。',
      } as T;
    case 'tool_calls_list': {
      const runIds = new Set(
        db.runs.filter((r) => r.taskId === args.taskId).map((r) => r.id),
      );
      const limit = Number(args.limit ?? 200);
      return db.toolCalls
        .filter((c) => runIds.has(c.runId))
        .sort((a, b) => a.createdAt - b.createdAt)
        .slice(-limit) as T;
    }
    case 'runs_list': {
      const limit = Number(args.limit ?? 100);
      let list = [...db.runs];
      if (args.taskId) list = list.filter((r) => r.taskId === args.taskId);
      return list.sort((a, b) => b.startedAt - a.startedAt).slice(0, limit) as T;
    }
    case 'run_prompt': {
      const run = db.runs.find((r) => r.id === args.runId);
      if (!run) return null as T;
      const task = db.tasks.find((t) => t.id === run.taskId);
      return `【Mock 提示词快照】\n项目：${task?.projectName ?? '未关联'}\n任务：${task?.title ?? '未知任务'}\n席位：${run.seatName ?? '未知'}` as T;
    }
    case 'run_cancel': {
      const run = db.runs.find((r) => r.id === args.runId);
      if (!run) throw new Error('运行记录不存在');
      run.status = 'cancelled';
      run.endedAt = now;
      const task = db.tasks.find((t) => t.id === run.taskId);
      if (task) task.status = 'blocked';
      save();
      emitLocal('run.status', { runId: run.id, status: 'cancelled', taskId: run.taskId });
      return undefined as T;
    }
    case 'run_transcript': {
      const run = db.runs.find((r) => r.id === args.runId);
      const messages = db.messages.filter((m) => m.runId === args.runId);
      const lines: string[] = [];
      if (run) {
        lines.push(
          JSON.stringify({
            type: 'run',
            runId: run.id,
            status: run.status,
            seat: run.seatName,
            agent: run.agentName,
            startedAt: run.startedAt,
          }),
        );
      }
      messages.forEach((m) => {
        lines.push(
          JSON.stringify({
            type: m.kind,
            role: m.role,
            seat: m.seatName,
            agent: m.agentName,
            content: m.content,
            at: m.createdAt,
          }),
        );
      });
      if (run) {
        lines.push(
          JSON.stringify({
            type: 'usage',
            inputTokens: run.inputTokens,
            outputTokens: run.outputTokens,
            costMicros: run.costMicros,
          }),
        );
      }
      const limit = Number(args.limit ?? 200);
      return lines.slice(-limit) as T;
    }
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
