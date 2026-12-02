import type { PreviewCommand, PreviewHandler } from './commands';
import type { PreviewContext } from './context';
import { PROJECT_COMMANDS, handleProjects } from './projects';

const handlers = new Map<PreviewCommand, PreviewHandler>();

for (const command of PROJECT_COMMANDS) {
  handlers.set(command, handleProjects);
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
