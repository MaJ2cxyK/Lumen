import { api } from './api';
import type {
  Attachment,
  ChecklistItem,
  Message,
  ReviewBranchInfo,
  Run,
  Seat,
  SnapshotItem,
  Task,
  TaskDependency,
  ToolCall,
} from './types';

export type TaskDetailReaderApi = Pick<
  typeof api,
  | 'taskGet'
  | 'taskMessages'
  | 'runsList'
  | 'seatsList'
  | 'toolCallsList'
  | 'taskChildren'
  | 'taskDependencies'
  | 'taskChecklistGet'
  | 'taskAttachments'
  | 'tasksList'
  | 'taskReviewBranchInfo'
  | 'taskSnapshots'
>;

export interface TaskDetailData {
  task: Task;
  messages: Message[];
  runs: Run[];
  seats: Seat[];
  toolCalls: ToolCall[];
  children: Task[];
  dependencies: TaskDependency[];
  checklist: ChecklistItem[];
  attachments: Attachment[];
  projectTasks: Task[];
  branch: ReviewBranchInfo;
  snapshots: SnapshotItem[];
}

export interface TaskDetailReaderOptions {
  /** Called as soon as the task row is available, before the parallel loads. */
  onTask?: (task: Task) => void;
}

/** Loads everything the task detail view renders, with the stores normalized. */
export async function loadTaskDetail(
  id: string,
  options: TaskDetailReaderOptions = {},
  client: TaskDetailReaderApi = api,
): Promise<TaskDetailData> {
  const task = await client.taskGet(id);
  options.onTask?.(task);

  const [
    messages,
    runs,
    seatList,
    toolCalls,
    children,
    dependencies,
    checklist,
    attachments,
    projectTasks,
    branch,
    snapshots,
  ] = await Promise.all([
    client.taskMessages(id),
    client.runsList({ taskId: id, limit: 50 }),
    task.teamId ? client.seatsList(task.teamId) : Promise.resolve<Seat[]>([]),
    client.toolCallsList(id, 200),
    client.taskChildren(id),
    client.taskDependencies(id),
    client.taskChecklistGet(id),
    client.taskAttachments(id),
    client.tasksList({ projectId: task.projectId }),
    client.taskReviewBranchInfo(id),
    client.taskSnapshots(id),
  ]);

  return {
    task,
    messages,
    runs,
    seats: [...seatList].sort((a, b) => a.orderIndex - b.orderIndex),
    toolCalls,
    children,
    dependencies,
    checklist,
    attachments,
    projectTasks: projectTasks.filter((item) => item.id !== task.id),
    branch,
    snapshots,
  };
}
