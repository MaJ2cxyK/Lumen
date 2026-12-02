import type { PreviewCommand } from './commands';
import type { PreviewContext } from './context';

export const RUN_COMMANDS = [
  'tool_calls_list',
  'runs_list',
  'run_prompt',
  'run_cancel',
  'run_transcript',
] as const satisfies readonly PreviewCommand[];

export function handleRuns(
  ctx: PreviewContext,
  cmd: PreviewCommand,
  args: Record<string, any>,
): unknown {
  const { db, now, save, emit } = ctx;

  switch (cmd) {
    case 'tool_calls_list': {
      const runIds = new Set(
        db.runs.filter((r) => r.taskId === args.taskId).map((r) => r.id),
      );
      const limit = Number(args.limit ?? 200);
      return db.toolCalls
        .filter((c) => runIds.has(c.runId))
        .sort((a, b) => a.createdAt - b.createdAt)
        .slice(-limit);
    }
    case 'runs_list': {
      const limit = Number(args.limit ?? 100);
      let list = [...db.runs];
      if (args.taskId) list = list.filter((r) => r.taskId === args.taskId);
      return list.sort((a, b) => b.startedAt - a.startedAt).slice(0, limit);
    }
    case 'run_prompt': {
      const run = db.runs.find((r) => r.id === args.runId);
      if (!run) return null;
      const task = db.tasks.find((t) => t.id === run.taskId);
      return `【Mock 提示词快照】\n项目：${task?.projectName ?? '未关联'}\n任务：${task?.title ?? '未知任务'}\n席位：${run.seatName ?? '未知'}`;
    }
    case 'run_cancel': {
      const run = db.runs.find((r) => r.id === args.runId);
      if (!run) throw new Error('运行记录不存在');
      run.status = 'cancelled';
      run.endedAt = now;
      const task = db.tasks.find((t) => t.id === run.taskId);
      if (task) task.status = 'blocked';
      save();
      emit('run.status', {
        runId: run.id,
        status: 'cancelled',
        taskId: run.taskId,
      });
      return undefined;
    }
    case 'run_transcript': {
      const run = db.runs.find((r) => r.id === args.runId);
      const messages = db.messages.filter((m) => m.runId === args.runId);
      const lines: string[] = [];
      if (run) {
        lines.push(
          JSON.stringify({
            type: 'run',
            runId: run.id,
            status: run.status,
            seat: run.seatName,
            agent: run.agentName,
            startedAt: run.startedAt,
          }),
        );
      }
      messages.forEach((m) => {
        lines.push(
          JSON.stringify({
            type: m.kind,
            role: m.role,
            seat: m.seatName,
            agent: m.agentName,
            content: m.content,
            at: m.createdAt,
          }),
        );
      });
      if (run) {
        lines.push(
          JSON.stringify({
            type: 'usage',
            inputTokens: run.inputTokens,
            outputTokens: run.outputTokens,
            costMicros: run.costMicros,
          }),
        );
      }
      const limit = Number(args.limit ?? 200);
      return lines.slice(-limit);
    }
    default:
      throw new Error(`unhandled run command: ${cmd}`);
  }
}
