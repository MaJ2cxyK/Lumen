import { isReviewLockedStatus, isTaskStatus } from '../taskLifecycle';
import type { ReviewDiff, ReviewSnapshot, Task } from '../types';
import type { PreviewCommand } from './commands';
import type { PreviewContext } from './context';

export const REVIEW_COMMANDS = [
  'task_review',
  'task_review_diff',
  'task_review_revert',
  'task_review_revert_all',
  'task_review_commit',
  'task_review_apply',
  'task_review_cleanup',
  'task_review_branch_info',
  'task_review_branch_create',
  'task_review_branch_switch',
  'task_snapshots',
  'task_snapshot_rollback',
  'task_review_pr',
] as const satisfies readonly PreviewCommand[];

/** Mirrors the backend review guard: unknown or active tasks fail closed. */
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

export function handleReview(
  ctx: PreviewContext,
  cmd: PreviewCommand,
  args: Record<string, any>,
): unknown {
  const { db, save, trackEvent } = ctx;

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
        };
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
      return snapshot;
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
      return diff;
    }
    case 'task_review_revert': {
      const review = db.reviews.find((r) => r.taskId === args.taskId);
      if (!review) throw new Error('隔离工作区已不存在');
      const task = requireReviewIdle(
        db.tasks.find((t) => t.id === args.taskId),
      );
      review.files = review.files.filter((file) => file.path !== args.path);
      task.reviewPending =
        review.files.length > 0 || review.pendingCommits > 0;
      save();
      return undefined;
    }
    case 'task_review_revert_all': {
      const review = db.reviews.find((r) => r.taskId === args.taskId);
      if (!review) throw new Error('隔离工作区已不存在');
      const task = requireReviewIdle(
        db.tasks.find((t) => t.id === args.taskId),
      );
      review.files = [];
      task.reviewPending = review.pendingCommits > 0;
      save();
      return undefined;
    }
    case 'task_review_commit': {
      const review = db.reviews.find((r) => r.taskId === args.taskId);
      if (!review) throw new Error('隔离工作区已不存在');
      const task = requireReviewIdle(
        db.tasks.find((t) => t.id === args.taskId),
      );
      if (review.files.length === 0) throw new Error('没有可提交的改动');
      review.files = [];
      review.pendingCommits += 1;
      task.reviewPending = true;
      save();
      trackEvent(
        'task.reviewed',
        { pendingCommits: review.pendingCommits },
        String(args.taskId),
      );
      save();
      return 'c0mm17a';
    }
    case 'task_review_apply': {
      const review = db.reviews.find((r) => r.taskId === args.taskId);
      if (!review) throw new Error('隔离工作区已不存在');
      const task = requireReviewIdle(
        db.tasks.find((t) => t.id === args.taskId),
      );
      if (review.pendingCommits <= 0) throw new Error('没有待应用的提交');
      review.pendingCommits = 0;
      task.reviewPending = review.files.length > 0;
      save();
      return 'a991c3d';
    }
    case 'task_review_cleanup': {
      const task = requireReviewIdle(
        db.tasks.find((t) => t.id === args.taskId),
      );
      task.workDir = null;
      task.reviewPending = false;
      db.reviews = db.reviews.filter((r) => r.taskId !== task.id);
      save();
      return undefined;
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
      };
    }
    case 'task_review_branch_create':
    case 'task_review_branch_switch':
      return String(args.name ?? '');
    case 'task_snapshots':
      return [];
    case 'task_snapshot_rollback':
      return '已回滚到快照（预览模式）';
    case 'task_review_pr':
      return {
        mode: 'manual',
        url: null,
        command:
          'git push -u origin lumen/task\ngh pr create --head lumen/task --title "Lumen 任务交付" --body ""',
        message: '预览模式未调用 gh；请手动执行命令。',
      };
    default:
      throw new Error(`unhandled review command: ${cmd}`);
  }
}
