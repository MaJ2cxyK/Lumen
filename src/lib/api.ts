import { isTauri } from './env';
import { tr } from './i18nCore';
import { mockInvoke } from './mock';
import type { CallArgs, CommandResults } from './commandArgs';
import type { CommandName } from './commandNames';
import type { AgentStat, AppSettings, ChecklistItem } from './types';

function clean(args: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(args)) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}

async function call<C extends CommandName>(cmd: C, ...rest: CallArgs<C>): Promise<CommandResults[C]> {
  const payload = clean((rest[0] as Record<string, unknown> | undefined) ?? {});
  if (isTauri) {
    const { invoke } = await import('@tauri-apps/api/core');
    return invoke<CommandResults[C]>(cmd, payload);
  }
  return mockInvoke<CommandResults[C]>(cmd, payload);
}

export interface BudgetInput {
  id?: string;
  scopeType: string;
  scopeId?: string | null;
  unit: string;
  period: string;
  limitValue: number;
  warnPct?: number;
  hardStop: boolean;
  enabled?: boolean;
}

export interface RuleInput {
  id?: string;
  matcher: Record<string, unknown>;
  action: string;
  priority?: number;
}

export const api = {
  appInfo: () => call('app_info'),
  setBackendLang: (lang: 'zh' | 'en') => call('set_backend_lang', { lang }),
  settingsGet: () => call('app_settings_get'),
  settingsSave: (settings: AppSettings) => call('app_settings_save', { settings }),
  openDataDir: () => call('open_data_dir'),
  dataExport: () => call('data_export'),
  dataBackup: () => call('data_backup'),
  backupsList: () => call('backups_list'),
  dataRestore: (name: string) => call('data_restore', { name }),
  openBackupDir: () => call('open_backup_dir'),
  cliDetect: (withVersion = true) => call('cli_detect', { withVersion }),
  cliInstall: (name: string) => call('cli_install', { name }),
  cliLatestVersions: (names: string[]) => call('cli_latest_versions', { names }),
  sandboxProbe: () => call('sandbox_probe'),

  agentsList: () => call('agents_list'),
  agentCreate: (input: {
    name: string;
    adapter: string;
    command: string;
    model?: string;
    args?: string[];
    providerId?: string;
  }) => call('agent_create', { ...input }),
  agentUpdate: (input: {
    id: string;
    name: string;
    command: string;
    model?: string;
    args?: string[];
    providerId?: string;
  }) => call('agent_update', { ...input }),
  agentDelete: (id: string) => call('agent_delete', { id }),

  providersList: () => call('providers_list'),
  providerUpsert: (input: {
    id?: string;
    name: string;
    protocol: string;
    baseUrl: string;
    model?: string;
    models?: string[];
    apiKey?: string;
    enabled?: boolean;
  }) => call('provider_upsert', { ...input, enabled: input.enabled ?? true }),
  providerDelete: (id: string) => call('provider_delete', { id }),
  providerTest: (id: string) => call('provider_test', { id }),
  providerModels: (input: {
    id?: string;
    protocol: string;
    baseUrl: string;
    apiKey?: string;
  }) => call('provider_models', input),

  extensionsList: () => call('extensions_list'),
  extensionUpsert: (input: {
    id?: string;
    kind: string;
    name: string;
    description?: string;
    config: Record<string, unknown>;
    enabled?: boolean;
  }) => call('extension_upsert', { ...input, enabled: input.enabled ?? true }),
  extensionToggle: (id: string, enabled: boolean) =>
    call('extension_toggle', { id, enabled }),
  extensionDelete: (id: string) => call('extension_delete', { id }),
  extensionsHealth: () => call('extensions_health'),

  projectsList: () => call('projects_list'),
  projectGitCheck: (path: string) => call('project_git_check', { path }),
  projectCreate: (input: {
    name: string;
    path: string;
    kind: string;
    description?: string;
  }) => call('project_create', { ...input }),
  projectUpdate: (input: {
    id: string;
    name: string;
    path: string;
    kind: string;
    description?: string;
  }) => call('project_update', { ...input }),
  projectDelete: (id: string) => call('project_delete', { id }),

  teamTemplates: () => call('team_templates'),
  teamsList: (projectId?: string) => call('teams_list', { projectId }),
  teamCreate: (input: {
    projectId: string;
    name: string;
    templateKey: string;
    description?: string;
  }) => call('team_create', { ...input }),
  teamDelete: (id: string) => call('team_delete', { id }),

  seatsList: (teamId: string) => call('seats_list', { teamId }),
  seatAssign: (seatId: string, agentId?: string | null) =>
    call('seat_assign', { seatId, agentId: agentId ?? null }),
  seatUpdate: (input: {
    seatId: string;
    roleName: string;
    responsibility?: string;
    gate: boolean;
  }) => call('seat_update', { ...input }),
  seatReorder: (teamId: string, seatIds: string[]) =>
    call('seat_reorder', { teamId, seatIds }),
  seatAutoAssign: (teamId: string) => call('seat_auto_assign', { teamId }),

  tasksList: (filter?: { projectId?: string; status?: string }) =>
    call('tasks_list', { ...filter }),
  tasksPage: (filter?: {
    projectId?: string;
    status?: string;
    query?: string;
    attentionOnly?: boolean;
    cursor?: string;
    limit?: number;
  }) => call('tasks_page', { ...filter }),
  taskGet: (taskId: string) => call('task_get', { id: taskId }),
  taskCreate: (input: {
    projectId: string;
    teamId?: string | null;
    title: string;
    description?: string;
    acceptance?: string;
    model?: string;
    reasoning?: string;
    mandate?: string;
    isolated?: boolean;
    priority?: number;
    parentId?: string | null;
  }) => call('task_create', { ...input }),
  taskUpdate: (
    id: string,
    patch: {
      title?: string;
      description?: string;
      acceptance?: string;
      priority?: number;
      status?: string;
      teamId?: string;
    },
  ) => call('task_update', { id, patch }),
  taskDelete: (id: string) => call('task_delete', { id }),
  taskDispatch: (taskId: string) => call('task_dispatch', { taskId }),
  taskCancel: (taskId: string) => call('task_cancel', { taskId }),
  taskReset: (taskId: string) => call('task_reset', { taskId }),
  taskPause: (taskId: string) => call('task_pause', { taskId }),
  taskResume: (taskId: string) => call('task_resume', { taskId }),
  taskReassign: (taskId: string, agentId: string) =>
    call('task_reassign', { taskId, agentId }),
  taskRetryStage: (taskId: string) => call('task_retry_stage', { taskId }),
  taskChildren: (taskId: string) => call('task_children', { taskId }),
  taskDependencies: (taskId: string) =>
    call('task_dependencies', { taskId }),
  taskDependencyAdd: (taskId: string, dependsOnId: string) =>
    call('task_dependency_add', { taskId, dependsOnId }),
  taskDependencyRemove: (taskId: string, dependsOnId: string) =>
    call('task_dependency_remove', { taskId, dependsOnId }),
  taskChecklistGet: (taskId: string) =>
    call('task_checklist_get', { taskId }),
  taskChecklistSave: (taskId: string, items: ChecklistItem[]) =>
    call('task_checklist_save', { taskId, items }),
  taskAttachments: (taskId: string) => call('task_attachments', { taskId }),
  taskAttachmentAdd: (taskId: string, sourcePath: string) =>
    call('task_attachment_add', { taskId, sourcePath }),
  taskAttachmentDelete: (id: string) => call('task_attachment_delete', { id }),
  taskAttachmentReveal: (id: string) => call('task_attachment_reveal', { id }),
  taskReview: (taskId: string) => call('task_review', { taskId }),
  taskReviewDiff: (taskId: string, path: string) =>
    call('task_review_diff', { taskId, path }),
  taskReviewRevert: (taskId: string, path: string) =>
    call('task_review_revert', { taskId, path }),
  taskReviewRevertAll: (taskId: string) =>
    call('task_review_revert_all', { taskId }),
  taskReviewCommit: (taskId: string, message: string) =>
    call('task_review_commit', { taskId, message }),
  taskReviewApply: (taskId: string) => call('task_review_apply', { taskId }),
  taskReviewCleanup: (taskId: string) => call('task_review_cleanup', { taskId }),
  taskReviewBranchInfo: (taskId: string) =>
    call('task_review_branch_info', { taskId }),
  taskReviewBranchCreate: (taskId: string, name: string) =>
    call('task_review_branch_create', { taskId, name }),
  taskReviewBranchSwitch: (taskId: string, name: string) =>
    call('task_review_branch_switch', { taskId, name }),
  taskSnapshots: (taskId: string) => call('task_snapshots', { taskId }),
  taskSnapshotRollback: (taskId: string, path: string) =>
    call('task_snapshot_rollback', { taskId, path }),
  taskReviewPr: (taskId: string, title: string, body: string) =>
    call('task_review_pr', { taskId, title, body }),
  taskAddNote: (taskId: string, content: string) =>
    call('task_add_note', { taskId, content }),
  taskMessages: (taskId: string, before?: number) =>
    call('task_messages', { taskId, before, limit: 200 }),
  toolCallsList: (taskId: string, limit = 200) =>
    call('tool_calls_list', { taskId, limit }),

  runsList: (filter?: { taskId?: string; limit?: number }) =>
    call('runs_list', { ...filter }),
  runPrompt: (runId: string) => call('run_prompt', { runId }),
  runCancel: (runId: string) => call('run_cancel', { runId }),
  runTranscript: (runId: string, limit = 200) =>
    call('run_transcript', { runId, limit }),

  usageSummary: () => call('usage_summary'),
  usageSeries: (days = 7) => call('usage_series', { days }),
  usageByAgent: () => call('usage_by_agent'),
  usageByProject: () => call('usage_by_project'),
  usageByTask: (projectId?: string) => call('usage_by_task', { projectId }),

  budgetsList: () => call('budgets_list'),
  budgetUpsert: (input: BudgetInput) => call('budget_upsert', { ...input }),
  budgetDelete: (id: string) => call('budget_delete', { id }),

  approvalsList: (status?: string) => call('approvals_list', { status }),
  approvalsPending: () => call('approvals_pending'),
  approvalDecide: (input: {
    approvalId: string;
    approve: boolean;
    note?: string;
    remember?: boolean;
  }) => call('approval_decide', { ...input }),
  approvalRulesList: () => call('approval_rules_list'),
  approvalRuleUpsert: (input: RuleInput) => call('approval_rule_upsert', { ...input }),
  approvalRuleToggle: (id: string, enabled: boolean) =>
    call('approval_rule_toggle', { id, enabled }),
  approvalRuleDelete: (id: string) => call('approval_rule_delete', { id }),

  eventsList: (filter?: { projectId?: string; taskId?: string; limit?: number }) =>
    call('events_list', { ...filter }),
  searchHistory: (query: string, limit = 80) =>
    call('search_history', { query, limit }),

  dashboardSummary: () => call('dashboard_summary'),
};

export type { AgentStat };

export async function pickDirectory(): Promise<string | null> {
  if (!isTauri) {
    return window.prompt(
      tr('输入项目目录路径', 'Enter the project directory path'),
      'D:\\Projects\\demo',
    );
  }
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({ directory: true, multiple: false });
  return typeof selected === 'string' ? selected : null;
}

export async function pickFiles(): Promise<string[]> {
  if (!isTauri) {
    const value = window.prompt(
      tr(
        '输入附件文件路径（浏览器预览模式）',
        'Enter the attachment file path (browser preview)',
      ),
      'D:\\demo\\spec.md',
    );
    return value ? [value] : [];
  }
  const { open } = await import('@tauri-apps/plugin-dialog');
  const selected = await open({ directory: false, multiple: true });
  if (Array.isArray(selected)) {
    return selected.filter((value): value is string => typeof value === 'string');
  }
  return typeof selected === 'string' ? [selected] : [];
}

export function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'string') return err;
  return tr('操作失败，请稍后重试', 'Something went wrong. Please try again.');
}
