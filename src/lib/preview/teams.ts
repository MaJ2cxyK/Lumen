import type { Team } from '../types';
import type { PreviewCommand } from './commands';
import type { PreviewContext } from './context';
import { TEMPLATES } from './seed';
import type { MockDB } from './store';
import { agentNameById } from './usage';

export const TEAM_COMMANDS = [
  'agents_list',
  'agent_create',
  'agent_update',
  'agent_delete',
  'team_templates',
  'teams_list',
  'team_create',
  'team_delete',
  'seats_list',
  'seat_assign',
  'seat_update',
  'seat_reorder',
  'seat_auto_assign',
] as const satisfies readonly PreviewCommand[];

function syncTeam(db: MockDB, teamId: string) {
  const team = db.teams.find((t) => t.id === teamId);
  if (!team) return;
  const seats = db.seats.filter((s) => s.teamId === teamId);
  team.seatsCount = seats.length;
  team.assignedCount = seats.filter((s) => s.agentId).length;
}

export function handleTeams(
  ctx: PreviewContext,
  cmd: PreviewCommand,
  args: Record<string, any>,
): unknown {
  const { db, now, uid, save } = ctx;

  switch (cmd) {
    case 'agents_list':
      return [...db.agents];
    case 'agent_create': {
      const name = String(args.name ?? '').trim();
      if (!name) throw new Error('Agent 名称不能为空');
      const adapter = String(args.adapter ?? 'claude-code');
      let command = String(args.command ?? '').trim();
      if (!command) {
        command =
          adapter === 'claude-code'
            ? 'claude'
            : adapter === 'opencode'
              ? 'opencode'
              : '';
        if (!command) throw new Error('该适配器需要填写启动命令');
      }
      const id = uid('a');
      db.agents.push({
        id,
        name,
        kind: 'cli',
        adapter,
        command,
        model: args.model ? String(args.model) : null,
        providerId: args.providerId ? String(args.providerId) : null,
        status: 'idle',
        version:
          adapter === 'claude-code'
            ? '2.0.14'
            : adapter === 'opencode'
              ? '0.9.31'
              : null,
        capabilities: {
          streamUsage: adapter === 'claude-code',
          toolApproval: adapter === 'claude-code',
        },
        lastSeenAt: now,
        createdAt: now,
      });
      save();
      return id;
    }
    case 'agent_update': {
      const agent = db.agents.find((a) => a.id === args.id);
      if (!agent) throw new Error('Agent 不存在');
      agent.name = String(args.name ?? agent.name).trim();
      agent.command = String(args.command ?? agent.command ?? '').trim();
      agent.model = args.model ? String(args.model) : null;
      agent.providerId = args.providerId ? String(args.providerId) : null;
      save();
      return undefined;
    }
    case 'agent_delete': {
      db.agents = db.agents.filter((a) => a.id !== args.id);
      db.seats.forEach((s) => {
        if (s.agentId === args.id) {
          s.agentId = null;
          s.agentName = null;
        }
      });
      db.teams.forEach((t) => syncTeam(db, t.id));
      save();
      return undefined;
    }
    case 'team_templates':
      return JSON.parse(JSON.stringify(TEMPLATES));
    case 'teams_list': {
      db.teams.forEach((t) => syncTeam(db, t.id));
      save();
      const list = args.projectId
        ? db.teams.filter((t) => t.projectId === args.projectId)
        : db.teams;
      return [...list]
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((t) => ({
          ...t,
          projectName:
            db.projects.find((p) => p.id === t.projectId)?.name ?? null,
        }));
    }
    case 'team_create': {
      const template = TEMPLATES.find((t) => t.key === args.templateKey);
      if (!template) throw new Error('团队模板不存在');
      const projectId = String(args.projectId ?? '');
      if (!db.projects.some((p) => p.id === projectId))
        throw new Error('请选择项目');
      const team: Team = {
        id: uid('t'),
        projectId,
        projectName:
          db.projects.find((p) => p.id === projectId)?.name ?? null,
        name: String(args.name ?? template.name).trim() || template.name,
        templateKey: template.key,
        description: args.description
          ? String(args.description)
          : template.description,
        seatsCount: template.roles.length,
        assignedCount: 0,
        createdAt: now,
      };
      db.teams.push(team);
      template.roles.forEach((role, index) => {
        db.seats.push({
          id: uid('s'),
          teamId: team.id,
          roleKey: role.roleKey,
          roleName: role.roleName,
          responsibility: role.responsibility,
          agentId: null,
          agentName: null,
          orderIndex: index,
          gate: role.gate,
        });
      });
      save();
      return team.id;
    }
    case 'team_delete': {
      db.teams = db.teams.filter((t) => t.id !== args.id);
      db.seats = db.seats.filter((s) => s.teamId !== args.id);
      db.tasks.forEach((t) => {
        if (t.teamId === args.id) {
          t.teamId = null;
          t.teamName = null;
        }
      });
      save();
      return undefined;
    }
    case 'seats_list':
      return db.seats
        .filter((s) => s.teamId === args.teamId)
        .sort((a, b) => a.orderIndex - b.orderIndex);
    case 'seat_assign': {
      const seat = db.seats.find((s) => s.id === args.seatId);
      if (!seat) throw new Error('席位不存在');
      seat.agentId = args.agentId ?? null;
      seat.agentName = agentNameById(db, seat.agentId) || null;
      syncTeam(db, seat.teamId);
      save();
      return undefined;
    }
    case 'seat_update': {
      const seat = db.seats.find((s) => s.id === args.seatId);
      if (!seat) throw new Error('席位不存在');
      seat.roleName = String(args.roleName ?? seat.roleName);
      seat.responsibility = args.responsibility ?? seat.responsibility;
      seat.gate = Boolean(args.gate);
      save();
      return undefined;
    }
    case 'seat_reorder': {
      const seatIds = (args.seatIds as string[]) ?? [];
      seatIds.forEach((id, index) => {
        const seat = db.seats.find((s) => s.id === id);
        if (seat) seat.orderIndex = index;
      });
      save();
      return undefined;
    }
    case 'seat_auto_assign': {
      const teamId = String(args.teamId);
      if (db.agents.length === 0)
        throw new Error('还没有可用的 Agent，请先添加');
      const seats = db.seats
        .filter((s) => s.teamId === teamId)
        .sort((a, b) => a.orderIndex - b.orderIndex);
      let count = 0;
      seats.forEach((seat, index) => {
        if (!seat.agentId) {
          const agent = db.agents[index % db.agents.length];
          seat.agentId = agent.id;
          seat.agentName = agent.name;
          count += 1;
        }
      });
      syncTeam(db, teamId);
      save();
      return count;
    }
    default:
      throw new Error(`unhandled team command: ${cmd}`);
  }
}
