import * as SQLite from 'expo-sqlite';

export type OfflineOpEventType = 'CONFIRM_DELIVERY' | 'BOTTLE_RETURN' | 'CASH_COLLECTION';

export interface OfflineDeliveryOperation {
  operationId: string;
  eventType: OfflineOpEventType;
  payloadJson: string;
  deviceAt: string;
  attempts: number;
  status: 'PENDING' | 'CONFLICT' | 'SYNCED';
  lastError?: string | null;
}

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

async function getDb() {
  if (!dbPromise) {
    dbPromise = SQLite.openDatabaseAsync('nila_rider_offline.db').then(async (db) => {
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS offline_ops (
          operation_id TEXT PRIMARY KEY NOT NULL,
          event_type TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          device_at TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'PENDING',
          last_error TEXT
        );
      `);
      return db;
    });
  }
  return dbPromise;
}

export async function enqueueOfflineOp(
  op: Omit<OfflineDeliveryOperation, 'attempts' | 'status' | 'lastError'>
) {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR IGNORE INTO offline_ops (operation_id, event_type, payload_json, device_at, attempts, status, last_error)
     VALUES (?, ?, ?, ?, 0, 'PENDING', NULL)`,
    [op.operationId, op.eventType, op.payloadJson, op.deviceAt]
  );
}

export async function countPendingOfflineOps(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM offline_ops WHERE status IN ('PENDING', 'CONFLICT')`
  );
  return row?.cnt ?? 0;
}

export async function listOfflineOps(limit = 50): Promise<OfflineDeliveryOperation[]> {
  const db = await getDb();
  const rows = await db.getAllAsync<{
    operation_id: string;
    event_type: OfflineOpEventType;
    payload_json: string;
    device_at: string;
    attempts: number;
    status: 'PENDING' | 'CONFLICT' | 'SYNCED';
    last_error: string | null;
  }>(
    `SELECT operation_id, event_type, payload_json, device_at, attempts, status, last_error
     FROM offline_ops
     ORDER BY device_at DESC
     LIMIT ?`,
    [limit]
  );
  return rows.map((r) => ({
    operationId: r.operation_id,
    eventType: r.event_type,
    payloadJson: r.payload_json,
    deviceAt: r.device_at,
    attempts: r.attempts,
    status: r.status,
    lastError: r.last_error,
  }));
}

export async function listPendingOfflineOps(): Promise<OfflineDeliveryOperation[]> {
  const all = await listOfflineOps(100);
  return all.filter((op) => op.status === 'PENDING');
}

export async function markOfflineOpStatus(
  operationId: string,
  status: 'PENDING' | 'CONFLICT' | 'SYNCED',
  lastError?: string | null
) {
  const db = await getDb();
  await db.runAsync(
    `UPDATE offline_ops
     SET status = ?, attempts = attempts + 1, last_error = ?
     WHERE operation_id = ?`,
    [status, lastError ?? null, operationId]
  );
}
