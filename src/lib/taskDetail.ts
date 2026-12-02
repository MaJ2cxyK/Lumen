import type { Task } from './types';
import {
  canCancelStatus,
  canDispatchStatus,
  canPauseStatus,
  canReassignStatus,
  canResetStatus,
  canResumeStatus,
  isActiveStatus,
  isReviewLockedStatus,
  statusDescriptor,
  type TaskStatusDescriptor,
} from './taskLifecycle';

export type TaskRunAction = 'dispatch' | 'retry' | 'resume';
export type TaskAction = TaskRunAction | 'pause' | 'cancel' | 'reset';

export interface TaskDetailModel {
  status: TaskStatusDescriptor;
  closed: boolean;
  currentIndex: number;
  running: boolean;
  paused: boolean;
  canResume: boolean;
  canDispatch: boolean;
  canPause: boolean;
  canCancel: boolean;
  canReassign: boolean;
  reviewLocked: boolean;
  canReset: boolean;
}

/** Read model for the task detail view: the view should not re-derive legality. */
export function taskDetailModel(
  task: Task,
  seats: readonly { id: string }[],
): TaskDetailModel {
  const status = statusDescriptor(task.status);
  return {
    status,
    closed: status.stage === 'closed',
    currentIndex: task.stageIndex,
    running: isActiveStatus(task.status),
    paused: task.status === 'paused',
    canResume: canResumeStatus(task.status),
    canDispatch: Boolean(task.teamId) && canDispatchStatus(task.status),
    canPause: canPauseStatus(task.status),
    canCancel: canCancelStatus(task.status),
    canReassign: canReassignStatus(task.status) && seats.length > 0,
    reviewLocked: isReviewLockedStatus(task.status),
    canReset: task.status !== 'inbox' && canResetStatus(task.status),
  };
}

export type TaskActionPlan =
  | { kind: TaskRunAction; target: 'run'; confirm: boolean }
  | {
      kind: 'pause' | 'cancel' | 'reset';
      target: 'task';
      confirm: false;
    };

/**
 * Run actions outside an isolated workspace mutate the project directly, so
 * they must ask for confirmation first. Other actions go straight to the task
 * command path.
 */
export function planTaskAction(
  kind: TaskAction,
  task: Pick<Task, 'workDir'>,
): TaskActionPlan {
  if (kind === 'dispatch' || kind === 'retry' || kind === 'resume') {
    return { kind, target: 'run', confirm: !task.workDir };
  }
  return { kind, target: 'task', confirm: false };
}
