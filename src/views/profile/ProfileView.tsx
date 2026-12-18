import { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, CloudDownload, CloudUpload, Database, Download, RotateCcw, Trash2, Upload } from 'lucide-react';
import type { ActivityLevel, Experience, Goal, SyncSettings, UserProfile, Weekday } from '../../types';
import { useStore, flushSave } from '../../store/useStore';
import { useData, useTargets } from '../../store/selectors';
import { goBack, navigate } from '../../lib/router';
import { fmt, fmtSigned } from '../../lib/format';
import { formatDateMedium, today } from '../../lib/date';
import { ACTIVITY_LABEL, GOAL_LABEL, buildRoadmap, validateProfile } from '../../lib/calc/nutrition';
import { AppRepository } from '../../storage/repository';
import { createSyncProvider } from '../../storage/sync';
import { Button, ConfirmButton, Field, IconButton, KeyValue, Metric, NumInput, PageHeader, Panel, SectionLabel, Segmented, Select, TextInput } from '../../components/ui';
import { WeekdayPicker } from '../../components/WeekdayPicker';

export function ProfileView({ path }: { path: string[] }) {
  if (path[0] === 'daten') return <DataView />;
  return <ProfileMain />;
}

const DEFAULT_PROFILE: UserProfile = {
  age: 30,
  sex: 'm',
  heightCm: 178,
  weightKg: 78,
  activity: 'leicht',
  goal: 'muskelaufbau',
  experience: 'anfaenger',
  availableDays: [0, 2, 4],
  sessionMinutes: 60,
  waterTargetMl: 2500,
  calorieAdjustmentKcal: 0,
  updatedAt: '',
};

