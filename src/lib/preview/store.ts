import type {
  Agent,
  AppSettings,
  Approval,
  ApprovalRule,
  Attachment,
  BackupFile,
  Budget,
  ChecklistItem,
  EventItem,
  ExtensionItem,
  Message,
  Project,
  Provider,
  ReviewFile,
  Run,
  Seat,
  Task,
  Team,
  ToolCall,
} from '../types';
import { seed } from './seed';
export interface MockUsageEvent {
  id: string;
  agentId: string;
  projectId: string;
  teamId: string;
  taskId: string;
  tokens: number;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
  rounds: number;
  occurredAt: number;
}

export interface MockReview {
  taskId: string;
  files: ReviewFile[];
  pendingCommits: number;
  diffs: Record<string, string>;
}

export interface MockDB {
  projects: Project[];
  agents: Agent[];
  teams: Team[];
  seats: Seat[];
  tasks: Task[];
  runs: Run[];
  toolCalls: ToolCall[];
  reviews: MockReview[];
  messages: Message[];
  usageEvents: MockUsageEvent[];
  budgets: Budget[];
  approvals: Approval[];
  rules: ApprovalRule[];
  events: EventItem[];
  providers: Provider[];
  extensions: ExtensionItem[];
  attachments: Attachment[];
  taskDeps: { taskId: string; dependsOnId: string }[];
  checklists: Record<string, ChecklistItem[]>;
  settings: AppSettings;
  seq: number;
}

const KEY = 'agenthub.mock.v1';
const BACKUP_KEY = 'agenthub.mock.backups.v1';
export const DAY = 86_400_000;
let data: MockDB | null = null;

export function mockBackups(): BackupFile[] {
  try {
    return JSON.parse(localStorage.getItem(BACKUP_KEY) ?? '[]') as BackupFile[];
  } catch {
    return [];
  }
}

export function saveMockBackups(items: BackupFile[]) {
  localStorage.setItem(BACKUP_KEY, JSON.stringify(items.slice(0, 7)));
}

export function uid(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}${rand}`;
}

export function save() {
  if (data) localStorage.setItem(KEY, JSON.stringify(data));
}

export function load(): MockDB {
  if (!data) {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      try {
        data = JSON.parse(raw) as MockDB;
      } catch {
        data = null;
      }
    }
    if (!data) {
      data = seed();
      save();
    } else {
      data.providers = data.providers ?? [];
      data.extensions = data.extensions ?? [];
      data.toolCalls = data.toolCalls ?? [];
      data.reviews = data.reviews ?? [];
      data.attachments = data.attachments ?? [];
      data.taskDeps = data.taskDeps ?? [];
      data.checklists = data.checklists ?? {};
      data.agents = data.agents.map((agent) => ({
        ...agent,
        providerId: agent.providerId ?? null,
      }));
    }
  }
  return data;
}
export function resetMockData() {
  data = null;
  localStorage.removeItem(KEY);
  load();
}