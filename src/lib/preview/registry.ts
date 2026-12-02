import type { PreviewCommand, PreviewHandler } from './commands';
import type { PreviewContext } from './context';
import { APPROVAL_COMMANDS, handleApprovals } from './approvals';
import { DATA_COMMANDS, handleData } from './data';
import { INTEGRATION_COMMANDS, handleIntegrations } from './integrations';
import { PROJECT_COMMANDS, handleProjects } from './projects';
import { REVIEW_COMMANDS, handleReview } from './review';
import { RUN_COMMANDS, handleRuns } from './runs';
import { SYSTEM_COMMANDS, handleSystem } from './system';
import { TASK_COMMANDS, handleTasks } from './tasks';
import { TASK_RUN_COMMANDS, handleTaskRuns } from './taskRuns';
import { TEAM_COMMANDS, handleTeams } from './teams';
import { USAGE_COMMANDS, handleUsage } from './usage';

const handlers = new Map<PreviewCommand, PreviewHandler>();

type PreviewDomain = {
  commands: readonly PreviewCommand[];
  handler: PreviewHandler;
};

const domains: PreviewDomain[] = [
  { commands: APPROVAL_COMMANDS, handler: handleApprovals },
  { commands: PROJECT_COMMANDS, handler: handleProjects },
  { commands: DATA_COMMANDS, handler: handleData },
  { commands: INTEGRATION_COMMANDS, handler: handleIntegrations },
  { commands: USAGE_COMMANDS, handler: handleUsage },
  { commands: SYSTEM_COMMANDS, handler: handleSystem },
  { commands: TEAM_COMMANDS, handler: handleTeams },
  { commands: TASK_COMMANDS, handler: handleTasks },
  { commands: TASK_RUN_COMMANDS, handler: handleTaskRuns },
  { commands: RUN_COMMANDS, handler: handleRuns },
  { commands: REVIEW_COMMANDS, handler: handleReview },
];

for (const domain of domains) {
  for (const command of domain.commands) {
    if (handlers.has(command)) {
      throw new Error(`duplicate preview command registration: ${command}`);
    }
    handlers.set(command, domain.handler);
  }
}

export function findPreviewHandler(
  cmd: string,
):
  | ((ctx: PreviewContext, args: Record<string, any>) => unknown)
  | undefined {
  const handler = handlers.get(cmd as PreviewCommand);
  if (!handler) return undefined;
  return (ctx, args) => handler(ctx, cmd as PreviewCommand, args);
}

export function registeredCommands(): PreviewCommand[] {
  return [...handlers.keys()];
}