function ProfileMain() {
  const profile = useData((d) => d.profile);
  const mutate = useStore((s) => s.mutate);
  const targets = useTargets();
  const p = profile ?? DEFAULT_PROFILE;
  const errors = validateProfile(p);

  const set = <K extends keyof UserProfile>(k: K, v: UserProfile[K]) =>
    mutate((d) => {
      d.profile = { ...(d.profile ?? DEFAULT_PROFILE), [k]: v, updatedAt: new Date().toISOString() };
    });

  const roadmap = useMemo(() => (profile && targets ? buildRoadmap(profile, targets, today()) : null), [profile, targets]);

  return (
    <div>
      <PageHeader
        title="Profil"
        actions={
          <a href="#/profil/daten" className="flex items-center gap-1 text-sm text-muted hover:text-fg">
            <Database size={15} /> Daten & Sync
          </a>
        }
      />

      {!profile && (
        <div className="mb-4 rounded-[10px] border border-accent/40 bg-accent-soft p-3 text-sm">
          Noch kein Profil gespeichert. Werte anpassen – jede Änderung wird sofort gespeichert.
        </div>
      )}

      <Panel title="Körperdaten">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <Field label="Geschlecht">
            <Segmented value={p.sex} onChange={(v) => set('sex', v)} items={[{ value: 'm', label: 'Männlich' }, { value: 'w', label: 'Weiblich' }]} />
          </Field>
          <Field label="Alter">
            <NumInput value={p.age} onChange={(v) => v !== undefined && set('age', Math.round(v))} min={14} max={100} decimals={0} suffix="J." />
          </Field>
          <Field label="Größe">
            <NumInput value={p.heightCm} onChange={(v) => v !== undefined && set('heightCm', v)} min={120} max={230} decimals={0} suffix="cm" />
          </Field>
          <Field label="Gewicht">
            <NumInput value={p.weightKg} onChange={(v) => v !== undefined && set('weightKg', v)} min={35} max={300} suffix="kg" />
          </Field>
          <Field label="Körperfett (optional)">
            <NumInput value={p.bodyFatPct} onChange={(v) => set('bodyFatPct', v)} min={3} max={60} allowEmpty placeholder="–" suffix="%" />
          </Field>
          <Field label="Zielgewicht (optional)">
            <NumInput value={p.targetWeightKg} onChange={(v) => set('targetWeightKg', v)} min={35} max={300} allowEmpty placeholder="–" suffix="kg" />
          </Field>
        </div>
        {errors.length > 0 && <p className="mt-3 text-xs text-danger">{errors.join(' ')}</p>}
      </Panel>

      <Panel title="Alltag & Training" className="mt-4">
        <div className="space-y-4">
          <Field label="Aktivitätslevel im Alltag (ohne Training)">
            <Select value={p.activity} onChange={(v) => set('activity', v)} options={(Object.keys(ACTIVITY_LABEL) as ActivityLevel[]).map((k) => ({ value: k, label: ACTIVITY_LABEL[k] }))} />
          </Field>
          <Field label="Verfügbare Trainingstage" hint={`${p.availableDays.length} Tage pro Woche`}>
            <WeekdayPicker value={p.availableDays} onChange={(v: Weekday[]) => set('availableDays', v)} />
          </Field>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
            <Field label="Dauer pro Einheit">
              <NumInput value={p.sessionMinutes} onChange={(v) => v !== undefined && set('sessionMinutes', Math.round(v))} min={15} max={240} decimals={0} suffix="min" />
            </Field>
            <Field label="Erfahrung">
              <Select<Experience>
                value={p.experience}
                onChange={(v) => set('experience', v)}
                options={[
                  { value: 'anfaenger', label: 'Anfänger' },
                  { value: 'wiedereinsteiger', label: 'Wiedereinsteiger' },
                  { value: 'fortgeschritten', label: 'Fortgeschritten' },
                ]}
              />
            </Field>
            <Field label="Wasserziel">
              <NumInput value={p.waterTargetMl / 1000} onChange={(v) => v !== undefined && set('waterTargetMl', Math.round(v * 1000))} min={0.5} max={8} suffix="l" />
            </Field>
          </div>
          <Field label="Ziel">
            <Select<Goal> value={p.goal} onChange={(v) => set('goal', v)} options={(Object.keys(GOAL_LABEL) as Goal[]).map((g) => ({ value: g, label: GOAL_LABEL[g] }))} />
          </Field>
        </div>
      </Panel>

      {targets ? (
        <>
          <SectionLabel>Kalorien & Makros</SectionLabel>
          <Panel>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Metric label="Grundumsatz" value={fmt(targets.bmr, 0)} unit="kcal" sub={targets.bmrMethod === 'katch' ? 'Katch-McArdle' : 'Mifflin-St Jeor'} />
              <Metric label="Gesamtumsatz" value={fmt(targets.tdee, 0)} unit="kcal" />
              <Metric label="Ziel" value={fmt(targets.targetKcal, 0)} unit="kcal" accent />
              <Metric label="Prognose" value={fmtSigned(targets.weeklyChangeKg, 2)} unit="kg/Woche" />
            </div>
            <div className="mt-4 grid grid-cols-3 gap-4 border-t border-line pt-4">
              <Metric label="Protein" value={targets.macros.protein} unit="g" sub={`${fmt(targets.macros.protein / p.weightKg, 1)} g/kg`} />
              <Metric label="Kohlenhydrate" value={targets.macros.carbs} unit="g" />
              <Metric label="Fett" value={targets.macros.fat} unit="g" />
            </div>
            {p.calorieAdjustmentKcal !== 0 && (
              <div className="mt-4 flex items-center justify-between rounded-[6px] bg-elevated px-3 py-2 text-sm">
                <span>
                  Check-in-Korrektur: <span className="font-medium">{fmtSigned(p.calorieAdjustmentKcal, 0)} kcal</span>
                </span>
                <Button size="sm" variant="ghost" onClick={() => set('calorieAdjustmentKcal', 0)}>
                  Zurücksetzen
                </Button>
              </div>
            )}
          </Panel>
          <Panel title="Rechenweg" className="mt-4" pad={false}>
            <ol className="divide-y divide-line">
              {targets.steps.map((s, i) => (
                <li key={i} className="grid grid-cols-[1fr_auto] gap-x-4 px-4 py-2.5">
                  <span className="text-sm">{s.label}</span>
                  <span className="row-span-2 self-center text-right text-sm font-medium">{s.value}</span>
                  <span className="text-xs text-muted">{s.formula}</span>
                </li>
              ))}
            </ol>
            {targets.warnings.length > 0 && <p className="border-t border-line px-4 py-2 text-xs text-accent">{targets.warnings.join(' ')}</p>}
          </Panel>
        </>
      ) : (
        <p className="mt-4 text-sm text-muted">Mit gültigen Körperdaten werden Grundumsatz, Gesamtumsatz und Makros berechnet.</p>
      )}

      {roadmap && (
        <>
          <SectionLabel>Ziel-Roadmap</SectionLabel>
          <Panel pad={false}>
            <div className="grid grid-cols-3 gap-4 border-b border-line p-4">
              <Metric label="Pro Woche" value={fmtSigned(roadmap.weeklyChangeKg, 2)} unit="kg" sub={`${fmtSigned(roadmap.weeklyChangePct, 2)} % KG`} />
              <Metric label="Bis Zielgewicht" value={roadmap.weeksToTarget ?? '–'} unit={roadmap.weeksToTarget ? 'Wochen' : undefined} />
              <Metric label="Voraussichtlich" value={roadmap.targetDate ? formatDateMedium(roadmap.targetDate) : '–'} />
            </div>
            <ul className="divide-y divide-line">
              {roadmap.milestones.map((m) => (
                <li key={m.week} className="flex items-center justify-between px-4 py-2.5 text-sm">
                  <span>
                    <span className="text-muted">Woche {m.week} · {formatDateMedium(m.date)}</span>
                    <span className="ml-2">{m.label}</span>
                  </span>
                  <span className="font-medium">{fmt(m.weightKg, 1)} kg</span>
                </li>
              ))}
            </ul>
            <ul className="list-disc space-y-1 border-t border-line px-8 py-3 text-xs text-muted">
              {roadmap.notes.map((n, i) => (
                <li key={i}>{n}</li>
              ))}
            </ul>
          </Panel>
        </>
      )}

      <div className="mt-6">
        <Button block icon={Database} onClick={() => navigate('profil/daten')}>
          Daten, Backup & Sync <ChevronRight size={16} />
        </Button>
      </div>
    </div>
  );
}

