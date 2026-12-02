import { isActiveStatus } from '../taskLifecycle';
import type {
  AgentStat,
  AppInfo,
  AppSettings,
  DashboardSummary,
  DetectedCli,
} from '../types';
import type { PreviewCommand } from './commands';
import type { PreviewContext } from './context';
import { seriesOf, startOfToday, summaryOf } from './usage';

export const SYSTEM_COMMANDS = [
  'app_info',
  'set_backend_lang',
  'app_settings_get',
  'app_settings_save',
  'open_data_dir',
  'sandbox_probe',
  'cli_detect',
  'cli_install',
  'cli_latest_versions',
  'events_list',
  'search_history',
  'dashboard_summary',
] as const satisfies readonly PreviewCommand[];

export function handleSystem(
  ctx: PreviewContext,
  cmd: PreviewCommand,
  args: Record<string, any>,
): unknown {
  const { db, save } = ctx;

  switch (cmd) {
    case 'app_info': {
      const info: AppInfo = {
        version: '0.1.0',
        dataDir: 'C:\\Users\\User\\AppData\\Roaming\\Lumen',
        dbPath: 'C:\\Users\\User\\AppData\\Roaming\\Lumen\\lumen.db',
        gatePort: 17321,
        platform: 'windows',
      };
      return info;
    }
    case 'set_backend_lang':
      return undefined;
    case 'app_settings_get':
      return { ...db.settings };
    case 'app_settings_save':
      db.settings = { ...db.settings, ...(args.settings as AppSettings) };
      save();
      return undefined;
    case 'open_data_dir':
      return undefined;
    case 'sandbox_probe':
      return {
        ok: true,
        profile: 'com.agenthub.desktop.sandbox.probe',
        workRead: true,
        workWrite: true,
        existingRead: true,
        outsideReadBlocked: true,
        userReadBlocked: true,
        outsideWriteBlocked: true,
        homeRedirected: true,
        relayEcho: true,
        stdioForwarded: true,
        hostExitCode: 0,
        detail: '演示数据：浏览器预览不执行真实沙箱自检',
        elapsedMs: 0,
      };
    case 'cli_detect': {
      const list: DetectedCli[] = [
        {
          name: 'Claude Code',
          command: 'claude',
          adapter: 'claude-code',
          version: args.withVersion ? '2.0.14' : null,
          installed: true,
          recommended: true,
          installable: true,
          installHint: 'npm i -g @anthropic-ai/claude-code',
          capabilities: {
            streaming: true,
            streamUsage: true,
            toolApproval: true,
            resume: true,
            budgetEnforcement: true,
            usageSource: 'provider',
          },
        },
        {
          name: 'OpenCode',
          command: 'opencode',
          adapter: 'opencode',
          version: args.withVersion ? '0.9.31' : null,
          installed: true,
          recommended: true,
          installable: true,
          installHint: 'npm i -g opencode-ai',
          capabilities: {
            streaming: true,
            streamUsage: false,
            toolApproval: false,
            resume: false,
            budgetEnforcement: false,
            usageSource: 'estimate',
          },
        },
        {
          name: 'Codex',
          command: 'codex',
          adapter: 'pty',
          version: null,
          installed: false,
          recommended: false,
          installable: true,
          installHint: 'npm i -g @openai/codex',
        },
        {
          name: 'Gemini CLI',
          command: 'gemini',
          adapter: 'pty',
          version: args.withVersion ? '0.6.2' : null,
          installed: true,
          recommended: false,
          installable: true,
          installHint: 'npm i -g @google/gemini-cli',
          capabilities: {
            streaming: true,
            streamUsage: false,
            toolApproval: false,
            resume: false,
            budgetEnforcement: false,
            usageSource: 'estimate',
          },
        },
        {
          name: 'Aider',
          command: 'aider',
          adapter: 'pty',
          version: null,
          installed: false,
          recommended: false,
          installable: true,
          installHint: 'pip install aider-chat',
        },
      ];
      return list;
    }
    case 'cli_install':
      return '演示模式：已模拟完成安装';
    case 'cli_latest_versions': {
      const latest: Record<string, string> = {
        'Claude Code': '2.0.15',
        OpenCode: '0.9.31',
        'Gemini CLI': '0.6.2',
      };
      const names = Array.isArray(args.names) ? (args.names as string[]) : [];
      return names.map((name) => ({
        name,
        latestVersion: latest[name] ?? null,
      }));
    }
    case 'events_list': {
      let list = [...db.events];
      if (args.projectId) list = list.filter((e) => e.projectId === args.projectId);
      if (args.taskId) list = list.filter((e) => e.taskId === args.taskId);
      return list
        .sort((a, b) => b.seq - a.seq)
        .slice(0, Number(args.limit ?? 100));
    }
    case 'search_history': {
      const query = String(args.query ?? '').trim().toLowerCase();
      if (!query) return [];
      return db.messages
        .filter((m) => m.content.toLowerCase().includes(query))
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, Number(args.limit ?? 80));
    }
    case 'dashboard_summary': {
      const agentStats: AgentStat[] = db.agents.map((agent) => {
        const events = db.usageEvents.filter((e) => e.agentId === agent.id);
        const todayStart = startOfToday();
        return {
          id: agent.id,
          name: agent.name,
          adapter: agent.adapter,
          status: agent.status,
          tokens: events.reduce((sum, e) => sum + e.tokens, 0),
          todayTokens: events
            .filter((e) => e.occurredAt >= todayStart)
            .reduce((sum, e) => sum + e.tokens, 0),
          costMicros: events.reduce((sum, e) => sum + e.costMicros, 0),
          rounds: events.reduce((sum, e) => sum + e.rounds, 0),
        };
      });
      const summary: DashboardSummary = {
        usage: summaryOf(db),
        pendingApprovals: db.approvals.filter((a) => a.status === 'pending')
          .length,
        pendingReviews: db.tasks.filter(
          (t) => t.reviewPending && !isActiveStatus(t.status),
        ).length,
        agents: agentStats,
        teams: db.teams.slice(0, 5).map((t) => ({
          ...t,
          projectName: db.projects.find((p) => p.id === t.projectId)?.name ?? null,
        })),
        series: seriesOf(db, 7),
      };
      return summary;
    }
    default:
      throw new Error(`unhandled system command: ${cmd}`);
  }
}
