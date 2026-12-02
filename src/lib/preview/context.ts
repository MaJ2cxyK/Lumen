import { emitLocal } from '../events';
import type { MockDB } from './store';
import { save, uid } from './store';
import { trackEvent } from './telemetry';

export interface PreviewContext {
  db: MockDB;
  now: number;
  save: () => void;
  emit: (name: string, payload: unknown) => void;
  uid: (prefix: string) => string;
  trackEvent: (
    type: string,
    payload: unknown,
    taskId?: string | null,
  ) => void;
}

export function createPreviewContext(
  db: MockDB,
  now = Date.now(),
): PreviewContext {
  return { db, now, save, emit: emitLocal, uid, trackEvent };
}
