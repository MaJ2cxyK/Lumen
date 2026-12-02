import {
  canChangeManualStatus,
  isActiveStatus,
  isTaskStatus,
  needsYouTask,
} from '../taskLifecycle';
import type { Attachment, ChecklistItem, Task, TaskDependency } from '../types';
import type { PreviewCommand } from './commands';
import type { PreviewContext } from './context';

export const TASK_COMMANDS = [
  'task_get',
  'tasks_list',
  'tasks_page',
  'task_create',
  'task_update',
  'task_delete',
  'task_children',
  'task_dependencies',
  'task_dependency_add',
  'task_dependency_remove',
  'task_checklist_get',
  'task_checklist_save',
  'task_attachments',
  'task_attachment_add',
  'task_attachment_delete',
  'task_attachment_reveal',
] as const satisfies readonly PreviewCommand[];

export function handleTasks(
  ctx: PreviewContext,
  cmd: PreviewCommand,
  args: Record<string, any>,
): unknown {
  const { db, now, uid, save, trackEvent } = ctx;

  switch (cmd) {
    case 'task_get': {
      const task = db.tasks.find((t) => t.id === args.id);
      if (!task) throw new Error('任务不存在');
      return task;
    }
    case 'tasks_list': {
      let list = [...db.tasks];
      if (args.projectId)
        list = list.filter((t) => t.projectId === args.projectId);
      if (args.status) list = list.filter((t) => t.status === args.status);
      list.sort((a, b) => a.priority - b.priority || b.createdAt - a.createdAt);
      return list;
    }
    case 'tasks_page': {
      let list = [...db.tasks];
      if (args.projectId)
        list = list.filter((t) => t.projectId === args.projectId);
      if (args.status) list = list.filter((t) => t.status === args.status);
      const query = String(args.query ?? '').trim().toLowerCase();
      if (query) {
        list = list.filter(
          (t) =>
            t.title.toLowerCase().includes(query) ||
            (t.description ?? '').toLowerCase().includes(query),
        );
      }
      if (args.attentionOnly) list = list.filter((t) => needsYouTask(t));
      list.sort(
        (a, b) =>
          a.priority - b.priority ||
          b.createdAt - a.createdAt ||
          (a.id < b.id ? 1 : -1),
      );
      const statusCounts: Record<string, number> = {};
      for (const task of list) {
        statusCounts[task.status] = (statusCounts[task.status] ?? 0) + 1;
      }
      const total = list.length;
      const reviewCount = list.filter(
        (t) => t.reviewPending && !isActiveStatus(t.status),
      ).length;
      const limit = Math.min(200, Math.max(1, Number(args.limit ?? 60)));
      let start = 0;
      const cursor = String(args.cursor ?? '');
      if (cursor) {
        const [priority, createdAt, id] = cursor.split(':');
        const index = list.findIndex(
          (t) =>
            t.priority === Number(priority) &&
            t.createdAt === Number(createdAt) &&
            t.id === id,
        );
        if (index >= 0) start = index + 1;
      }
      const items = list.slice(start, start + limit);
      const hasMore = start + items.length < total;
      const last = items[items.length - 1];
      return {
        items,
        total,
        statusCounts,
        reviewCount,
        hasMore,
        nextCursor:
          hasMore && last
            ? `${last.priority}:${last.createdAt}:${last.id}`
            : null,
      };
    }
    case 'task_create': {
      const projectId = String(args.projectId ?? '');
      if (!projectId) throw new Error('请选择项目');
      const title = String(args.title ?? '').trim();
      if (!title) throw new Error('任务标题不能为空');
      const project = db.projects.find((p) => p.id === projectId);
      const team = args.teamId
        ? db.teams.find((t) => t.id === args.teamId)
        : null;
      const task: Task = {
        id: uid('task'),
        projectId,
        projectName: project?.name ?? null,
        teamId: team?.id ?? null,
        teamName: team?.name ?? null,
        parentId: args.parentId ? String(args.parentId) : null,
        title,
        description: args.description ? String(args.description) : null,
        acceptance: args.acceptance ? String(args.acceptance) : null,
        model: args.model ? String(args.model) : null,
        reasoning: args.reasoning ? String(args.reasoning) : null,
        mandate: args.mandate === 'auto' ? 'auto' : 'ask',
        workDir: null,
        reviewPending: false,
        status: 'inbox',
        priority: Number(args.priority ?? 2),
        assigneeSeatId: null,
        stageIndex: 0,
        stageKey: null,
        actualTokens: 0,
        actualCostMicros: 0,
        createdAt: now,
      };
      db.tasks.push(task);
      trackEvent('task.created', { title }, task.id);
      save();
      return task.id;
    }
    case 'task_update': {
      const task = db.tasks.find((t) => t.id === args.id);
      if (!task) throw new Error('任务不存在');
      const patch = (args.patch ?? {}) as Record<string, any>;
      if (patch.title != null) task.title = String(patch.title);
      if (patch.description != null)
        task.description = String(patch.description);
      if (patch.acceptance != null)
        task.acceptance = String(patch.acceptance);
      if (patch.priority != null) task.priority = Number(patch.priority);
      if (patch.status != null) {
        const next = String(patch.status);
        if (!isTaskStatus(next)) throw new Error(`未知任务状态「${next}」`);
        if (!canChangeManualStatus(task.status, next)) {
          throw new Error(
            isActiveStatus(task.status)
              ? '任务正在运行，请先停止后再修改状态'
              : `不允许手动把任务状态改为「${next}」`,
          );
        }
        task.status = next;
      }
      if (patch.teamId != null) {
        const team = db.teams.find((t) => t.id === patch.teamId);
        task.teamId = team?.id ?? null;
        task.teamName = team?.name ?? null;
      }
      if (task.status === 'completed') task.finishedAt = now;
      save();
      return undefined;
    }
    case 'task_delete': {
      const task = db.tasks.find((t) => t.id === args.id);
      if (task && isActiveStatus(task.status)) {
        throw new Error('任务正在运行，请先停止后再删除');
      }
      db.tasks = db.tasks.filter((t) => t.id !== args.id);
      db.messages = db.messages.filter((m) => m.taskId !== args.id);
      const runIds = new Set(
        db.runs.filter((r) => r.taskId === args.id).map((r) => r.id),
      );
      db.toolCalls = db.toolCalls.filter((c) => !runIds.has(c.runId));
      db.runs = db.runs.filter((r) => r.taskId !== args.id);
      db.approvals = db.approvals.filter((a) => a.taskId !== args.id);
      db.reviews = db.reviews.filter((r) => r.taskId !== args.id);
      save();
      return undefined;
    }
    case 'task_children': {
      const taskId = String(args.taskId ?? '');
      return db.tasks.filter((t) => t.parentId === taskId);
    }
    case 'task_dependencies': {
      const taskId = String(args.taskId ?? '');
      const items: TaskDependency[] = db.taskDeps
        .filter((d) => d.taskId === taskId)
        .map((d) => {
          const task = db.tasks.find((t) => t.id === d.dependsOnId);
          return {
            taskId,
            dependsOnId: d.dependsOnId,
            title: task?.title ?? '已删除任务',
            status: task?.status ?? 'inbox',
          };
        });
      return items;
    }
    case 'task_dependency_add': {
      const taskId = String(args.taskId ?? '');
      const dependsOnId = String(args.dependsOnId ?? '');
      if (taskId === dependsOnId) throw new Error('任务不能依赖自身');
      const task = db.tasks.find((t) => t.id === taskId);
      const dep = db.tasks.find((t) => t.id === dependsOnId);
      if (!task || !dep) throw new Error('任务不存在');
      if (task.projectId !== dep.projectId)
        throw new Error('只能依赖同一项目下的任务');
      const reaches = (
        from: string,
        target: string,
        seen = new Set<string>(),
      ): boolean => {
        if (from === target) return true;
        if (seen.has(from)) return false;
        seen.add(from);
        return db.taskDeps
          .filter((d) => d.taskId === from)
          .some((d) => reaches(d.dependsOnId, target, seen));
      };
      if (reaches(dependsOnId, taskId)) throw new Error('该依赖会形成循环');
      if (
        !db.taskDeps.some(
          (d) => d.taskId === taskId && d.dependsOnId === dependsOnId,
        )
      ) {
        db.taskDeps.push({ taskId, dependsOnId });
        trackEvent('task.dependency_added', { dependsOnId }, taskId);
        save();
      }
      return undefined;
    }
    case 'task_dependency_remove': {
      const taskId = String(args.taskId ?? '');
      const dependsOnId = String(args.dependsOnId ?? '');
      db.taskDeps = db.taskDeps.filter(
        (d) => !(d.taskId === taskId && d.dependsOnId === dependsOnId),
      );
      trackEvent('task.dependency_removed', { dependsOnId }, taskId);
      save();
      return undefined;
    }
    case 'task_checklist_get': {
      const taskId = String(args.taskId ?? '');
      return db.checklists[taskId] ?? [];
    }
    case 'task_checklist_save': {
      const taskId = String(args.taskId ?? '');
      const raw = (args.items ?? []) as ChecklistItem[];
      const items = raw
        .map((item) => ({
          id: item.id || uid('item'),
          text: String(item.text ?? '').trim(),
          done: Boolean(item.done),
        }))
        .filter((item) => item.text);
      db.checklists[taskId] = items;
      trackEvent('task.checklist_updated', { total: items.length }, taskId);
      save();
      return items;
    }
    case 'task_attachments': {
      const taskId = String(args.taskId ?? '');
      return db.attachments.filter((a) => a.taskId === taskId);
    }
    case 'task_attachment_add': {
      const taskId = String(args.taskId ?? '');
      const source = String(args.sourcePath ?? '');
      if (!source) throw new Error('请选择文件');
      const name = source.split(/[\\/]/).pop() || 'attachment';
      const attachment: Attachment = {
        id: uid('att'),
        taskId,
        name,
        path: source,
        size: 0,
        createdAt: Date.now(),
      };
      db.attachments.push(attachment);
      trackEvent('task.attachment_added', { name }, taskId);
      save();
      return attachment;
    }
    case 'task_attachment_delete': {
      const id = String(args.id ?? '');
      db.attachments = db.attachments.filter((a) => a.id !== id);
      save();
      return undefined;
    }
    case 'task_attachment_reveal':
      return undefined;
    default:
      throw new Error(`unhandled task command: ${cmd}`);
  }
}
