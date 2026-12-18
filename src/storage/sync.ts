import type { AppData, SyncSettings } from '../types';

/**
 * Cloud-Sync-Schnittstelle. Die App bleibt lokal-first; Sync ist ein manueller
 * Push/Pull des gesamten Dokuments (Last-Write-Wins).
 */
export interface SyncProvider {
  push(data: AppData): Promise<void>;
  pull(): Promise<AppData | null>;
}

/** Generischer REST-Endpunkt: GET liefert AppData, PUT speichert AppData. */
export class RestSyncProvider implements SyncProvider {
  private url: string;
  private apiKey?: string;
  constructor(url: string, apiKey?: string) {
    this.url = url;
    this.apiKey = apiKey;
  }
  private headers(): HeadersInit {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (this.apiKey) h.Authorization = `Bearer ${this.apiKey}`;
    return h;
  }
  async push(data: AppData) {
    const res = await fetch(this.url, { method: 'PUT', headers: this.headers(), body: JSON.stringify(data) });
    if (!res.ok) throw new Error(`Upload fehlgeschlagen (${res.status}).`);
  }
  async pull() {
    const res = await fetch(this.url, { headers: this.headers() });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Download fehlgeschlagen (${res.status}).`);
    return (await res.json()) as AppData;
  }
}

/**
 * Supabase über PostgREST (ohne SDK). Erwartete Tabelle:
 *   create table app_state (id text primary key, data jsonb not null, updated_at timestamptz default now());
 */
export class SupabaseSyncProvider implements SyncProvider {
  private baseUrl: string;
  private anonKey: string;
  private table: string;
  private rowId: string;
  constructor(baseUrl: string, anonKey: string, table = 'app_state', rowId = 'default') {
    this.baseUrl = baseUrl;
    this.anonKey = anonKey;
    this.table = table;
    this.rowId = rowId;
  }
  private headers(): HeadersInit {
    return { apikey: this.anonKey, Authorization: `Bearer ${this.anonKey}`, 'Content-Type': 'application/json' };
  }
  private endpoint() {
    return `${this.baseUrl.replace(/\/$/, '')}/rest/v1/${this.table}`;
  }
  async push(data: AppData) {
    const res = await fetch(this.endpoint(), {
      method: 'POST',
      headers: { ...this.headers(), Prefer: 'resolution=merge-duplicates' },
      body: JSON.stringify({ id: this.rowId, data, updated_at: new Date().toISOString() }),
    });
    if (!res.ok) throw new Error(`Supabase-Upload fehlgeschlagen (${res.status}).`);
  }
  async pull() {
    const res = await fetch(`${this.endpoint()}?id=eq.${encodeURIComponent(this.rowId)}&select=data`, { headers: this.headers() });
    if (!res.ok) throw new Error(`Supabase-Download fehlgeschlagen (${res.status}).`);
    const rows = (await res.json()) as { data: AppData }[];
    return rows[0]?.data ?? null;
  }
}

export function createSyncProvider(s: SyncSettings): SyncProvider | null {
  if (s.provider === 'none' || !s.url) return null;
  if (s.provider === 'rest') return new RestSyncProvider(s.url, s.apiKey || undefined);
  if (s.provider === 'supabase') {
    if (!s.apiKey) return null;
    return new SupabaseSyncProvider(s.url, s.apiKey, s.table || 'app_state');
  }
  return null;
}
