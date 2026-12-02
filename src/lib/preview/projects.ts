import { isActiveStatus } from '../taskLifecycle';
import type { Project } from '../types';
import type { PreviewCommand } from './commands';
import type { PreviewContext } from './context';

export const PROJECT_COMMANDS = [
  'projects_list',
  'project_git_check',
  'project_create',
  'project_update',
  'project_delete',
] as const satisfies readonly PreviewCommand[];

export function handleProjects(
  ctx: PreviewContext,
  cmd: PreviewCommand,
  args: Record<string, any>,
): unknown {
  const { db, now, uid, save, trackEvent } = ctx;

  switch (cmd) {
    case 'projects_list':
      return [...db.projects].sort(
        (a, b) => b.updatedAt - a.updatedAt,
      );
    case 'project_git_check':
      return {
        isGit: true,
        reason: null,
      };
    case 'project_create': {
      const name = String(args.name ?? '').trim();
      const path = String(args.path ?? '').trim();
      if (!name) throw new Error('项目名称不能为空');
      if (!path) throw new Error('请选择项目目录');
      const project: Project = {
        id: uid('p'),
        name,
        path,
        kind: String(args.kind ?? 'app'),
        description: args.description ? String(args.description) : null,
        isGit: true,
        gitReason: null,
        createdAt: now,
        updatedAt: now,
      };
      db.projects.push(project);
      trackEvent('project.created', { name }, null);
      save();
      return project.id;
    }
    case 'project_update': {
      const project = db.projects.find((p) => p.id === args.id);
      if (!project) throw new Error('项目不存在');
      project.name = String(args.name ?? project.name).trim();
      project.path = String(args.path ?? project.path).trim();
      project.kind = String(args.kind ?? project.kind);
      project.description = args.description
        ? String(args.description)
        : null;
      project.updatedAt = now;
      save();
      return undefined;
    }
    case 'project_delete': {
      const projectId = String(args.id);
      if (
        db.tasks.some(
          (t) => t.projectId === projectId && isActiveStatus(t.status),
        )
      ) {
        throw new Error('项目下有任务正在运行，请先停止后再删除项目');
      }
      const teamIds = db.teams
        .filter((t) => t.projectId === projectId)
        .map((t) => t.id);
      db.projects = db.projects.filter((p) => p.id !== projectId);
      db.teams = db.teams.filter((t) => t.projectId !== projectId);
      db.seats = db.seats.filter((s) => !teamIds.includes(s.teamId));
      const taskIds = db.tasks
        .filter((t) => t.projectId === projectId)
        .map((t) => t.id);
      db.tasks = db.tasks.filter((t) => t.projectId !== projectId);
      db.messages = db.messages.filter(
        (m) => !m.taskId || !taskIds.includes(m.taskId),
      );
      const runIds = new Set(
        db.runs.filter((r) => taskIds.includes(r.taskId)).map((r) => r.id),
      );
      db.toolCalls = db.toolCalls.filter((c) => !runIds.has(c.runId));
      db.runs = db.runs.filter((r) => !taskIds.includes(r.taskId));
      db.approvals = db.approvals.filter(
        (a) => !a.taskId || !taskIds.includes(a.taskId),
      );
      db.usageEvents = db.usageEvents.filter(
        (u) => u.projectId !== projectId,
      );
      db.budgets = db.budgets.filter(
        (b) => !(b.scopeType === 'project' && b.scopeId === projectId),
      );
      save();
      return undefined;
    }
    default:
      throw new Error(`unhandled project command: ${cmd}`);
  }
}