// ---------------- Daten & Sync ----------------

function DataView() {
  const data = useStore((s) => s.data);
  const storageName = useStore((s) => s.storageName);
  const replace = useStore((s) => s.replaceData);
  const resetDemo = useStore((s) => s.resetDemo);
  const clearAll = useStore((s) => s.clearAll);
  const mutate = useStore((s) => s.mutate);
  const notify = useStore((s) => s.notify);
  const fileRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const sync = data.settings.sync;

  const exportJson = async () => {
    await flushSave();
    const blob = new Blob([JSON.stringify(AppRepository.toExport(data), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `trainingslog-backup-${today()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const onImport = async (file: File) => {
    setImportError(null);
    try {
      const imported = AppRepository.parseImport(await file.text());
      replace(imported, 'Backup importiert');
    } catch (e) {
      setImportError(e instanceof Error ? e.message : 'Import fehlgeschlagen.');
    }
  };

  const setSync = <K extends keyof SyncSettings>(k: K, v: SyncSettings[K]) => mutate((d) => void (d.settings.sync = { ...d.settings.sync, [k]: v }));

  const runSync = async (dir: 'push' | 'pull') => {
    const provider = createSyncProvider(sync);
    if (!provider) return setSyncMsg('Sync ist nicht vollständig konfiguriert.');
    setSyncBusy(true);
    setSyncMsg(null);
    try {
      if (dir === 'push') {
        await provider.push(data);
        setSync('lastSyncAt', new Date().toISOString());
        setSyncMsg('Hochgeladen.');
      } else {
        const remote = await provider.pull();
        if (!remote) setSyncMsg('Keine Daten im Cloud-Speicher.');
        else {
          const migrated = AppRepository.parseImport(JSON.stringify(remote));
          migrated.settings.sync = { ...sync, lastSyncAt: new Date().toISOString() };
          replace(migrated, 'Daten aus der Cloud geladen');
          setSyncMsg('Heruntergeladen.');
        }
      }
    } catch (e) {
      setSyncMsg(e instanceof Error ? e.message : 'Sync fehlgeschlagen.');
    } finally {
      setSyncBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Daten & Sync" back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => goBack('profil')} />} />

      <Panel title="Lokaler Speicher">
        <KeyValue
          rows={[
            ['Speicherort', storageName],
            ['Trainings', data.sessions.length],
            ['Ernährungseinträge', data.foodLog.length],
            ['Gewichtseinträge', data.checkIns.length],
            ['Pläne', data.plans.length],
          ]}
        />
      </Panel>

      <Panel title="Backup" className="mt-4">
        <p className="mb-3 text-sm text-muted">Exportiert alle Daten als JSON-Datei. Ein Import ersetzt den aktuellen Stand (rückgängig machbar).</p>
        <div className="grid grid-cols-2 gap-2">
          <Button icon={Download} onClick={exportJson}>Exportieren</Button>
          <Button icon={Upload} onClick={() => fileRef.current?.click()}>Importieren</Button>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void onImport(f);
            e.target.value = '';
          }}
        />
        {importError && <p className="mt-2 text-xs text-danger">{importError}</p>}
      </Panel>

      <Panel title="Cloud-Sync (optional)" className="mt-4">
        <p className="mb-3 text-sm text-muted">Manueller Abgleich des gesamten Datenstands. Die App funktioniert vollständig ohne Sync.</p>
        <div className="space-y-3">
          <Field label="Anbieter">
            <Segmented
              value={sync.provider}
              onChange={(v) => setSync('provider', v)}
              items={[
                { value: 'none', label: 'Aus' },
                { value: 'rest', label: 'REST-API' },
                { value: 'supabase', label: 'Supabase' },
              ]}
            />
          </Field>
          {sync.provider !== 'none' && (
            <>
              <Field label={sync.provider === 'supabase' ? 'Projekt-URL' : 'Endpunkt (GET/PUT)'}>
                <TextInput value={sync.url} onChange={(e) => setSync('url', e.target.value.trim())} placeholder={sync.provider === 'supabase' ? 'https://xyz.supabase.co' : 'https://example.com/api/gym-state'} />
              </Field>
              <Field label={sync.provider === 'supabase' ? 'Anon-Key' : 'Bearer-Token (optional)'} hint="Wird nur lokal auf diesem Gerät gespeichert und nicht exportiert.">
                <TextInput type="password" value={sync.apiKey} onChange={(e) => setSync('apiKey', e.target.value.trim())} autoComplete="off" />
              </Field>
              {sync.provider === 'supabase' && (
                <Field label="Tabelle" hint="create table app_state (id text primary key, data jsonb not null, updated_at timestamptz);">
                  <TextInput value={sync.table} onChange={(e) => setSync('table', e.target.value.trim())} />
                </Field>
              )}
              <div className="grid grid-cols-2 gap-2">
                <Button icon={CloudUpload} disabled={syncBusy} onClick={() => void runSync('push')}>Hochladen</Button>
                <Button icon={CloudDownload} disabled={syncBusy} onClick={() => void runSync('pull')}>Herunterladen</Button>
              </div>
              <p className="text-xs text-muted">
                {syncMsg ?? (sync.lastSyncAt ? `Zuletzt synchronisiert: ${new Date(sync.lastSyncAt).toLocaleString('de-DE')}` : 'Noch nicht synchronisiert.')}
              </p>
            </>
          )}
        </div>
      </Panel>

      <Panel title="Zurücksetzen" className="mt-4">
        <div className="space-y-2">
          <ConfirmButton
            block
            variant="secondary"
            icon={RotateCcw}
            confirmLabel="Demo-Daten wirklich laden?"
            onConfirm={() => {
              resetDemo();
              notify('Demo-Daten geladen');
              navigate('heute');
            }}
          >
            Demo-Daten zurücksetzen
          </ConfirmButton>
          <ConfirmButton
            block
            variant="secondary"
            icon={Trash2}
            confirmLabel="Alle Daten wirklich löschen?"
            onConfirm={() => {
              clearAll();
              navigate('profil');
            }}
          >
            Alle Daten löschen (leer starten)
          </ConfirmButton>
          {data.settings.isDemo && (
            <Button block variant="ghost" onClick={() => mutate((d) => void (d.settings.isDemo = false))}>
              Demo-Hinweis ausblenden und Daten behalten
            </Button>
          )}
        </div>
      </Panel>
    </div>
  );
}
