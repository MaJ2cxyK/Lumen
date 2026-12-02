import { describe, expect, it, vi } from 'vitest';
import { createTaskDetailCommands, type TaskDetailApi } from './taskDetailCommands';

function makeHarness() {
  const log: string[] = [];
  const client = {
    taskDispatch: vi.fn(async () => {
      log.push('api:dispatch');
      return 'snapshot';
    }),
    taskResume: vi.fn(async () => {
      log.push('api:resume');
      return 'snapshot';
    }),
    taskRetryStage: vi.fn(async () => {
      log.push('api:retry');
      return null;
    }),
    taskPause: vi.fn(async () => {
      log.push('api:pause');
    }),
    taskCancel: vi.fn(async () => {
      log.push('api:cancel');
    }),
    taskReset: vi.fn(async () => {
      log.push('api:reset');
    }),
    taskReassign: vi.fn(async () => {
      log.push('api:reassign');
      return 'snapshot';
    }),
    runCancel: vi.fn(async () => {
      log.push('api:cancelRun');
    }),
    runPrompt: vi.fn(async () => {
      log.push('api:prompt');
      return 'prompt';
    }),
    agentsList: vi.fn(async () => {
      log.push('api:agents');
      return [];
    }),
    taskAddNote: vi.fn(async () => {
      log.push('api:addNote');
    }),
    taskMessages: vi.fn(async () => {
      log.push('api:messages');
      return [];
    }),
    taskChecklistSave: vi.fn(async () => {
      log.push('api:checklist');
      return [];
    }),
    taskDependencyAdd: vi.fn(async () => {
      log.push('api:dependencyAdd');
    }),
    taskDependencyRemove: vi.fn(async () => {
      log.push('api:dependencyRemove');
    }),
    taskCreate: vi.fn(async () => {
      log.push('api:create');
      return 'task_new';
    }),
    taskAttachmentAdd: vi.fn(async () => {
      log.push('api:attachmentAdd');
      return {};
    }),
    taskAttachmentDelete: vi.fn(async () => {
      log.push('api:attachmentDelete');
    }),
    taskAttachmentReveal: vi.fn(async () => {
      log.push('api:attachmentReveal');
    }),
    taskReviewDiff: vi.fn(async () => {
      log.push('api:diff');
      return { path: 'a.ts', patch: '', truncated: false, binary: false };
    }),
    taskReviewRevert: vi.fn(async () => {
      log.push('api:revert');
    }),
    taskReviewCommit: vi.fn(async () => {
      log.push('api:commit');
      return 'sha1';
    }),
    taskReviewApply: vi.fn(async () => {
      log.push('api:apply');
      return 'sha2';
    }),
    taskReviewRevertAll: vi.fn(async () => {
      log.push('api:revertAll');
    }),
    taskReviewCleanup: vi.fn(async () => {
      log.push('api:cleanup');
    }),
    taskReviewBranchCreate: vi.fn(async () => {
      log.push('api:branchCreate');
      return 'branch';
    }),
    taskReviewBranchSwitch: vi.fn(async () => {
      log.push('api:branchSwitch');
      return 'branch';
    }),
    taskReviewPr: vi.fn(async () => {
      log.push('api:pr');
      return { mode: 'manual', url: null, command: '', message: '' };
    }),
    taskSnapshotRollback: vi.fn(async () => {
      log.push('api:rollback');
      return 'rolled back';
    }),
  } as unknown as TaskDetailApi;
  const deps = {
    reload: vi.fn(async () => {
      log.push('reload');
    }),
    refreshRuns: vi.fn(async () => {
      log.push('refreshRuns');
    }),
    refreshReview: vi.fn(async () => {
      log.push('refreshReview');
    }),
    refreshNeedsYou: vi.fn(async () => {
      log.push('refreshNeedsYou');
    }),
    refreshMessages: vi.fn(async () => {
      log.push('refreshMessages');
    }),
  };
  return { log, client, deps };
}

