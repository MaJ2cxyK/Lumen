import { COMMAND_NAMES, type CommandName } from '../commandNames';
import type { PreviewContext } from './context';

// The preview adapter covers every command the Tauri backend exposes; the
// generated list keeps it from drifting from src-tauri/src/lib.rs.
export const PREVIEW_COMMANDS = COMMAND_NAMES;

export type PreviewCommand = CommandName;

export type PreviewHandler = (
  ctx: PreviewContext,
  cmd: PreviewCommand,
  args: Record<string, any>,
) => unknown;
