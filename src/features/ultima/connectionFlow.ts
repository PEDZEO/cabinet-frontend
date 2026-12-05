export const ULTIMA_CONNECTION_STATE_KEY = 'ultima_connection_flow_v1';
export const ULTIMA_CONNECTION_PENDING_STEP2_KEY = 'ultima_connection_pending_step2_v1';
export const ULTIMA_CONNECTION_REMINDER_HIDDEN_KEY = 'ultima_connection_reminder_hidden_v1';
export const ULTIMA_CONNECTION_COMPLETED_KEY = 'ultima_connection_completed_v1';
const CONFIRMED_IMPORT_PREFIX = '3-confirmed:';

export type ConfirmedConnectionClient = { platform: string; appKey: string };

function getUserScopedKey(baseKey: string, userId: number | null | undefined): string {
  return `${baseKey}:${userId ?? 'guest'}`;
}

export function readUltimaConnectionStep(userId: number | null | undefined): 1 | 2 | 3 {
  try {
    const raw = localStorage.getItem(getUserScopedKey(ULTIMA_CONNECTION_STATE_KEY, userId));
    if (raw?.startsWith(CONFIRMED_IMPORT_PREFIX)) {
      return readConfirmedConnectionClient(userId) ? 3 : 2;
    }
    // Old clients wrote step 3 even when returning from a failed import.
    if (raw === '3') return readUltimaConnectionCompleted(userId) ? 3 : 2;
    return raw === '2' ? 2 : 1;
  } catch {
    return 1;
  }
}

export function readConfirmedConnectionClient(
  userId: number | null | undefined,
): ConfirmedConnectionClient | null {
  try {
    const raw = localStorage.getItem(getUserScopedKey(ULTIMA_CONNECTION_STATE_KEY, userId));
    if (!raw?.startsWith(CONFIRMED_IMPORT_PREFIX)) return null;
    const client = JSON.parse(raw.slice(CONFIRMED_IMPORT_PREFIX.length));
    return typeof client?.platform === 'string' && typeof client?.appKey === 'string'
      ? client
      : null;
  } catch {
    return null;
  }
}

export function writeUltimaConnectionStep(
  userId: number | null | undefined,
  step: 1 | 2 | 3,
  client?: ConfirmedConnectionClient | null,
): void {
  try {
    localStorage.setItem(
      getUserScopedKey(ULTIMA_CONNECTION_STATE_KEY, userId),
      step === 3 && client ? CONFIRMED_IMPORT_PREFIX + JSON.stringify(client) : String(step),
    );
  } catch {
    // ignore persistence errors
  }
}

export function readUltimaConnectionReminderHidden(userId: number | null | undefined): boolean {
  try {
    return (
      localStorage.getItem(getUserScopedKey(ULTIMA_CONNECTION_REMINDER_HIDDEN_KEY, userId)) === '1'
    );
  } catch {
    return false;
  }
}

export function writeUltimaConnectionReminderHidden(
  userId: number | null | undefined,
  hidden: boolean,
): void {
  try {
    const key = getUserScopedKey(ULTIMA_CONNECTION_REMINDER_HIDDEN_KEY, userId);
    if (hidden) {
      localStorage.setItem(key, '1');
      return;
    }
    localStorage.removeItem(key);
  } catch {
    // ignore persistence errors
  }
}

export function readUltimaConnectionCompleted(userId: number | null | undefined): boolean {
  try {
    return localStorage.getItem(getUserScopedKey(ULTIMA_CONNECTION_COMPLETED_KEY, userId)) === '1';
  } catch {
    return false;
  }
}

export function writeUltimaConnectionCompleted(
  userId: number | null | undefined,
  completed: boolean,
): void {
  try {
    const key = getUserScopedKey(ULTIMA_CONNECTION_COMPLETED_KEY, userId);
    if (completed) {
      localStorage.setItem(key, '1');
      return;
    }
    localStorage.removeItem(key);
  } catch {
    // ignore persistence errors
  }
}
