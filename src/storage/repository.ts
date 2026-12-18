import type { AppData } from '../types';
import { SCHEMA_VERSION, createEmptyData } from '../data/demo';
import type { StorageAdapter } from './adapters';

const KEY = 'appdata';

export interface ExportFile {
  app: 'gym-tracker';
  exportedAt: string;
  data: AppData;
}

/** Migrationen zwischen Schema-Versionen. */
export function migrate(raw: unknown): AppData {
  if (!raw || typeof raw !== 'object') throw new Error('Ungültige Daten.');
  const d = raw as Partial<AppData>;
  const base = createEmptyData();
  // fehlende Felder mit Defaults auffüllen (vorwärtskompatibel)
  const merged: AppData = {
    ...base,
    ...d,
    settings: { ...base.settings, ...(d.settings ?? {}), sync: { ...base.settings.sync, ...(d.settings?.sync ?? {}) } },
    schemaVersion: SCHEMA_VERSION,
  };
  if (merged.profile && typeof merged.profile.calorieAdjustmentKcal !== 'number') merged.profile.calorieAdjustmentKcal = 0;
  return merged;
}

export function validateAppData(raw: unknown): string[] {
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') return ['Datei enthält kein Objekt.'];
  const d = raw as Record<string, unknown>;
  const arrays = ['exercises', 'sessions', 'plans', 'foods', 'foodLog', 'checkIns'];
  for (const k of arrays) if (k in d && !Array.isArray(d[k])) errors.push(`Feld „${k}“ muss eine Liste sein.`);
  if (!Array.isArray(d.exercises)) errors.push('Übungsliste fehlt.');
  if (Array.isArray(d.sessions)) {
    for (const s of d.sessions as Record<string, unknown>[]) {
      if (typeof s?.id !== 'string' || typeof s?.date !== 'string' || !Array.isArray(s?.exercises)) {
        errors.push('Mindestens ein Training ist unvollständig.');
        break;
      }
    }
  }
  return errors;
}

export class AppRepository {
  private adapter: StorageAdapter;
  constructor(adapter: StorageAdapter) {
    this.adapter = adapter;
  }

  get adapterName() {
    return this.adapter.name;
  }

  async load(): Promise<AppData | null> {
    const raw = await this.adapter.get<AppData>(KEY);
    if (!raw) return null;
    return migrate(raw);
  }

  async save(data: AppData): Promise<void> {
    await this.adapter.set(KEY, data);
  }

  async clear(): Promise<void> {
    await this.adapter.remove(KEY);
  }

  static toExport(data: AppData): ExportFile {
    // Zugangsdaten nie in Backups schreiben
    const clean: AppData = { ...data, settings: { ...data.settings, sync: { ...data.settings.sync, apiKey: '' } } };
    return { app: 'gym-tracker', exportedAt: new Date().toISOString(), data: clean };
  }

  /** Parst eine Backup-Datei; akzeptiert sowohl ExportFile als auch rohe AppData. */
  static parseImport(text: string): AppData {
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('Datei ist kein gültiges JSON.');
    }
    const candidate = (json as ExportFile)?.app === 'gym-tracker' ? (json as ExportFile).data : json;
    const errors = validateAppData(candidate);
    if (errors.length) throw new Error(errors.join(' '));
    return migrate(candidate);
  }
}
