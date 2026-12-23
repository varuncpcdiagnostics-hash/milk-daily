import * as SQLite from 'expo-sqlite';

export interface OfflineDeliveryOperation {
  operationId: string;
  eventType: string;
  payloadJson: string;
  deviceAt: string;
  attempts: number;
  status: 'PENDING' | 'CONFLICT' | 'SYNCED';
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
          status TEXT NOT NULL DEFAULT 'PENDING'
        );
      `);
      return db;
    });
  }
  return dbPromise;
}

export async function enqueueOfflineOp(op: Omit<OfflineDeliveryOperation, 'attempts' | 'status'>) {
  const db = await getDb();
  await db.runAsync(
    `INSERT OR IGNORE INTO offline_ops (operation_id, event_type, payload_json, device_at, attempts, status)
     VALUES (?, ?, ?, ?, 0, 'PENDING')`,
    [op.operationId, op.eventType, op.payloadJson, op.deviceAt]
  );
}

export async function countPendingOfflineOps(): Promise<number> {
  const db = await getDb();
  const row = await db.getFirstAsync<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM offline_ops WHERE status = 'PENDING'`
  );
  return row?.cnt ?? 0;
}
