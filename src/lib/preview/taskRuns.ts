import {
  canCancelStatus,
  canDispatchStatus,
  canReassignStatus,
  canResetStatus,
  canResumeStatus,
  canRetryStatus,
  isActiveStatus,
} from '../taskLifecycle';
import type { Message } from '../types';
import type { PreviewCommand } from './commands';
import type { PreviewContext } from './context';
import { simulateTask } from './simulator';
import { agentNameById } from './usage';

export const TASK_RUN_COMMANDS = [
  'task_dispatch',
  'task_cancel',
  'task_reset',
  'task_pause',
  'task_resume',
  'task_reassign',
  'task_retry_stage',
  'task_add_note',
  'task_messages',
] as const satisfies readonly PreviewCommand[];

export function handleTaskRuns(
  ctx: PreviewContext,
  cmd: PreviewCommand,
  args: Record<string, any>,
): unknown {
  const { db, now, uid, save, emit, trackEvent } = ctx;

  switch (cmd) {
    case 'task_dispatch': {
      const task = db.tasks.find((t) => t.id === args.taskId);
      if (!task) throw new Error('任务不存在');
      if (!task.teamId) throw new Error('请先为任务选择团队');
      if (!canDispatchStatus(task.status)) {
        throw new Error('任务正在运行或等待审批，不能重复派发');
      }
      const restart = task.status === 'completed';
      task.status = 'queued';
      task.finishedAt = null;
      if (restart) task.stageIndex = 0;
      save();
      trackEvent('task.dispatched', { stageIndex: task.stageIndex }, task.id);
      save();
      emit('task.updated', { taskId: task.id, status: 'queued' });
      simulateTask(task.id);
      return null;
    }
    case 'task_cancel': {
      const task = db.tasks.find((t) => t.id === args.taskId);
      if (!task) throw new Error('任务不存在');
      if (!canCancelStatus(task.status)) {
        throw new Error('只有运行中、等待审批或已暂停的任务可以取消');
      }
      db.runs.forEach((r) => {
        if (
          r.taskId === task.id &&
          (r.status === 'running' || r.status === 'starting')
        ) {
          r.status = 'cancelled';
          r.endedAt = now;
        }
      });
      task.status = 'blocked';
      save();
      trackEvent('task.cancelled', {}, task.id);
      save();
      emit('task.updated', { taskId: task.id, status: 'blocked' });
      return undefined;
    }
    case 'task_reset': {
      const task = db.tasks.find((t) => t.id === args.taskId);
      if (!task) throw new Error('任务不存在');
      if (!canResetStatus(task.status)) {
        throw new Error('任务正在运行，请先取消后再重置');
      }
      task.status = 'inbox';
      task.stageIndex = 0;
      task.stageKey = null;
      task.startedAt = null;
      task.finishedAt = null;
      save();
      emit('task.updated', { taskId: task.id, status: 'inbox' });
      return undefined;
    }
    case 'task_pause': {
      const task = db.tasks.find((t) => t.id === args.taskId);
      if (!task) throw new Error('任务不存在');
      if (!isActiveStatus(task.status)) {
        throw new Error('只有运行中或等待审批的任务可以暂停');
      }
      db.runs.forEach((r) => {
        if (
          r.taskId === task.id &&
          (r.status === 'running' || r.status === 'starting')
        ) {
          r.status = 'cancelled';
          r.error = '用户暂停';
          r.endedAt = now;
        }
      });
      task.status = 'paused';
      save();
      trackEvent('task.paused', {}, task.id);
      save();
      emit('task.updated', { taskId: task.id, status: 'paused' });
      return undefined;
    }
    case 'task_resume': {
      const task = db.tasks.find((t) => t.id === args.taskId);
      if (!task) throw new Error('任务不存在');
      if (!canResumeStatus(task.status))
        throw new Error('只有已暂停的任务可以继续');
      if (!task.teamId) throw new Error('请先为任务选择团队');
      task.status = 'queued';
      task.finishedAt = null;
      save();
      trackEvent('task.resumed', { stageIndex: task.stageIndex }, task.id);
      save();
      emit('task.updated', { taskId: task.id, status: 'queued' });
      simulateTask(task.id);
      return null;
    }
    case 'task_reassign': {
      const task = db.tasks.find((t) => t.id === args.taskId);
      if (!task) throw new Error('任务不存在');
      if (!canReassignStatus(task.status)) {
        throw new Error('只有暂停或阻塞的任务可以改派后重跑');
      }
      if (!task.teamId) throw new Error('请先为任务选择团队');
      const seats = db.seats
        .filter((s) => s.teamId === task.teamId)
        .sort((a, b) => a.orderIndex - b.orderIndex);
      const seat = seats[task.stageIndex];
      if (!seat) throw new Error('当前阶段没有对应席位');
      const name = agentNameById(db, String(args.agentId));
      if (!name) throw new Error('Agent 不存在');
      seat.agentId = String(args.agentId);
      seat.agentName = name;
      task.status = 'queued';
      task.finishedAt = null;
      save();
      trackEvent(
        'task.reassigned',
        { stageIndex: task.stageIndex, agentName: name },
        task.id,
      );
      save();
      emit('task.updated', { taskId: task.id, status: 'queued' });
      simulateTask(task.id);
      return null;
    }
    case 'task_retry_stage': {
      const task = db.tasks.find((t) => t.id === args.taskId);
      if (!task) throw new Error('任务不存在');
      if (!canRetryStatus(task.status))
        throw new Error('只有已阻塞的任务可以从当前阶段重试');
      if (!task.teamId) throw new Error('请先为任务选择团队');
      task.status = 'queued';
      task.finishedAt = null;
      save();
      trackEvent('task.retried', { stageIndex: task.stageIndex }, task.id);
      save();
      emit('task.updated', { taskId: task.id, status: 'queued' });
      simulateTask(task.id);
      return null;
    }
    case 'task_add_note': {
      const task = db.tasks.find((t) => t.id === args.taskId);
      if (!task) throw new Error('任务不存在');
      const content = String(args.content ?? '').trim();
      if (!content) throw new Error('内容不能为空');
      const message: Message = {
        id: uid('m'),
        taskId: task.id,
        runId: null,
        seatId: null,
        agentId: null,
        seatName: null,
        agentName: null,
        kind: 'chat',
        role: 'user',
        content,
        metadata: {
          source: 'user',
          duringRun: isActiveStatus(task.status),
        },
        createdAt: now,
      };
      db.messages.push(message);
      save();
      emit('run.delta', {
        runId: '',
        taskId: task.id,
        kind: 'message',
        message,
      });
      return undefined;
    }
    case 'task_messages':
      return db.messages
        .filter((m) => m.taskId === args.taskId)
        .sort((a, b) => a.createdAt - b.createdAt)
        .slice(-500);
    default:
      throw new Error(`unhandled task run command: ${cmd}`);
  }
}
