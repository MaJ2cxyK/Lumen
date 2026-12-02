import type {
  Agent,
  AgentStat,
  AppInfo,
  AppSettings,
  Approval,
  ApprovalRule,
  Attachment,
  BackupFile,
  Budget,
  ChecklistItem,
  DashboardSummary,
  DetectedCli,
  EventItem,
  ExtensionItem,
  Message,
  Project,
  Provider,
  ReviewDiff,
  ReviewFile,
  ReviewSnapshot,
  Run,
  ScopedUsage,
  Seat,
  Task,
  TaskDependency,
  Team,
  TeamTemplate,
  ToolCall,
  UsagePoint,
  UsageSummary,
} from '../types';
import { DAY, type MockDB } from './store';

const demoLang = (() => {
  try {
    return localStorage.getItem('lumen.lang') === 'en' ? 'en' : 'zh';
  } catch {
    return 'zh';
  }
})();

const DEMO_EN: Record<string, string> = {
  '软件研发组': 'Software Team',
  '从需求澄清、架构设计、编码实现到测试与交付的完整研发流水线':
    'A complete pipeline from discovery and architecture through implementation, testing, and delivery',
  '产品经理': 'Product Manager',
  '目标拆解、用户故事、功能边界与验收标准':
    'Goals, user stories, scope, and acceptance criteria',
  '系统架构师': 'System Architect',
  '技术方案、模块划分、接口契约与风险评估':
    'Technical design, module boundaries, interface contracts, and risk assessment',
  '研发工程师': 'Software Engineer',
  '按架构落地代码、补充测试、修复问题':
    'Implement code against the architecture, add tests, and fix issues',
  '测试工程师': 'QA Engineer',
  '验证验收标准、回归风险、缺陷复现与报告':
    'Verify acceptance criteria, regression risk, defect reproduction, and reporting',
  '交付总监': 'Delivery Lead',
  '汇总产物、检查交付完整性、输出最终说明':
    'Collect artifacts, check delivery completeness, and write the final summary',
  '办公协作组': 'Office Collaboration Team',
  '面向文档、资料与日常办公产出的轻量协作团队':
    'A lightweight team for documents, research, and everyday office deliverables',
  '需求整理': 'Requirements Editor',
  '澄清目标、受众、交付格式与截止时间':
    'Clarify goals, audience, delivery format, and deadlines',
  '资料研究员': 'Research Analyst',
  '收集与核对资料、提炼要点、标注来源':
    'Collect and verify sources, extract key points, and cite references',
  '文档工程师': 'Documentation Engineer',
  '按目标撰写、整理文档、表格或演示材料':
    'Write and organize documents, spreadsheets, or presentations against the goals',
  '审核交付': 'Delivery Reviewer',
  '检查准确性、完整性与格式，输出交付说明':
    'Check accuracy, completeness, and formatting; write the delivery notes',
  '量化研究组': 'Quant Research Team',
  '围绕研究假设组织数据、验证过程与最终结论的协作团队':
    'A collaborative team that organizes data, validation, and conclusions around research hypotheses',
  '投研需求': 'Research Requirements',
  '明确研究标的、时间窗口、数据来源与输出格式':
    'Define the target, time window, data sources, and output format',
  '基本面分析师': 'Fundamentals Analyst',
  '财报与行业数据、关键指标与估值假设':
    'Financial reports, industry data, key metrics, and valuation assumptions',
  '量价分析师': 'Market Structure Analyst',
  '价格、成交量与市场结构，识别趋势和关键区间':
    'Price, volume, and market structure; trends and key ranges',
  '风控专员': 'Risk Controller',
  '敞口测算、情景分析、仓位与止损约束':
    'Exposure measurement, scenario analysis, position sizing, and stop-loss limits',
  '研究主管': 'Research Lead',
  '汇总分歧、校验证据、形成研究结论':
    'Consolidates disagreements, checks evidence, and concludes',
  'Lumen 工作台': 'Lumen Workspace',
  '多 Agent 协同工作台本体，包含编排、审批与用量统计。':
    'The multi-agent workbench itself, including orchestration, approvals, and usage tracking.',
  '实现登录与权限体系': 'Implement sign-in and permissions',
  '为桌面端补充账号登录、会话保持与基于角色的权限控制，要求与现有 Rust 后端打通。':
    'Add account sign-in, session persistence, and role-based access control to the desktop app, integrated with the existing Rust backend.',
  '1. 支持账号密码登录与手机号验证码登录\n2. 会话过期自动续期\n3. 无权限操作返回明确错误':
    '1. Support password and SMS-code sign-in\n2. Renew sessions automatically when they expire\n3. Return clear errors for unauthorized actions',
  '整理 Q4 运营复盘报告': 'Prepare the Q4 operations review',
  '汇总第四季度关键指标，输出结构化复盘文档与改进项。':
    'Summarize Q4 key metrics and produce a structured review document with improvement items.',
  '包含目标达成率、问题清单与下季度行动项':
    'Cover goal attainment, the issue list, and next-quarter action items',
  '读取 128 行，识别出 4 个角色校验分支。':
    'Read 128 lines; identified 4 role-check branches.',
  '构建前端产物': 'Build the frontend bundle',
  '任务已派发至「软件研发组」，共 5 个席位。':
    'Task dispatched to Software Team with 5 seats.',
  '## 需求拆解\n\n已完成登录与权限体系的需求拆解：\n\n- **登录方式**：账号密码 + 手机号验证码\n- **会话策略**：JWT 短期票据 + 刷新令牌\n- **权限模型**：角色 + 权限点，按项目隔离\n\n验收标准已同步到任务详情，建议进入架构设计阶段。':
    '## Requirement breakdown\n\nSign-in and permissions have been broken down:\n\n- **Sign-in methods**: password plus SMS code\n- **Session strategy**: short-lived JWT plus refresh token\n- **Permission model**: roles plus permission points, isolated per project\n\nAcceptance criteria are synced to the task; proceed to architecture design.',
  '补充：登录需要支持手机号验证码，验证码 5 分钟过期。':
    'Note: sign-in must support SMS codes; codes expire after 5 minutes.',
  '### 架构结论\n\n采用「认证服务 + 资源服务」分层结构，认证服务负责签发与续期，资源服务只校验权限点。\n\n```ts\ntype Session = {\n  token: string;\n  refreshToken: string;\n  expiresAt: number;\n};\n```\n\n接口契约已整理为 4 个端点，接下来由研发工程师落地。':
    '### Architecture decision\n\nUse a layered "auth service + resource service" design: the auth service issues and refreshes sessions, while the resource service only checks permission points.\n\n```ts\ntype Session = {\n  token: string;\n  refreshToken: string;\n  expiresAt: number;\n};\n```\n\nThe interface contract is organized into 4 endpoints; implementation is next.',
  '任务执行完成，等待阶段门禁审批。':
    'Run complete; waiting for the stage gate approval.',
  'Q4 运营复盘提纲：\n\n1. 目标与达成率\n2. 关键动作复盘\n3. 问题与风险\n4. 下季度行动项\n\n完整报告已生成，请审批后进入下一席位。':
    'Q4 operations review outline:\n\n1. Goals and attainment\n2. Key actions\n3. Issues and risks\n4. Next-quarter action items\n\nThe full report is ready; approve to move to the next seat.',
  '全局': 'Global',
  '阶段门禁：产品经理，整理 Q4 运营复盘报告':
    'Stage gate: Product Manager, Prepare the Q4 operations review',
  '已完成复盘报告提纲与初稿，覆盖目标达成率、关键动作、问题清单与下季度行动项。建议进入架构评审阶段。':
    'The outline and first draft are complete, covering goal attainment, key actions, issues, and next-quarter action items. Proceed to architecture review.',
  '工具授权：Bash': 'Tool approval: Bash',
  '命令执行需要人工确认': 'Command execution requires manual confirmation',
  '阶段门禁：产品经理，实现登录与权限体系':
    'Stage gate: Product Manager, Implement sign-in and permissions',
  '需求清晰，继续。': 'Requirements are clear; continue.',
  '全局，每月美元': 'Global, monthly USD',
};

