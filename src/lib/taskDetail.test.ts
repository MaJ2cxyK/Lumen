import { describe, expect, it } from 'vitest';
import { planTaskAction, taskDetailModel } from './taskDetail';
import type { Task, TaskStatus } from './types';

function makeTask(patch: Partial<Task> = {}): Task {
  return {
    id: 'task_1',
    projectId: 'p_1',
    teamId: 'team_1',
    title: 'Task',
    mandate: 'ask',
    workDir: null,
    status: 'inbox',
    priority: 2,
    stageIndex: 0,
    actualTokens: 0,
    actualCostMicros: 0,
    createdAt: 0,
    ...patch,
  };
}

const seats = [{ id: 'seat_1' }];

describe('taskDetailModel', () => {
  const expected: Array<{
    status: TaskStatus;
    canResume: boolean;
    canDispatch: boolean;
    canPause: boolean;
    canCancel: boolean;
    canReassign: boolean;
    reviewLocked: boolean;
    canReset: boolean;
    closed: boolean;
  }> = [
    {
      status: 'inbox',
      canResume: false,
      canDispatch: true,
      canPause: false,
      canCancel: false,
      canReassign: false,
      reviewLocked: false,
      canReset: false,
      closed: false,
    },
    {
      status: 'queued',
      canResume: false,
      canDispatch: true,
      canPause: true,
      canCancel: true,
      canReassign: false,
      reviewLocked: true,
      canReset: false,
      closed: false,
    },
    {
      status: 'running',
      canResume: false,
      canDispatch: false,
      canPause: true,
      canCancel: true,
      canReassign: false,
      reviewLocked: true,
      canReset: false,
      closed: false,
    },
    {
      status: 'waiting_approval',
      canResume: false,
      canDispatch: false,
      canPause: true,
      canCancel: true,
      canReassign: false,
      reviewLocked: true,
      canReset: false,
      closed: false,
    },
    {
      status: 'paused',
      canResume: true,
      canDispatch: true,
      canPause: false,
      canCancel: true,
      canReassign: true,
      reviewLocked: false,
      canReset: true,
      closed: false,
    },
    {
      status: 'blocked',
      canResume: false,
      canDispatch: true,
      canPause: false,
      canCancel: false,
      canReassign: true,
      reviewLocked: false,
      canReset: true,
      closed: false,
    },
    {
      status: 'completed',
      canResume: false,
      canDispatch: true,
      canPause: false,
      canCancel: false,
      canReassign: false,
      reviewLocked: false,
      canReset: true,
      closed: true,
    },
    {
      status: 'cancelled',
      canResume: false,
      canDispatch: true,
      canPause: false,
      canCancel: false,
      canReassign: false,
      reviewLocked: false,
      canReset: true,
      closed: true,
    },
  ];

  it.each(expected)('derives affordances for $status', (row) => {
    const model = taskDetailModel(makeTask({ status: row.status }), seats);
    expect(model).toMatchObject({
      canResume: row.canResume,
      canDispatch: row.canDispatch,
      canPause: row.canPause,
      canCancel: row.canCancel,
      canReassign: row.canReassign,
      reviewLocked: row.reviewLocked,
      canReset: row.canReset,
      closed: row.closed,
    });
  });

  it('requires a team before dispatch', () => {
    expect(taskDetailModel(makeTask({ teamId: null }), seats).canDispatch).toBe(
      false,
    );
  });

  it('requires a seat before reassignment', () => {
    const model = taskDetailModel(makeTask({ status: 'paused' }), []);
    expect(model.canReassign).toBe(false);
  });

  it('treats unknown status as repair-only', () => {
    const model = taskDetailModel(
      makeTask({ status: 'future_status' as TaskStatus }),
      seats,
    );
    expect(model.status.known).toBe(false);
    expect(model.canReset).toBe(true);
    expect(model.canDispatch).toBe(false);
    expect(model.closed).toBe(false);
  });
});

describe('planTaskAction', () => {
  it.each(['dispatch', 'retry', 'resume'] as const)(
    'confirms %s outside an isolated workspace',
    (kind) => {
      expect(planTaskAction(kind, { workDir: null })).toEqual({
        kind,
        target: 'run',
        confirm: true,
      });
      expect(planTaskAction(kind, { workDir: 'D:\\work' })).toEqual({
        kind,
        target: 'run',
        confirm: false,
      });
    },
  );

  it.each(['pause', 'cancel', 'reset'] as const)(
    'routes %s to the task command path',
    (kind) => {
      expect(planTaskAction(kind, { workDir: null })).toEqual({
        kind,
        target: 'task',
        confirm: false,
      });
    },
  );
});
