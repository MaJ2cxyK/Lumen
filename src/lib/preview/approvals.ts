import type { ApprovalRule } from '../types';
import type { PreviewCommand } from './commands';
import type { PreviewContext } from './context';

export const APPROVAL_COMMANDS = [
  'approvals_list',
  'approvals_pending',
  'approval_decide',
  'approval_rules_list',
  'approval_rule_upsert',
  'approval_rule_toggle',
  'approval_rule_delete',
] as const satisfies readonly PreviewCommand[];

export function handleApprovals(
  ctx: PreviewContext,
  cmd: PreviewCommand,
  args: Record<string, any>,
): unknown {
  const { db, now, uid, save, emit, trackEvent } = ctx;

  switch (cmd) {
    case 'approvals_list': {
      let list = [...db.approvals];
      if (args.status) list = list.filter((a) => a.status === args.status);
      return list
        .sort((a, b) => b.createdAt - a.createdAt)
        .map((a) => ({
          ...a,
          taskTitle:
            db.tasks.find((t) => t.id === a.taskId)?.title ??
            a.taskTitle ??
            null,
        }));
    }
    case 'approvals_pending':
      return db.approvals.filter((a) => a.status === 'pending').length;
    case 'approval_decide': {
      const approval = db.approvals.find((a) => a.id === args.approvalId);
      if (!approval) throw new Error('审批不存在');
      if (approval.status !== 'pending') throw new Error('该审批已处理');
      approval.status = args.approve ? 'approved' : 'denied';
      approval.decidedBy = 'user';
      approval.decisionNote = args.note ? String(args.note) : '';
      approval.decidedAt = now;

      if (args.remember && approval.type === 'tool_permission') {
        const detail = approval.detail as Record<string, any>;
        const tool = detail?.toolName;
        if (tool) {
          const matcher: Record<string, unknown> = { tool };
          const command = detail?.toolInput?.command;
          if (tool === 'Bash' && typeof command === 'string') {
            matcher.commandContains = command
              .split(/\s+/)
              .slice(0, 2)
              .join(' ');
          }
          db.rules.unshift({
            id: uid('r'),
            scopeType: 'global',
            scopeId: null,
            match: matcher,
            action: args.approve ? 'allow' : 'deny',
            priority: 10,
            enabled: true,
            createdAt: now,
          });
        }
      }

      if (approval.type === 'stage_gate' && approval.taskId) {
        const task = db.tasks.find((t) => t.id === approval.taskId);
        const detail = approval.detail as Record<string, any>;
        if (task) {
          if (args.approve) {
            task.status = 'running';
            task.stageIndex = Number(
              detail?.nextStageIndex ?? task.stageIndex + 1,
            );
          } else {
            task.status = 'blocked';
          }
          emit('task.updated', {
            taskId: task.id,
            status: task.status,
            stageIndex: task.stageIndex,
          });
        }
      }
      save();
      trackEvent(
        'approval.decided',
        {
          approvalId: approval.id,
          approved: Boolean(args.approve),
          remember: Boolean(args.remember),
        },
        approval.taskId,
      );
      save();
      emit('approval.decided', {
        approvalId: approval.id,
        approved: Boolean(args.approve),
      });
      emit('approvals.changed', {});
      return undefined;
    }
    case 'approval_rules_list':
      return [...db.rules].sort((a, b) => a.priority - b.priority);
    case 'approval_rule_upsert': {
      const action = String(args.action ?? 'ask');
      if (!['allow', 'deny', 'ask'].includes(action)) {
        throw new Error('规则动作必须是 allow/deny/ask');
      }
      const matcher = (args.matcher ?? {}) as Record<string, unknown>;
      if (!matcher.tool && !matcher.commandContains && !matcher.pathGlob) {
        throw new Error('请至少填写工具、命令或路径条件');
      }
      const existing = args.id
        ? db.rules.find((r) => r.id === args.id)
        : undefined;
      const rule: ApprovalRule = {
        id: existing?.id ?? uid('r'),
        scopeType: 'global',
        scopeId: null,
        match: matcher,
        action,
        priority: Number(args.priority ?? 100),
        enabled: existing?.enabled ?? true,
        createdAt: existing?.createdAt ?? now,
      };
      if (existing)
        db.rules = db.rules.map((r) => (r.id === existing.id ? rule : r));
      else db.rules.unshift(rule);
      save();
      return rule.id;
    }
    case 'approval_rule_toggle': {
      const rule = db.rules.find((r) => r.id === args.id);
      if (!rule) throw new Error('规则不存在');
      rule.enabled = Boolean(args.enabled);
      save();
      return undefined;
    }
    case 'approval_rule_delete': {
      db.rules = db.rules.filter((r) => r.id !== args.id);
      save();
      return undefined;
    }
    default:
      throw new Error(`unhandled approval command: ${cmd}`);
  }
}