function localizeDemo<T>(value: T): T {
  if (demoLang !== 'en') return value;
  return localizeValue(value) as T;
}

function localizeValue(value: unknown): unknown {
  if (typeof value === 'string') {
    const exact = DEMO_EN[value];
    if (exact) return exact;
    let text = value;
    for (const [zh, en] of Object.entries(DEMO_EN)) {
      if (zh.length >= 4 && text.includes(zh)) text = text.split(zh).join(en);
    }
    return text;
  }
  if (Array.isArray(value)) return value.map(localizeValue);
  if (value && typeof value === 'object') {
    const copy: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      copy[key] = localizeValue(item);
    }
    return copy;
  }
  return value;
}

export const TEMPLATES: TeamTemplate[] = localizeDemo([
  {
    key: 'software-dev',
    name: '软件研发组',
    description: '从需求澄清、架构设计、编码实现到测试与交付的完整研发流水线',
    icon: 'code',
    roles: [
      {
        roleKey: 'pm',
        roleName: '产品经理',
        responsibility: '目标拆解、用户故事、功能边界与验收标准',
        capability: 'office',
        gate: false,
      },
      {
        roleKey: 'architect',
        roleName: '系统架构师',
        responsibility: '技术方案、模块划分、接口契约与风险评估',
        capability: 'code',
        gate: true,
      },
      {
        roleKey: 'developer',
        roleName: '研发工程师',
        responsibility: '按架构落地代码、补充测试、修复问题',
        capability: 'code',
        gate: false,
      },
      {
        roleKey: 'qa',
        roleName: '测试工程师',
        responsibility: '验证验收标准、回归风险、缺陷复现与报告',
        capability: 'code',
        gate: true,
      },
      {
        roleKey: 'delivery',
        roleName: '交付总监',
        responsibility: '汇总产物、检查交付完整性、输出最终说明',
        capability: 'review',
        gate: false,
      },
    ],
  },
  {
    key: 'office-ops',
    name: '办公协作组',
    description: '面向文档、资料与日常办公产出的轻量协作团队',
    icon: 'briefcase',
    roles: [
      {
        roleKey: 'intake',
        roleName: '需求整理',
        responsibility: '澄清目标、受众、交付格式与截止时间',
        capability: 'office',
        gate: false,
      },
      {
        roleKey: 'researcher',
        roleName: '资料研究员',
        responsibility: '收集与核对资料、提炼要点、标注来源',
        capability: 'research',
        gate: false,
      },
      {
        roleKey: 'writer',
        roleName: '文档工程师',
        responsibility: '按目标撰写、整理文档、表格或演示材料',
        capability: 'office',
        gate: false,
      },
      {
        roleKey: 'reviewer',
        roleName: '审核交付',
        responsibility: '检查准确性、完整性与格式，输出交付说明',
        capability: 'review',
        gate: true,
      },
    ],
  },
  {
    key: 'quant-research',
    name: '量化研究组',
    description: '围绕研究假设组织数据、验证过程与最终结论的协作团队',
    icon: 'trending',
    roles: [
      {
        roleKey: 'scope',
        roleName: '投研需求',
        responsibility: '明确研究标的、时间窗口、数据来源与输出格式',
        capability: 'office',
        gate: false,
      },
      {
        roleKey: 'fundamental',
        roleName: '基本面分析师',
        responsibility: '财报与行业数据、关键指标与估值假设',
        capability: 'research',
        gate: false,
      },
      {
        roleKey: 'technical',
        roleName: '量价分析师',
        responsibility: '价格、成交量与市场结构，识别趋势和关键区间',
        capability: 'research',
        gate: false,
      },
      {
        roleKey: 'risk',
        roleName: '风控专员',
        responsibility: '敞口测算、情景分析、仓位与止损约束',
        capability: 'review',
        gate: true,
      },
      {
        roleKey: 'director',
        roleName: '研究主管',
        responsibility: '汇总分歧、校验证据、形成研究结论',
        capability: 'review',
        gate: true,
      },
    ],
  },
]);

