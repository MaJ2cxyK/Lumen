import type { Budget, ScopedUsage, UsagePoint, UsageSummary } from '../types';
import { DAY, type MockDB } from './store';
import type { PreviewCommand } from './commands';
import type { PreviewContext } from './context';
export function dateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate(),
  ).padStart(2, '0')}`;
}

export function startOfToday(): number {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
}

export function startOfMonth(): number {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

export function summaryOf(db: MockDB): UsageSummary {
  const todayStart = startOfToday();
  let todayTokens = 0;
  let totalTokens = 0;
  let todayCost = 0;
  let totalCost = 0;
  let rounds = 0;
  let todayRounds = 0;
  for (const e of db.usageEvents) {
    totalTokens += e.tokens;
    totalCost += e.costMicros;
    rounds += e.rounds;
    if (e.occurredAt >= todayStart) {
      todayTokens += e.tokens;
      todayCost += e.costMicros;
      todayRounds += e.rounds;
    }
  }
  return {
    todayTokens,
    totalTokens,
    todayCostMicros: todayCost,
    totalCostMicros: totalCost,
    cacheHitPct: 74.6,
    rounds,
    todayRounds,
  };
}

export function seriesOf(db: MockDB, days: number): UsagePoint[] {
  const map = new Map<string, UsagePoint>();
  const today = startOfToday();
  for (let i = days - 1; i >= 0; i--) {
    const key = dateKey(today - i * DAY);
    map.set(key, { date: key, tokens: 0, costMicros: 0 });
  }
  for (const e of db.usageEvents) {
    const key = dateKey(e.occurredAt);
    const point = map.get(key);
    if (point) {
      point.tokens += e.tokens;
      point.costMicros += e.costMicros;
    }
  }
  return Array.from(map.values());
}

export function scopeUsage(db: MockDB, field: 'agentId' | 'projectId' | 'taskId', nameOf: (id: string) => string): ScopedUsage[] {
  const map = new Map<string, ScopedUsage>();
  for (const e of db.usageEvents) {
    const key = e[field];
    const item = map.get(key) ?? { key, name: nameOf(key), tokens: 0, costMicros: 0, rounds: 0 };
    item.tokens += e.tokens;
    item.costMicros += e.costMicros;
    item.rounds += e.rounds;
    map.set(key, item);
  }
  return Array.from(map.values()).sort((a, b) => b.tokens - a.tokens);
}

export function budgetSpent(db: MockDB, b: Budget): number {
  const todayStart = startOfToday();
  const monthStart = startOfMonth();
  const scopeEvents = db.usageEvents.filter((e) => {
    if (b.scopeType === 'project') return e.projectId === b.scopeId;
    if (b.scopeType === 'team') return e.teamId === b.scopeId;
    if (b.scopeType === 'agent') return e.agentId === b.scopeId;
    if (b.scopeType === 'task') return e.taskId === b.scopeId;
    return true;
  });
  const periodEvents = scopeEvents.filter((e) => {
    if (b.period === 'day') return e.occurredAt >= todayStart;
    if (b.period === 'month') return e.occurredAt >= monthStart;
    return true;
  });
  return periodEvents.reduce(
    (sum, e) => sum + (b.unit === 'usd' ? e.costMicros : e.tokens),
    0,
  );
}

export function computeBudget(db: MockDB, b: Budget): Budget {
  const spent = budgetSpent(db, b);
  const pct = b.limitValue > 0 ? Math.round((spent / b.limitValue) * 1000) / 10 : 0;
  return {
    ...b,
    spent,
    reserved: 0,
    pct,
    blocked: b.enabled && b.hardStop && spent >= b.limitValue,
  };
}

export function agentNameById(db: MockDB, id: string | null | undefined): string {
  if (!id) return '';
  return db.agents.find((a) => a.id === id)?.name ?? '';
}

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Mirrors the backend review guard: unknown or active tasks fail closed. */

export const USAGE_COMMANDS = [
  'usage_summary',
  'usage_series',
  'usage_by_agent',
  'usage_by_project',
  'usage_by_task',
  'budgets_list',
  'budget_upsert',
  'budget_delete',
] as const satisfies readonly PreviewCommand[];

export function handleUsage<T>(
  ctx: PreviewContext,
  cmd: PreviewCommand,
  args: Record<string, any>,
): T {
  const { db, now, uid, save } = ctx;

  switch (cmd) {
    case 'usage_summary':
      return summaryOf(db) as T;
    case 'usage_series':
      return seriesOf(db, Number(args.days ?? 7)) as T;
    case 'usage_by_agent':
      return scopeUsage(db, 'agentId', (id) => agentNameById(db, id) || id) as T;
    case 'usage_by_project':
      return scopeUsage(
        db,
        'projectId',
        (id) => db.projects.find((p) => p.id === id)?.name ?? id,
      ) as T;
    case 'usage_by_task': {
      let list = scopeUsage(
        db,
        'taskId',
        (id) => db.tasks.find((t) => t.id === id)?.title ?? `任务 ${id.slice(-4)}`,
      );
      if (args.projectId) {
        const ids = new Set(db.tasks.filter((t) => t.projectId === args.projectId).map((t) => t.id));
        list = list.filter((u) => ids.has(u.key));
      }
      return list as T;
    }
    case 'budgets_list':
      return db.budgets.map((b) => computeBudget(db, b)) as T;
    case 'budget_upsert': {
      const limitValue = Number(args.limitValue ?? 0);
      if (limitValue <= 0) throw new Error('预算上限必须大于 0');
      if (args.scopeType !== 'global' && !args.scopeId) throw new Error('请选择预算作用对象');
      const scopeName = (() => {
        switch (args.scopeType) {
          case 'project':
            return db.projects.find((p) => p.id === args.scopeId)?.name ?? '已删除项目';
          case 'team':
            return db.teams.find((t) => t.id === args.scopeId)?.name ?? '已删除团队';
          case 'agent':
            return agentNameById(db, args.scopeId) || '已删除 Agent';
          case 'task':
            return db.tasks.find((t) => t.id === args.scopeId)?.title ?? '已删除任务';
          default:
            return '全局';
        }
      })();
      const existing = args.id ? db.budgets.find((b) => b.id === args.id) : undefined;
      const payload: Budget = {
        id: existing?.id ?? uid('b'),
        scopeType: String(args.scopeType ?? 'global'),
        scopeId: args.scopeType === 'global' ? null : (args.scopeId ?? null),
        scopeName,
        unit: String(args.unit ?? 'tokens'),
        period: String(args.period ?? 'month'),
        limitValue,
        warnPct: Number(args.warnPct ?? 80),
        hardStop: Boolean(args.hardStop),
        enabled: existing?.enabled ?? true,
        spent: 0,
        reserved: 0,
        pct: 0,
        blocked: false,
        createdAt: existing?.createdAt ?? now,
      };
      if (existing) db.budgets = db.budgets.map((b) => (b.id === existing.id ? payload : b));
      else db.budgets.unshift(payload);
      save();
      return payload.id as T;
    }
    case 'budget_delete': {
      db.budgets = db.budgets.filter((b) => b.id !== args.id);
      save();
      return undefined as T;
    }
    default:
      throw new Error(`unhandled usage command: ${cmd}`);
  }
}
