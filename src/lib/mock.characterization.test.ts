import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CommandName } from './commandNames';
import { mockInvoke, resetMockData } from './mock';
import type { Approval, Project, Task, TaskPage } from './types';

describe('browser preview characterization', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMockData();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('serves seeded projects and task pages', async () => {
    const projects = await mockInvoke<Project[]>('projects_list');
    expect(projects.map((project) => project.id)).toEqual(['p_demo']);

    const page = await mockInvoke<TaskPage>('tasks_page', { limit: 10 });
    expect(page.total).toBe(2);
    expect(page.items.map((task) => task.id).sort()).toEqual([
      'task_demo_1',
      'task_demo_2',
    ]);
  });

  it('creates and updates a task', async () => {
    const id = await mockInvoke<string>('task_create', {
      projectId: 'p_demo',
      title: 'Characterization task',
      description: 'Created by the preview characterization test.',
      priority: 9,
    });

    const created = await mockInvoke<Task>('task_get', { id });
    expect(created).toMatchObject({
      id,
      title: 'Characterization task',
      status: 'inbox',
      priority: 9,
    });

    await mockInvoke('task_update', {
      id,
      patch: { title: 'Updated characterization task' },
    });
    const updated = await mockInvoke<Task>('task_get', { id });
    expect(updated.title).toBe('Updated characterization task');
  });

  it('runs a dispatched task through the preview simulator', async () => {
    const id = await mockInvoke<string>('task_create', {
      projectId: 'p_demo',
      teamId: 't_demo',
      title: 'Simulated task',
      priority: 2,
    });

    vi.useFakeTimers();
    const dispatched = mockInvoke('task_dispatch', { taskId: id });
    await vi.advanceTimersByTimeAsync(4000);
    await dispatched;

    const taskPromise = mockInvoke<Task>('task_get', { id });
    await vi.advanceTimersByTimeAsync(200);
    const task = await taskPromise;
    expect(task.status).toBe('completed');
    expect(task.actualTokens).toBeGreaterThan(0);
  });

  it('lists and decides seeded approvals', async () => {
    expect(await mockInvoke<number>('approvals_pending')).toBe(2);

    const pending = await mockInvoke<Approval[]>('approvals_list', {
      status: 'pending',
    });
    expect(pending.map((approval) => approval.id)).toEqual([
      'ap_tool',
      'ap_stage',
    ]);

    await mockInvoke('approval_decide', {
      approvalId: 'ap_stage',
      approve: true,
      note: 'Characterization approval.',
    });
    expect(await mockInvoke<number>('approvals_pending')).toBe(1);

    const approved = await mockInvoke<Approval[]>('approvals_list', {
      status: 'approved',
    });
    expect(approved.some((approval) => approval.id === 'ap_stage')).toBe(true);
  });

  it('rejects commands that are not registered', async () => {
    await expect(mockInvoke('no_such_command' as CommandName)).rejects.toThrow(
      '未实现的命令：no_such_command',
    );
  });
});
