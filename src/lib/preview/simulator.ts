import { emitLocal } from '../events';
import type { Message, Run } from '../types';
import { load, save, uid } from './store';

export interface SimulatorDeps {
  schedule?: (fn: () => void, ms: number) => void;
  emit?: (name: string, payload: unknown) => void;
}

export function simulateTask(
  taskId: string,
  deps: SimulatorDeps = {},
): void {
  const schedule =
    deps.schedule ?? ((fn: () => void, ms: number) => window.setTimeout(fn, ms));
  const emit = deps.emit ?? emitLocal;

  schedule(() => {
    const db = load();
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task || task.status !== 'queued') return;
    task.status = 'running';
    task.startedAt = Date.now();
    const seats = db.seats
      .filter((s) => s.teamId === task.teamId)
      .sort((a, b) => a.orderIndex - b.orderIndex);
    const seat = seats[task.stageIndex] ?? seats[0];
    if (!seat) return;
    task.stageKey = seat.roleKey;
    task.assigneeSeatId = seat.id;
    const run: Run = {
      id: uid('run'),
      taskId,
      seatId: seat.id,
      agentId: seat.agentId,
      agentName: seat.agentName,
      seatName: seat.roleName,
      stageKey: seat.roleKey,
      status: 'running',
      externalSessionId: uid('session'),
      isolation: 'process',
      inputTokens: 0,
      outputTokens: 0,
      costMicros: 0,
      error: null,
      startedAt: Date.now(),
    };
    db.runs.push(run);
    save();

    const message: Message = {
      id: uid('m'),
      taskId,
      runId: run.id,
      seatId: seat.id,
      agentId: seat.agentId,
      seatName: seat.roleName,
      agentName: seat.agentName,
      kind: 'chat',
      role: 'assistant',
      content: `## ${seat.roleName}已接手\n\n正在按团队流程处理「${task.title}」，将围绕职责范围输出结论。`,
      metadata: { source: 'agent' },
      createdAt: Date.now(),
    };
    db.messages.push(message);
    save();
    emit('run.status', { runId: run.id, status: 'running', taskId });
    emit('run.delta', { runId: run.id, taskId, kind: 'message', message });
    emit('task.updated', {
      taskId,
      status: 'running',
      stageIndex: task.stageIndex,
    });
  }, 500);

  schedule(() => {
    const db = load();
    const task = db.tasks.find((t) => t.id === taskId);
    if (!task || task.status !== 'running') return;
    const run = db.runs
      .filter((r) => r.taskId === taskId)
      .sort((a, b) => b.startedAt - a.startedAt)[0];
    const seat = db.seats.find(
      (s) => s.roleKey === task.stageKey && s.teamId === task.teamId,
    );
    const inputTokens = 12_000 + Math.floor(Math.random() * 8_000);
    const outputTokens = 3_000 + Math.floor(Math.random() * 4_000);
    const costMicros = Math.round((inputTokens + outputTokens) * 4.2);
    const message: Message = {
      id: uid('m'),
      taskId,
      runId: run?.id ?? null,
      seatId: seat?.id ?? null,
      agentId: seat?.agentId ?? null,
      seatName: seat?.roleName ?? null,
      agentName: seat?.agentName ?? null,
      kind: 'chat',
      role: 'assistant',
      content:
        '### 阶段产出\n\n- 已完成关键路径梳理\n- 输出了可执行的检查清单\n- 标注了 2 个待确认风险点\n\n本阶段工作已完成，等待下一步指令或门禁审批。',
      metadata: { source: 'agent' },
      createdAt: Date.now(),
    };
    db.messages.push(message);
    if (run) {
      run.inputTokens = inputTokens;
      run.outputTokens = outputTokens;
      run.costMicros = costMicros;
      run.status = 'completed';
      run.endedAt = Date.now();
    }
    task.actualTokens += inputTokens + outputTokens;
    task.actualCostMicros += costMicros;
    task.status = 'completed';
    task.finishedAt = Date.now();
    const review = db.reviews.find((r) => r.taskId === task.id);
    task.reviewPending = Boolean(
      task.workDir &&
        review &&
        (review.files.length > 0 || review.pendingCommits > 0),
    );
    db.usageEvents.push({
      id: uid('u'),
      agentId: seat?.agentId ?? db.agents[0]?.id ?? '',
      projectId: task.projectId,
      teamId: task.teamId ?? '',
      taskId: task.id,
      tokens: inputTokens + outputTokens,
      inputTokens,
      outputTokens,
      costMicros,
      rounds: 1,
      occurredAt: Date.now(),
    });
    save();
    if (run)
      emit('run.delta', {
        runId: run.id,
        taskId,
        kind: 'message',
        message,
      });
    emit('run.status', {
      runId: run?.id ?? '',
      status: 'completed',
      taskId,
    });
    emit('task.updated', {
      taskId,
      status: 'completed',
      stageIndex: task.stageIndex,
    });
    emit('usage.updated', { taskId });
  }, 2600);
}
