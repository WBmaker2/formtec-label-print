import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { AssetRecord, Project } from './types';

export interface BackupRecord {
  id: string;
  projectId: string;
  createdAt: string;
  reason: string;
  project: Project;
}

interface LabelPrintDB extends DBSchema {
  projects: {
    key: string;
    value: Project;
    indexes: { 'by-updated': string };
  };
  assets: {
    key: string;
    value: AssetRecord;
  };
  backups: {
    key: string;
    value: BackupRecord;
    indexes: { 'by-project': string };
  };
  kv: {
    key: string;
    value: { key: string; value: unknown };
  };
}

export const DB_NAME = 'formtec-labelprint';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<LabelPrintDB>> | null = null;

export function getDB(): Promise<IDBPDatabase<LabelPrintDB>> {
  if (!dbPromise) {
    dbPromise = openDB<LabelPrintDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        const projects = db.createObjectStore('projects', { keyPath: 'id' });
        projects.createIndex('by-updated', 'updatedAt');
        db.createObjectStore('assets', { keyPath: 'id' });
        const backups = db.createObjectStore('backups', { keyPath: 'id' });
        backups.createIndex('by-project', 'projectId');
        db.createObjectStore('kv', { keyPath: 'key' });
      },
    });
  }
  return dbPromise;
}

/** 테스트에서 DB 연결을 초기화할 때 사용 */
export async function closeDB(): Promise<void> {
  if (dbPromise) {
    const db = await dbPromise;
    db.close();
    dbPromise = null;
  }
}
