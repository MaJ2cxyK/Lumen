import type { EventItem } from '../types';
import { load, uid } from './store';

export function trackEvent(
  type: string,
  payload: unknown,
  taskId?: string | null,
) {
  const db = load();
  db.seq += 1;
  const event: EventItem = {
    id: uid('e'),
    seq: db.seq,
    projectId: null,
    taskId: taskId ?? null,
    runId: null,
    type,
    actor: 'user',
    payload,
    createdAt: Date.now(),
  };
  db.events.push(event);
}
