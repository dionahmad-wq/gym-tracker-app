import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Copy, Dumbbell, History, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Region, WorkoutSession } from '../../types';
import { useStore } from '../../store/useStore';
import { exerciseName, useData, useExerciseMap } from '../../store/selectors';
import { goBack, navigate } from '../../lib/router';
import { fmt } from '../../lib/format';
import { formatDateMedium, formatDateShort, relativeDayLabel, startOfWeek } from '../../lib/date';
import { EQUIPMENT_LABEL, MUSCLE_LABEL, MUSCLE_REGION, PATTERN_LABEL, REGIONS, REGION_LABEL } from '../../lib/muscles';
import { detectPR, e1rm, e1rmHistory, exerciseBests, isWorkingSet, sessionDurationMin, sessionSetCount, sessionVolume } from '../../lib/calc/strength';
import { uid } from '../../lib/id';
import { Badge, Button, Chip, ConfirmButton, Empty, IconButton, KeyValue, Metric, NumInput, PageHeader, Panel, SectionLabel, Tabs, TextInput, cx } from '../../components/ui';
import { ExerciseForm } from '../../components/ExerciseForm';
import { CHART, ChartTooltip, axisProps } from '../../components/chartTheme';
import { StartWorkoutPanel } from './StartWorkoutPanel';
import { AnalysisView } from './AnalysisView';

type Tab = 'verlauf' | 'uebungen' | 'analyse';

export function TrainingView({ path }: { path: string[] }) {
  const [sub, id] = path;
  if (sub === 'session' && id) return <SessionDetail id={id} />;
  if (sub === 'uebungen' && id) return <ExerciseDetail id={id} />;
  const tab: Tab = sub === 'uebungen' || sub === 'analyse' ? sub : 'verlauf';
  return (
    <div>
      <PageHeader title="Training" />
      <Tabs<Tab>
        value={tab}
        onChange={(t) => navigate(t === 'verlauf' ? 'training' : `training/${t}`)}
        items={[
          { value: 'verlauf', label: 'Verlauf' },
          { value: 'uebungen', label: 'Übungen' },
          { value: 'analyse', label: 'Stärken & Schwächen' },
        ]}
      />
      {tab === 'verlauf' && <HistoryTab />}
      {tab === 'uebungen' && <ExerciseList />}
      {tab === 'analyse' && <AnalysisView />}
    </div>
  );
}

// ---------------- Verlauf ----------------