export function seed(): MockDB {
  const now = Date.now();
  const base: MockDB = {
    projects: [],
    agents: [],
    teams: [],
    seats: [],
    tasks: [],
    runs: [],
    toolCalls: [],
    reviews: [],
    messages: [],
    usageEvents: [],
    budgets: [],
    approvals: [],
    rules: [],
    events: [],
    providers: [],
    extensions: [],
    attachments: [],
    taskDeps: [],
    checklists: {},
    settings: {
      maxConcurrentRuns: 3,
      approvalTimeoutSecs: 600,
      transcriptRetentionDays: 90,
      notify: true,
      proxyEnabled: true,
      runMaxMinutes: 180,
      hookStrict: false,
      nonClaudeRunApproval: true,
      sandboxEnabled: true,
    },
    seq: 0,
  };

  const projectId = 'p_demo';
  base.projects.push({
    id: projectId,
    name: 'Lumen 工作台',
    path: 'D:\\Projects\\lumen',
    kind: 'app',
    description: '多 Agent 协同工作台本体，包含编排、审批与用量统计。',
    isGit: true,
    gitReason: null,
    createdAt: now - 12 * DAY,
    updatedAt: now - 2 * 3600_000,
  });

  base.agents.push({
    id: 'a_claude',
    name: 'Claude Code',
    kind: 'cli',
    adapter: 'claude-code',
    command: 'claude',
    model: 'claude-sonnet-4-5',
    status: 'running',
    version: '2.0.14',
    capabilities: { streamUsage: true, toolApproval: true },
    lastSeenAt: now - 120_000,
    createdAt: now - 20 * DAY,
  });
  base.agents.push({
    id: 'a_opencode',
    name: 'OpenCode',
    kind: 'cli',
    adapter: 'opencode',
    command: 'opencode',
    model: 'gpt-5-codex',
    status: 'idle',
    version: '0.9.31',
    capabilities: { streamUsage: false, toolApproval: false },
    lastSeenAt: now - 3600_000,
    createdAt: now - 15 * DAY,
  });

  const template = TEMPLATES[0];
  const teamId = 't_demo';
  base.teams.push({
    id: teamId,
    projectId,
    name: '软件研发组',
    templateKey: template.key,
    description: template.description,
    seatsCount: template.roles.length,
    assignedCount: 3,
    createdAt: now - 10 * DAY,
  });
  template.roles.forEach((role, index) => {
    base.seats.push({
      id: `s_${role.roleKey}`,
      teamId,
      roleKey: role.roleKey,
      roleName: role.roleName,
      responsibility: role.responsibility,
      agentId: index < 3 ? (index % 2 === 0 ? 'a_claude' : 'a_opencode') : null,
      agentName: index < 3 ? (index % 2 === 0 ? 'Claude Code' : 'OpenCode') : null,
      orderIndex: index,
      gate: role.gate,
    });
  });

  const task1: Task = {
    id: 'task_demo_1',
    projectId,
    projectName: 'Lumen 工作台',
    teamId,
    teamName: '软件研发组',
    title: '实现登录与权限体系',
    description:
      '为桌面端补充账号登录、会话保持与基于角色的权限控制，要求与现有 Rust 后端打通。',
    acceptance:
      '1. 支持账号密码登录与手机号验证码登录\n2. 会话过期自动续期\n3. 无权限操作返回明确错误',
    mandate: 'ask',
    workDir: 'C:\\Lumen\\worktrees\\task_demo_1',
    status: 'running',
    priority: 1,
    assigneeSeatId: 's_architect',
    stageIndex: 1,
    stageKey: 'architect',
    actualTokens: 186_420,
    actualCostMicros: 912_000,
    createdAt: now - 3 * 3600_000,
    startedAt: now - 2 * 3600_000,
  };
  base.tasks.push(task1);

  base.reviews.push({
    taskId: task1.id,
    pendingCommits: 0,
    files: [
      {
        path: 'src/auth/login.ts',
        code: '??',
        status: 'untracked',
        additions: 48,
        deletions: 0,
        binary: false,
      },
      {
        path: 'src/router/index.ts',
        code: 'M',
        status: 'modified',
        additions: 6,
        deletions: 2,
        binary: false,
      },
    ],
    diffs: {
      'src/auth/login.ts': [
        'diff --git a/src/auth/login.ts b/src/auth/login.ts',
        'new file mode 100644',
        '--- /dev/null',
        '+++ b/src/auth/login.ts',
        '@@ -0,0 +1,7 @@',
        '+export async function login(input: LoginInput) {',
        '+  const session = await api.login(input);',
        '+  if (!session) throw new Error("登录失败");',
        '+  await store.saveSession(session);',
        '+  return session;',
        '+}',
        '+',
      ].join('\n'),
      'src/router/index.ts': [
        'diff --git a/src/router/index.ts b/src/router/index.ts',
        '--- a/src/router/index.ts',
        '+++ b/src/router/index.ts',
        '@@ -12,5 +12,9 @@',
        '   { path: "/tasks", element: <Tasks /> },',
        '+  {',
        '+    path: "/tasks/:id",',
        '+    element: <TaskDetail />,',
        '+  },',
        '   { path: "/teams", element: <Teams /> },',
      ].join('\n'),
    },
  });
  base.tasks.push({
    id: 'task_demo_2',
    projectId,
    projectName: 'Lumen 工作台',
    teamId,
    teamName: '软件研发组',
    title: '整理 Q4 运营复盘报告',
    description: '汇总第四季度关键指标，输出结构化复盘文档与改进项。',
    acceptance: '包含目标达成率、问题清单与下季度行动项',
    mandate: 'auto',
    workDir: null,
    status: 'waiting_approval',
    priority: 2,
    assigneeSeatId: 's_pm',
    stageIndex: 0,
    stageKey: 'pm',
    actualTokens: 48_200,
    actualCostMicros: 231_000,
    createdAt: now - 26 * 3600_000,
    startedAt: now - 25 * 3600_000,
  });

  const run1: Run = {
    id: 'run_demo_1',
    taskId: task1.id,
    seatId: 's_pm',
    agentId: 'a_claude',
    agentName: 'Claude Code',
    seatName: '产品经理',
    stageKey: 'pm',
    status: 'completed',
    externalSessionId: 'claude_demo_seed_01',
    isolation: 'appcontainer',
    inputTokens: 21_400,
    outputTokens: 6_800,
    costMicros: 148_000,
    error: null,
    startedAt: now - 2 * 3600_000,
    endedAt: now - 2 * 3600_000 + 420_000,
  };
  const run2: Run = {
    id: 'run_demo_2',
    taskId: task1.id,
    seatId: 's_architect',
    agentId: 'a_opencode',
    agentName: 'OpenCode',
      seatName: '系统架构师',
    stageKey: 'architect',
    status: 'running',
    externalSessionId: 'oc_demo_seed_02',
    isolation: 'process',
    inputTokens: 46_200,
    outputTokens: 12_400,
    costMicros: 392_000,
    error: null,
    startedAt: now - 900_000,
  };
  base.runs.push(run1, run2);

  base.toolCalls.push(
    {
      id: `${run1.id}:tool_read`,
      runId: run1.id,
      toolName: 'Read',
      input: { file_path: 'src/routes/auth.ts' },
      output: '读取 128 行，识别出 4 个角色校验分支。',
      status: 'completed',
      riskLevel: 'low',
      createdAt: now - 2 * 3600_000 + 90_000,
      finishedAt: now - 2 * 3600_000 + 92_400,
    },
    {
      id: `${run1.id}:tool_grep`,
      runId: run1.id,
      toolName: 'Grep',
      input: { pattern: 'requireRole\\(', path: 'src' },
      output: 'src/middleware/guard.ts:18\nsrc/routes/orders.ts:42',
      status: 'completed',
      riskLevel: 'low',
      createdAt: now - 2 * 3600_000 + 150_000,
      finishedAt: now - 2 * 3600_000 + 151_200,
    },
    {
      id: `${run2.id}:tool_bash`,
      runId: run2.id,
      toolName: 'Bash',
      input: { command: 'npm run build', description: '构建前端产物' },
      output: null,
      status: 'running',
      riskLevel: 'high',
      createdAt: now - 240_000,
      finishedAt: null,
    },
  );

  base.messages.push(
    {
      id: 'm_seed_1',
      taskId: task1.id,
      runId: null,
      seatId: null,
      agentId: null,
      seatName: null,
      agentName: null,
      kind: 'system',
      role: 'system',
      content: '任务已派发至「软件研发组」，共 5 个席位。',
      metadata: {},
      createdAt: now - 2 * 3600_000,
    },
    {
      id: 'm_seed_2',
      taskId: task1.id,
      runId: run1.id,
      seatId: 's_pm',
      agentId: 'a_claude',
      seatName: '产品经理',
      agentName: 'Claude Code',
      kind: 'chat',
      role: 'assistant',
      content:
        '## 需求拆解\n\n已完成登录与权限体系的需求拆解：\n\n- **登录方式**：账号密码 + 手机号验证码\n- **会话策略**：JWT 短期票据 + 刷新令牌\n- **权限模型**：角色 + 权限点，按项目隔离\n\n验收标准已同步到任务详情，建议进入架构设计阶段。',
      metadata: { source: 'agent' },
      createdAt: now - 2 * 3600_000 + 420_000,
    },
    {
      id: 'm_seed_3',
      taskId: task1.id,
      runId: null,
      seatId: null,
      agentId: null,
      seatName: null,
      agentName: null,
      kind: 'chat',
      role: 'user',
      content: '补充：登录需要支持手机号验证码，验证码 5 分钟过期。',
      metadata: { source: 'user' },
      createdAt: now - 1100_000,
    },
    {
      id: 'm_seed_4',
      taskId: task1.id,
      runId: run2.id,
      seatId: 's_architect',
      agentId: 'a_opencode',
      seatName: '系统架构师',
      agentName: 'OpenCode',
      kind: 'chat',
      role: 'assistant',
      content:
        '### 架构结论\n\n采用「认证服务 + 资源服务」分层结构，认证服务负责签发与续期，资源服务只校验权限点。\n\n```ts\ntype Session = {\n  token: string;\n  refreshToken: string;\n  expiresAt: number;\n};\n```\n\n接口契约已整理为 4 个端点，接下来由研发工程师落地。',
      metadata: { source: 'agent' },
      createdAt: now - 300_000,
    },
    {
      id: 'm_seed_5',
      taskId: 'task_demo_2',
      runId: null,
      seatId: null,
      agentId: null,
      seatName: null,
      agentName: null,
      kind: 'system',
      role: 'system',
      content: '任务执行完成，等待阶段门禁审批。',
      metadata: {},
      createdAt: now - 24 * 3600_000,
    },
    {
      id: 'm_seed_6',
      taskId: 'task_demo_2',
      runId: null,
      seatId: 's_pm',
      agentId: 'a_claude',
      seatName: '产品经理',
      agentName: 'Claude Code',
      kind: 'chat',
      role: 'assistant',
      content:
        'Q4 运营复盘提纲：\n\n1. 目标与达成率\n2. 关键动作复盘\n3. 问题与风险\n4. 下季度行动项\n\n完整报告已生成，请审批后进入下一席位。',
      metadata: { source: 'agent' },
      createdAt: now - 24 * 3600_000 + 300_000,
    },
  );

  let rnd = 20260101;
  const rand = () => {
    rnd = (rnd * 1103515245 + 12345) % 2147483648;
    return rnd / 2147483648;
  };
  for (let d = 29; d >= 0; d--) {
    const count = d === 0 ? 4 : 2 + Math.floor(rand() * 4);
    for (let i = 0; i < count; i++) {
      const agent = i % 2 === 0 ? base.agents[0] : base.agents[1];
      const task = i % 3 === 0 ? base.tasks[1] : base.tasks[0];
      const tokens = 3_000 + Math.floor(rand() * 24_000);
      const inputTokens = Math.round(tokens * 0.78);
      base.usageEvents.push({
        id: `u_${d}_${i}`,
        agentId: agent.id,
        projectId,
        teamId,
        taskId: task.id,
        tokens,
        inputTokens,
        outputTokens: tokens - inputTokens,
        costMicros: Math.round(tokens * (agent.id === 'a_claude' ? 5.4 : 2.4)),
        rounds: 1 + Math.floor(rand() * 3),
        occurredAt:
          d === 0 ? now - (i + 1) * 7 * 60_000 : now - d * DAY - (i + 1) * 1_900_000,
      });
    }
  }

  base.budgets.push(
    {
      id: 'b_global',
      scopeType: 'global',
      scopeId: null,
      scopeName: '全局',
      unit: 'usd',
      period: 'month',
      limitValue: 2_500_000,
      warnPct: 80,
      hardStop: true,
      enabled: true,
      spent: 0,
      reserved: 0,
      pct: 0,
      blocked: false,
      createdAt: now - 8 * DAY,
    },
    {
      id: 'b_project',
      scopeType: 'project',
      scopeId: projectId,
      scopeName: 'Lumen 工作台',
      unit: 'tokens',
      period: 'day',
      limitValue: 200_000,
      warnPct: 80,
      hardStop: false,
      enabled: true,
      spent: 0,
      reserved: 0,
      pct: 0,
      blocked: false,
      createdAt: now - 7 * DAY,
    },
    {
      id: 'b_agent',
      scopeType: 'agent',
      scopeId: 'a_claude',
      scopeName: 'Claude Code',
      unit: 'usd',
      period: 'month',
      limitValue: 12_000_000,
      warnPct: 80,
      hardStop: false,
      enabled: true,
      spent: 0,
      reserved: 0,
      pct: 0,
      blocked: false,
      createdAt: now - 6 * DAY,
    },
  );

  base.approvals.push(
    {
      id: 'ap_stage',
      taskId: 'task_demo_2',
      taskTitle: '整理 Q4 运营复盘报告',
      runId: null,
      type: 'stage_gate',
      riskLevel: 'medium',
      title: '阶段门禁：产品经理，整理 Q4 运营复盘报告',
      detail: {
        stageIndex: 0,
        nextStageIndex: 1,
        roleName: '产品经理',
        summary:
          '已完成复盘报告提纲与初稿，覆盖目标达成率、关键动作、问题清单与下季度行动项。建议进入架构评审阶段。',
      },
      status: 'pending',
      requestedBy: 'Claude Code',
      decidedBy: null,
      decisionNote: null,
      createdAt: now - 23 * 3600_000,
      decidedAt: null,
    },
    {
      id: 'ap_tool',
      taskId: 'task_demo_1',
      taskTitle: '实现登录与权限体系',
      runId: 'run_demo_2',
      type: 'tool_permission',
      riskLevel: 'high',
      title: '工具授权：Bash',
      detail: {
        toolName: 'Bash',
        toolInput: { command: 'npm run build', description: '构建前端产物' },
        cwd: 'D:\\Projects\\agenthub',
        reason: '命令执行需要人工确认',
        seatName: '系统架构师',
        agentName: 'OpenCode',
      },
      status: 'pending',
      requestedBy: 'OpenCode',
      decidedBy: null,
      decisionNote: null,
      createdAt: now - 420_000,
      decidedAt: null,
    },
    {
      id: 'ap_decided',
      taskId: 'task_demo_1',
      taskTitle: '实现登录与权限体系',
      runId: 'run_demo_1',
      type: 'stage_gate',
      riskLevel: 'low',
      title: '阶段门禁：产品经理，实现登录与权限体系',
      detail: { stageIndex: 0, nextStageIndex: 1, roleName: '产品经理' },
      status: 'approved',
      requestedBy: 'Claude Code',
      decidedBy: 'user',
      decisionNote: '需求清晰，继续。',
      createdAt: now - 2 * 3600_000 + 500_000,
      decidedAt: now - 2 * 3600_000 + 620_000,
    },
  );

  base.rules.push(
    {
      id: 'r_1',
      scopeType: 'global',
      scopeId: null,
      match: { tool: 'Read' },
      action: 'allow',
      priority: 10,
      enabled: true,
      createdAt: now - 8 * DAY,
    },
    {
      id: 'r_2',
      scopeType: 'global',
      scopeId: null,
      match: { tool: 'Bash', commandContains: 'rm -rf' },
      action: 'deny',
      priority: 5,
      enabled: true,
      createdAt: now - 8 * DAY,
    },
    {
      id: 'r_3',
      scopeType: 'global',
      scopeId: null,
      match: { tool: 'Write', pathGlob: 'src/**' },
      action: 'ask',
      priority: 100,
      enabled: true,
      createdAt: now - 5 * DAY,
    },
  );

  const eventSeeds: Array<[string, string | null, unknown, number]> = [
    ['project.created', 'user', { name: 'Lumen 工作台' }, now - 12 * DAY],
    ['task.created', 'user', { title: '实现登录与权限体系' }, now - 3 * 3600_000],
    ['task.dispatched', 'user', { stageIndex: 0 }, now - 2 * 3600_000],
    ['run.started', 'system', { seat: '产品经理' }, now - 2 * 3600_000],
    ['run.completed', 'system', { tokens: 28_200 }, now - 2 * 3600_000 + 420_000],
    ['approval.requested', 'gate', { type: 'stage_gate' }, now - 2 * 3600_000 + 440_000],
    ['approval.decided', 'user', { approved: true }, now - 2 * 3600_000 + 620_000],
    ['run.started', 'system', { seat: '系统架构师' }, now - 900_000],
    ['approval.requested', 'gate', { type: 'tool_permission', tool: 'Bash' }, now - 420_000],
    ['budget.alert', 'budget-engine', { level: 'warning', name: '全局，每月美元' }, now - 300_000],
    ['usage.updated', 'system', { tokens: 58_600 }, now - 200_000],
  ];
  eventSeeds.forEach(([type, actor, payload, at], index) => {
    base.seq = index + 1;
    base.events.push({
      id: `e_seed_${index}`,
      seq: base.seq,
      projectId,
      taskId: index > 0 ? 'task_demo_1' : null,
      runId: null,
      type,
      actor,
      payload,
      createdAt: at,
    });
  });

  return localizeDemo(base);
}
