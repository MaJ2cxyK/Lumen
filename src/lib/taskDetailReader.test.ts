import { describe, expect, it, vi } from 'vitest';
import { loadTaskDetail, type TaskDetailReaderApi } from './taskDetailReader';
import type { Task } from './types';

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

function makeHarness(task: Task) {
  const log: string[] = [];
  const client = {
    taskGet: vi.fn(async () => {
      log.push('taskGet');
      return task;
    }),
    taskMessages: vi.fn(async () => {
      log.push('taskMessages');
      return [];
    }),
    runsList: vi.fn(async () => {
      log.push('runsList');
      return [];
    }),
    seatsList: vi.fn(async () => {
      log.push('seatsList');
      return [
        { id: 's2', orderIndex: 2 },
        { id: 's0', orderIndex: 0 },
      ];
    }),
    toolCallsList: vi.fn(async () => {
      log.push('toolCallsList');
      return [];
    }),
    taskChildren: vi.fn(async () => {
      log.push('taskChildren');
      return [];
    }),
    taskDependencies: vi.fn(async () => {
      log.push('taskDependencies');
      return [];
    }),
    taskChecklistGet: vi.fn(async () => {
      log.push('taskChecklistGet');
      return [];
    }),
    taskAttachments: vi.fn(async () => {
      log.push('taskAttachments');
      return [];
    }),
    tasksList: vi.fn(async () => {
      log.push('tasksList');
      return [task, makeTask({ id: 'task_2' })];
    }),
    taskReviewBranchInfo: vi.fn(async () => {
      log.push('taskReviewBranchInfo');
      return {
        available: false,
        reason: null,
        current: null,
        detached: false,
        branches: [],
      };
    }),
    taskSnapshots: vi.fn(async () => {
      log.push('taskSnapshots');
      return [];
    }),
  } as unknown as TaskDetailReaderApi;
  return { log, client };
}

const options = {};

describe('loadTaskDetail', () => {
  it('reports the task before the parallel loads', async () => {
    const task = makeTask();
    const { log, client } = makeHarness(task);
    await loadTaskDetail(
      'task_1',
      { onTask: () => log.push('onTask') },
      client,
    );
    expect(log.slice(0, 2)).toEqual(['taskGet', 'onTask']);
  });

  it('normalizes seat order and excludes the current task from project tasks', async () => {
    const task = makeTask();
    const { client } = makeHarness(task);
    const data = await loadTaskDetail('task_1', options, client);
    expect(data.seats.map((seat) => seat.id)).toEqual(['s0', 's2']);
    expect(data.projectTasks.map((item) => item.id)).toEqual(['task_2']);
  });

  it('skips the seat query when the task has no team', async () => {
    const task = makeTask({ teamId: null });
    const { client } = makeHarness(task);
    const data = await loadTaskDetail('task_1', options, client);
    expect(client.seatsList).not.toHaveBeenCalled();
    expect(data.seats).toEqual([]);
  });
});