function HistoryTab() {
  const sessions = useData((d) => d.sessions);
  const active = useData((d) => d.activeSession);
  const sorted = useMemo(() => [...sessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt)), [sessions]);
  const prCounts = useMemo(() => countPRs(sessions), [sessions]);
  const groups = useMemo(() => {
    const m = new Map<string, WorkoutSession[]>();
    for (const s of sorted) {
      const k = startOfWeek(s.date);
      m.set(k, [...(m.get(k) ?? []), s]);
    }
    return [...m.entries()];
  }, [sorted]);

  return (
    <div>
      {active ? (
        <Button variant="primary" block size="lg" onClick={() => navigate('workout')}>
          Laufendes Training fortsetzen
        </Button>
      ) : (
        <StartWorkoutPanel />
      )}

      <SectionLabel>Verlauf</SectionLabel>
      {sorted.length === 0 ? (
        <Empty icon={History} title="Noch keine Trainings" text="Abgeschlossene Einheiten erscheinen hier mit Volumen, Dauer und Bestleistungen." />
      ) : (
        <div className="space-y-4">
          {groups.map(([week, list]) => (
            <div key={week}>
              <div className="mb-1.5 flex justify-between text-xs text-muted">
                <span>Woche ab {formatDateShort(week)}</span>
                <span>
                  {list.length} Einheiten · {fmt(list.reduce((a, s) => a + sessionVolume(s), 0) / 1000, 1)} t
                </span>
              </div>
              <ul className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
                {list.map((s) => (
                  <li key={s.id}>
                    <a href={`#/training/session/${s.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2.5 hover:bg-elevated">
                      <div className="w-16 shrink-0 text-xs text-muted">{relativeDayLabel(s.date)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 text-sm">
                          <span className="truncate">{s.name}</span>
                          {prCounts[s.id] > 0 && <Badge tone="accent">{prCounts[s.id]} PR</Badge>}
                        </div>
                        <div className="text-xs text-muted">
                          {sessionDurationMin(s) ?? '–'} min · {sessionSetCount(s)} Sätze · {fmt(sessionVolume(s), 0)} kg
                        </div>
                      </div>
                      <ChevronRight size={16} className="text-faint" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** PRs je Session (gegen alle vorherigen Sessions). */
function countPRs(sessions: WorkoutSession[]): Record<string, number> {
  const sorted = [...sessions].sort((a, b) => a.startedAt.localeCompare(b.startedAt));
  const out: Record<string, number> = {};
  for (let i = 0; i < sorted.length; i++) {
    const s = sorted[i];
    const before = sorted.slice(0, i);
    let n = 0;
    for (const ex of s.exercises) {
      const best = exerciseBests(before, ex.exerciseId);
      const top = ex.sets.filter(isWorkingSet).reduce<{ v: number; set?: (typeof ex.sets)[number] }>((a, st) => {
        const v = e1rm(st.weightKg, st.reps, st.rir);
        return v > a.v ? { v, set: st } : a;
      }, { v: 0 });
      if (top.set && detectPR(top.set, best).length) n++;
    }
    out[s.id] = n;
  }
  return out;
}

// ---------------- Session-Detail ----------------

function SessionDetail({ id }: { id: string }) {
  const session = useData((d) => d.sessions.find((s) => s.id === id));
  const sessions = useData((d) => d.sessions);
  const active = useData((d) => d.activeSession);
  const exMap = useExerciseMap();
  const mutate = useStore((s) => s.mutate);
  const [editing, setEditing] = useState(false);

  if (!session) {
    return (
      <div>
        <PageHeader title="Training" back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => navigate('training')} />} />
        <Empty icon={History} title="Training nicht gefunden" text="Es wurde möglicherweise gelöscht." />
      </div>
    );
  }
  const before = sessions.filter((s) => s.startedAt < session.startedAt);
  const patch = (fn: (s: WorkoutSession) => void) =>
    mutate((d) => {
      const s = d.sessions.find((x) => x.id === id);
      if (s) fn(s);
    });

  const repeat = () => {
    if (active) return navigate('workout');
    mutate((d) => {
      d.activeSession = {
        id: uid('s_'),
        name: session.name,
        date: new Date().toISOString().slice(0, 10),
        startedAt: new Date().toISOString(),
        exercises: session.exercises.map((e) => ({
          id: uid('we_'),
          exerciseId: e.exerciseId,
          restSec: e.restSec,
          sets: e.sets.map((s) => ({ ...s, id: uid('set_'), done: false })),
        })),
      };
    });
    navigate('workout');
  };

  return (
    <div>
      <PageHeader
        title={session.name}
        subtitle={formatDateMedium(session.date)}
        back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => goBack('training')} />}
        actions={<IconButton icon={Pencil} label="Bearbeiten" active={editing} onClick={() => setEditing(!editing)} />}
      />
      <Panel>
        <div className="grid grid-cols-3 gap-4">
          <Metric label="Dauer" value={sessionDurationMin(session) ?? '–'} unit="min" />
          <Metric label="Sätze" value={sessionSetCount(session)} />
          <Metric label="Volumen" value={fmt(sessionVolume(session), 0)} unit="kg" />
        </div>
      </Panel>

      <div className="mt-4 space-y-3">
        {session.exercises.map((we, ei) => {
          const best = exerciseBests(before, we.exerciseId);
          return (
            <Panel key={we.id} title={exerciseName(exMap, we.exerciseId)} pad={false}>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-[11px] uppercase tracking-wide text-faint">
                    <th className="py-1.5 pl-4 text-left font-medium">Satz</th>
                    <th className="py-1.5 text-right font-medium">kg</th>
                    <th className="py-1.5 text-right font-medium">Wdh</th>
                    <th className="py-1.5 text-right font-medium">RIR</th>
                    <th className="py-1.5 pr-4 text-right font-medium">e1RM</th>
                  </tr>
                </thead>
                <tbody>
                  {we.sets.map((s, si) => {
                    const pr = detectPR(s, best);
                    return (
                      <tr key={s.id} className="border-t border-line/60">
                        <td className="py-2 pl-4 text-muted">
                          {s.warmup ? 'W' : si + 1}
                          {pr.length > 0 && <span className="ml-2"><Badge tone="accent">PR</Badge></span>}
                        </td>
                        <td className="py-1 text-right">
                          {editing ? (
                            <NumInput value={s.weightKg} min={0} max={1000} decimals={2} onChange={(v) => patch((x) => void (x.exercises[ei].sets[si].weightKg = v ?? 0))} inputClassName="ml-auto h-9 w-20 text-right" />
                          ) : (
                            fmt(s.weightKg, 2)
                          )}
                        </td>
                        <td className="py-1 text-right">
                          {editing ? (
                            <NumInput value={s.reps} min={1} max={100} decimals={0} onChange={(v) => patch((x) => void (x.exercises[ei].sets[si].reps = Math.round(v ?? 1)))} inputClassName="ml-auto h-9 w-14 text-right" />
                          ) : (
                            s.reps
                          )}
                        </td>
                        <td className="py-1 text-right text-muted">{s.rir ?? '–'}</td>
                        <td className="py-1 pr-4 text-right text-muted">{fmt(e1rm(s.weightKg, s.reps, s.rir), 1)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {we.note && <p className="border-t border-line px-4 py-2 text-xs text-muted">{we.note}</p>}
            </Panel>
          );
        })}
      </div>

      {session.note && <p className="mt-4 rounded-[10px] border border-line bg-surface p-4 text-sm text-muted">{session.note}</p>}

      <div className="mt-6 flex flex-wrap justify-between gap-2">
        <ConfirmButton
          icon={Trash2}
          confirmLabel="Training wirklich löschen?"
          onConfirm={() => {
            mutate((d) => void (d.sessions = d.sessions.filter((s) => s.id !== id)), 'Training gelöscht');
            navigate('training');
          }}
        >
          Löschen
        </ConfirmButton>
        <Button icon={Copy} onClick={repeat}>
          Erneut trainieren
        </Button>
      </div>
    </div>
  );
}

// ---------------- Übungsdatenbank ----------------

function ExerciseList() {
  const exercises = useData((d) => d.exercises);
  const sessions = useData((d) => d.sessions);
  const [q, setQ] = useState('');
  const [region, setRegion] = useState<Region | null>(null);
  const [creating, setCreating] = useState(false);

  const usage = useMemo(() => {
    const m: Record<string, number> = {};
    for (const s of sessions) for (const e of s.exercises) m[e.exerciseId] = (m[e.exerciseId] ?? 0) + 1;
    return m;
  }, [sessions]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return exercises
      .filter((e) => (!t || e.name.toLowerCase().includes(t)) && (!region || e.primary.some((m) => MUSCLE_REGION[m] === region)))
      .sort((a, b) => (usage[b.id] ?? 0) - (usage[a.id] ?? 0) || a.name.localeCompare(b.name, 'de'));
  }, [exercises, q, region, usage]);

  return (
    <div>
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder={`${exercises.length} Übungen durchsuchen`} className="pl-9" />
        </div>
        <Button icon={Plus} onClick={() => setCreating(true)}>Neu</Button>
      </div>
      <div className="my-3 flex flex-wrap gap-1.5">
        <Chip active={region === null} onClick={() => setRegion(null)}>Alle</Chip>
        {REGIONS.map((r) => (
          <Chip key={r} active={region === r} onClick={() => setRegion(region === r ? null : r)}>{REGION_LABEL[r]}</Chip>
        ))}
      </div>
      <ul className="divide-y divide-line overflow-hidden rounded-[10px] border border-line bg-surface">
        {list.map((e) => (
          <li key={e.id}>
            <a href={`#/training/uebungen/${e.id}`} className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-elevated">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 text-sm">
                  <span className="truncate">{e.name}</span>
                  {e.custom && <Badge>Eigene</Badge>}
                </div>
                <div className="truncate text-xs text-muted">
                  {e.primary.map((m) => MUSCLE_LABEL[m]).join(', ')} · {EQUIPMENT_LABEL[e.equipment]} · {e.mechanic === 'compound' ? 'Compound' : 'Isolation'}
                </div>
              </div>
              {usage[e.id] ? <span className="text-xs text-muted">{usage[e.id]}×</span> : null}
              <ChevronRight size={16} className="text-faint" />
            </a>
          </li>
        ))}
        {list.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">Keine Übung gefunden.</li>}
      </ul>
      <ExerciseForm open={creating} onClose={() => setCreating(false)} prefillName={q.trim()} />
    </div>
  );
}

function ExerciseDetail({ id }: { id: string }) {
  const ex = useData((d) => d.exercises.find((e) => e.id === id));
  const sessions = useData((d) => d.sessions);
  const mutate = useStore((s) => s.mutate);
  const [editing, setEditing] = useState(false);
  const history = useMemo(() => e1rmHistory(sessions, id), [sessions, id]);
  const best = useMemo(() => exerciseBests(sessions, id), [sessions, id]);
  const usedIn = sessions.filter((s) => s.exercises.some((e) => e.exerciseId === id)).length;

  if (!ex) {
    return (
      <div>
        <PageHeader title="Übung" back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => navigate('training/uebungen')} />} />
        <Empty icon={Dumbbell} title="Übung nicht gefunden" />
      </div>
    );
  }
  const first = history[0]?.e1rm ?? 0;
  const lastV = history.at(-1)?.e1rm ?? 0;

  return (
    <div>
      <PageHeader
        title={ex.name}
        subtitle={`${PATTERN_LABEL[ex.pattern]} · ${ex.mechanic === 'compound' ? 'Compound' : 'Isolation'} · ${EQUIPMENT_LABEL[ex.equipment]}`}
        back={<IconButton icon={ChevronLeft} label="Zurück" onClick={() => goBack('training/uebungen')} />}
        actions={<IconButton icon={Pencil} label="Bearbeiten" onClick={() => setEditing(true)} />}
      />

      <Panel>
        <div className="grid grid-cols-3 gap-4">
          <Metric label="Bestes e1RM" value={best.e1rm ? fmt(best.e1rm, 1) : '–'} unit="kg" accent={best.e1rm > 0} />
          <Metric label="Höchstes Gewicht" value={best.weightKg ? fmt(best.weightKg, 2) : '–'} unit="kg" />
          <Metric
            label="Entwicklung"
            value={history.length >= 2 ? `${lastV >= first ? '+' : ''}${fmt(((lastV - first) / first) * 100, 1)}` : '–'}
            unit={history.length >= 2 ? '%' : undefined}
            sub={history.length >= 2 ? `seit ${formatDateShort(history[0].date)}` : undefined}
          />
        </div>
      </Panel>

      <Panel title="e1RM-Verlauf" className="mt-4">
        {history.length < 2 ? (
          <p className="text-sm text-muted">Mindestens zwei Einheiten nötig, um einen Verlauf zu zeigen.</p>
        ) : (
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={history} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="date" tickFormatter={formatDateShort} {...axisProps} minTickGap={24} />
                <YAxis domain={['dataMin - 5', 'dataMax + 5']} {...axisProps} width={44} tickFormatter={(v) => fmt(v, 0)} />
                <Tooltip
                  cursor={{ stroke: CHART.axis }}
                  content={<ChartTooltip render={(p: { date: string; e1rm: number; topSet: string }) => (
                    <>
                      <div className="text-muted">{formatDateMedium(p.date)}</div>
                      <div>e1RM {fmt(p.e1rm, 1)} kg</div>
                      <div className="text-muted">Top-Satz {p.topSet}</div>
                    </>
                  )} />}
                />
                <Line type="monotone" dataKey="e1rm" stroke={CHART.accent} strokeWidth={2} dot={{ r: 3, fill: CHART.accent, stroke: CHART.surface, strokeWidth: 2 }} activeDot={{ r: 5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Panel>

      <Panel title="Details" className="mt-4">
        <KeyValue
          rows={[
            ['Primär', ex.primary.map((m) => MUSCLE_LABEL[m]).join(', ')],
            ['Sekundär', ex.secondary.length ? ex.secondary.map((m) => MUSCLE_LABEL[m]).join(', ') : '–'],
            ['Verwendet in', `${usedIn} Trainings`],
          ]}
        />
        {ex.cue && <p className="mt-3 text-sm text-muted">{ex.cue}</p>}
      </Panel>

      {history.length > 0 && (
        <Panel title="Letzte Einheiten" className="mt-4" pad={false}>
          <ul className="divide-y divide-line">
            {[...history].reverse().slice(0, 8).map((h, i) => (
              <li key={i} className="flex justify-between px-4 py-2.5 text-sm">
                <span className="text-muted">{formatDateMedium(h.date)}</span>
                <span>
                  {h.topSet} kg <span className={cx('ml-2 text-muted')}>e1RM {fmt(h.e1rm, 1)}</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="mt-6">
        <ConfirmButton
          icon={Trash2}
          confirmLabel={usedIn ? `In ${usedIn} Trainings verwendet – trotzdem löschen?` : 'Wirklich löschen?'}
          onConfirm={() => {
            mutate((d) => {
              d.exercises = d.exercises.filter((e) => e.id !== id);
              for (const p of d.plans) for (const day of p.days) day.exercises = day.exercises.filter((e) => e.exerciseId !== id);
            }, 'Übung gelöscht');
            navigate('training/uebungen');
          }}
        >
          Übung löschen
        </ConfirmButton>
      </div>
      <ExerciseForm open={editing} onClose={() => setEditing(false)} initial={ex} />
    </div>
  );
}
