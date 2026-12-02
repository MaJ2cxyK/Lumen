import type { PreviewCommand } from './commands';
import type { PreviewContext } from './context';
import { mockBackups, saveMockBackups } from './store';

export const DATA_COMMANDS = [
  'open_backup_dir',
  'data_backup',
  'data_export',
  'backups_list',
  'data_restore',
] as const satisfies readonly PreviewCommand[];

export function handleData<T>(
  ctx: PreviewContext,
  cmd: PreviewCommand,
  args: Record<string, any>,
): T {
  const { db, now, save } = ctx;

  switch (cmd) {
    case 'open_backup_dir':
      return undefined as T;
    case 'data_backup': {
      const name = `lumen-${now}.db`;
      const path = `D:\\Lumen\\backups\\${name}`;
      const items = mockBackups();
      items.unshift({
        name,
        path,
        size: 1_600_000 + Math.floor(Math.random() * 800_000),
        createdAt: now,
      });
      saveMockBackups(items);
      return path as T;
    }
    case 'data_export':
      return `D:\\Lumen\\exports\\lumen-export-${now}.json` as T;
    case 'backups_list':
      return mockBackups().sort((a, b) => b.createdAt - a.createdAt) as T;
    case 'data_restore':
      return undefined as T;
    default:
      throw new Error(`unhandled data command: ${cmd}`);
  }
}