import { createPreviewContext } from './preview/context';
import { findPreviewHandler } from './preview/registry';
import { load } from './preview/store';
import type { CommandName } from './commandNames';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function mockInvoke<T>(
  cmd: CommandName,
  rawArgs?: Record<string, unknown>,
): Promise<T> {
  await delay(50 + Math.random() * 90);
  const handler = findPreviewHandler(cmd);
  if (!handler) throw new Error(`未实现的命令：${cmd}`);
  const db = load();
  const args = (rawArgs ?? {}) as Record<string, any>;
  return handler(createPreviewContext(db, Date.now()), args) as T;
}

export { resetMockData } from './preview/store';
