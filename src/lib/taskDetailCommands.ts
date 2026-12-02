import { api } from './api';

export interface TaskDetailCommandDeps {
  reload: () => Promise<void>;
  refreshRuns: () => Promise<void>;
  refreshReview: () => Promise<void>;
  refreshNeedsYou: () => Promise<void>;
}

export type TaskDetailApi = Pick<
  typeof api,
  | 'taskDispatch'
  | 'taskResume'
  | 'taskRetryStage'
  | 'taskPause'
  | 'taskCancel'
  | 'taskReset'
  | 'taskReassign'
  | 'runCancel'
  | 'runPrompt'
  | 'taskReviewDiff'
  | 'taskReviewRevert'
  | 'taskReviewCommit'
  | 'taskReviewApply'
  | 'taskReviewRevertAll'
  | 'taskReviewCleanup'
  | 'taskReviewBranchCreate'
  | 'taskReviewBranchSwitch'
  | 'taskReviewPr'
  | 'taskSnapshotRollback'
>;

async function report<T>(
  call: Promise<T>,
  onResult?: (result: T) => void,
): Promise<T> {
  const result = await call;
  onResult?.(result);
  return result;
}

/**
 * Command orchestration for the task detail page. The page supplies UI
 * feedback through `onResult`, which runs after the command succeeds and
 * before any refresh, preserving the original toast/modal ordering.
 */
export function createTaskDetailCommands(
  id: string,
  deps: TaskDetailCommandDeps,
  client: TaskDetailApi = api,
) {
  return {
    run: {
      dispatch: async (
        taskId: string,
        onResult?: (snapshot: string | null) => void,
      ) => {
        const snapshot = await report(client.taskDispatch(taskId), onResult);
        await deps.reload();
        return snapshot;
      },
      resume: async (
        taskId: string,
        onResult?: (snapshot: string | null) => void,
      ) => {
        const snapshot = await report(client.taskResume(taskId), onResult);
        await deps.reload();
        return snapshot;
      },
      retry: async (
        taskId: string,
        onResult?: (snapshot: string | null) => void,
      ) => {
        const snapshot = await report(client.taskRetryStage(taskId), onResult);
        await deps.reload();
        return snapshot;
      },
      pause: async (taskId: string, onResult?: () => void) => {
        await report(client.taskPause(taskId), onResult);
        await deps.reload();
      },
      cancel: async (taskId: string, onResult?: () => void) => {
        await report(client.taskCancel(taskId), onResult);
        await deps.reload();
      },
      reset: async (taskId: string, onResult?: () => void) => {
        await report(client.taskReset(taskId), onResult);
        await deps.reload();
      },
      reassign: async (
        taskId: string,
        agentId: string,
        onResult?: (snapshot: string | null) => void,
      ) => {
        const snapshot = await report(
          client.taskReassign(taskId, agentId),
          onResult,
        );
        await deps.reload();
        return snapshot;
      },
      cancelRun: async (runId: string, onResult?: () => void) => {
        await report(client.runCancel(runId), onResult);
        await Promise.all([deps.reload(), deps.refreshRuns()]);
      },
      prompt: (runId: string) => client.runPrompt(runId),
    },
    review: {
      diff: (path: string) => client.taskReviewDiff(id, path),
      revert: async (path: string, onResult?: () => void) => {
        await report(client.taskReviewRevert(id, path), onResult);
        await deps.refreshReview();
        await deps.refreshNeedsYou();
      },
      commit: async (message: string, onResult?: (sha: string) => void) => {
        const sha = await report(
          client.taskReviewCommit(id, message),
          onResult,
        );
        await deps.refreshReview();
        await deps.refreshNeedsYou();
        return sha;
      },
      apply: async (onResult?: (sha: string) => void) => {
        const sha = await report(client.taskReviewApply(id), onResult);
        await deps.refreshReview();
        await deps.refreshNeedsYou();
        return sha;
      },
      revertAll: async (onResult?: () => void) => {
        await report(client.taskReviewRevertAll(id), onResult);
        await deps.refreshReview();
        await deps.refreshNeedsYou();
      },
      cleanup: async (onResult?: () => void) => {
        await report(client.taskReviewCleanup(id), onResult);
        await deps.refreshReview();
        await deps.refreshNeedsYou();
        await deps.reload();
      },
      branchCreate: async (name: string, onResult?: () => void) => {
        await report(client.taskReviewBranchCreate(id, name), onResult);
        await deps.reload();
      },
      branchSwitch: async (name: string, onResult?: () => void) => {
        await report(client.taskReviewBranchSwitch(id, name), onResult);
        await deps.reload();
      },
      pr: (title: string, body: string) =>
        client.taskReviewPr(id, title, body),
      rollback: async (path: string, onResult?: (message: string) => void) => {
        const message = await report(
          client.taskSnapshotRollback(id, path),
          onResult,
        );
        await Promise.all([deps.reload(), deps.refreshReview()]);
        return message;
      },
    },
  };
}