describe('taskDetailCommands', () => {
  it('reports the dispatch result before reloading', async () => {
    const { log, client, deps } = makeHarness();
    const commands = createTaskDetailCommands('task_1', deps, client);
    await commands.run.dispatch('task_1', (snapshot) =>
      log.push(`result:${snapshot}`),
    );
    expect(log).toEqual(['api:dispatch', 'result:snapshot', 'reload']);
  });

  it('reloads before refreshing runs after cancelling a run', async () => {
    const { log, client, deps } = makeHarness();
    const commands = createTaskDetailCommands('task_1', deps, client);
    await commands.run.cancelRun('run_1', () => log.push('result'));
    expect(log).toEqual([
      'api:cancelRun',
      'result',
      'reload',
      'refreshRuns',
    ]);
  });

  it('reports the commit sha then refreshes review and attention', async () => {
    const { log, client, deps } = makeHarness();
    const commands = createTaskDetailCommands('task_1', deps, client);
    await commands.review.commit('message', (sha) =>
      log.push(`result:${sha}`),
    );
    expect(log).toEqual([
      'api:commit',
      'result:sha1',
      'refreshReview',
      'refreshNeedsYou',
    ]);
  });

  it('reloads after cleanup refreshes complete', async () => {
    const { log, client, deps } = makeHarness();
    const commands = createTaskDetailCommands('task_1', deps, client);
    await commands.review.cleanup(() => log.push('result'));
    expect(log).toEqual([
      'api:cleanup',
      'result',
      'refreshReview',
      'refreshNeedsYou',
      'reload',
    ]);
  });

  it('reloads and refreshes review after a rollback', async () => {
    const { log, client, deps } = makeHarness();
    const commands = createTaskDetailCommands('task_1', deps, client);
    await commands.review.rollback('snap', (message) =>
      log.push(`result:${message}`),
    );
    expect(log).toEqual([
      'api:rollback',
      'result:rolled back',
      'reload',
      'refreshReview',
    ]);
  });

  it('reloads after creating a branch', async () => {
    const { log, client, deps } = makeHarness();
    const commands = createTaskDetailCommands('task_1', deps, client);
    await commands.review.branchCreate('lumen/task', () => log.push('result'));
    expect(log).toEqual(['api:branchCreate', 'result', 'reload']);
  });

  it('does not refresh after a PR request', async () => {
    const { log, client, deps } = makeHarness();
    const commands = createTaskDetailCommands('task_1', deps, client);
    await commands.review.pr('title', 'body');
    expect(log).toEqual(['api:pr']);
  });

  it('does not reload when a command fails', async () => {
    const { log, client, deps } = makeHarness();
    client.taskDispatch = vi.fn(async () => {
      throw new Error('dispatch failed');
    });
    const commands = createTaskDetailCommands('task_1', deps, client);
    await expect(
      commands.run.dispatch('task_1', () => log.push('result')),
    ).rejects.toThrow('dispatch failed');
    expect(log).toEqual([]);
  });

  it('saves a note before refreshing messages', async () => {
    const { log, client, deps } = makeHarness();
    const commands = createTaskDetailCommands('task_1', deps, client);
    await commands.edit.addNote('task_1', 'content', () => log.push('result'));
    expect(log).toEqual(['api:addNote', 'result', 'refreshMessages']);
  });

  it('reports a dependency result before reloading', async () => {
    const { log, client, deps } = makeHarness();
    const commands = createTaskDetailCommands('task_1', deps, client);
    await commands.edit.addDependency('task_1', 'task_2', () =>
      log.push('result'),
    );
    expect(log).toEqual(['api:dependencyAdd', 'result', 'reload']);
  });

  it('reports one attachment result for a batch', async () => {
    const { log, client, deps } = makeHarness();
    const commands = createTaskDetailCommands('task_1', deps, client);
    await commands.attach.add('task_1', ['a', 'b'], () => log.push('result'));
    expect(log).toEqual([
      'api:attachmentAdd',
      'api:attachmentAdd',
      'result',
      'reload',
    ]);
  });
});
