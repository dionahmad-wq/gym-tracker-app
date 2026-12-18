import { useMemo, useState } from 'react';
import { Check, ChevronRight, Droplet, Play, Scale } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, ComposedChart, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useStore } from '../../store/useStore';
import { dayTotals, useData, useExerciseMap, useTargets } from '../../store/selectors';
import { navigate } from '../../lib/router';
import { addDays, diffDays, formatDateLong, formatDateMedium, formatDateShort, startOfWeek, today } from '../../lib/date';
import { fmt, fmtFixed, fmtInt, fmtSigned } from '../../lib/format';
import { checkInAdvice, movingAverage, weightTrendPerWeek, type CheckInAdvice } from '../../lib/calc/nutrition';
import { e1rmHistory, sessionSetCount, sessionVolume } from '../../lib/calc/strength';
import { Badge, Button, Field, Metric, NumInput, PageHeader, Panel, ProgressBar, SectionLabel, Segmented, Select, TextInput } from '../../components/ui';
import { CHART, ChartTooltip, Legend, axisProps } from '../../components/chartTheme';
import { nextPlanDay } from '../training/StartWorkoutPanel';

export function TodayView() {
  const t = today();
  return (
    <div>
      <PageHeader title="Heute" subtitle={formatDateLong(t)} />
      <div className="grid gap-4 md:grid-cols-2">
        <TrainingCard />
        <NutritionCard />
      </div>
      <WeightCard />
      <SectionLabel>Fortschritt</SectionLabel>
      <ProgressDashboard />
      <SectionLabel>Wochen-Check-in</SectionLabel>
      <WeeklyCheckIn />
    </div>
  );
}

function TrainingCard() {
  const plan = useData((d) => d.plans.find((p) => p.id === d.activePlanId));
  const active = useData((d) => d.activeSession);
  const sessions = useData((d) => d.sessions);
  const start = useStore((s) => s.startWorkout);
  const exMap = useExerciseMap();
  const t = today();
  const doneToday = sessions.filter((s) => s.date === t);
  const next = nextPlanDay(plan, t);

  return (
    <Panel title="Training" action={<a href="#/training" className="text-xs text-muted hover:text-fg">Verlauf</a>}>
      {active ? (
        <>
          <div className="text-sm">{active.name} läuft.</div>
          <Button className="mt-3" variant="primary" block icon={Play} onClick={() => navigate('workout')}>
            Fortsetzen
          </Button>
        </>
      ) : doneToday.length > 0 ? (
        <div className="space-y-2">
          {doneToday.map((s) => (
            <a key={s.id} href={`#/training/session/${s.id}`} className="flex items-center gap-2 text-sm">
              <Check size={16} className="text-accent" />
              <span className="flex-1">{s.name}</span>
              <span className="text-xs text-muted">
                {sessionSetCount(s)} Sätze · {fmt(sessionVolume(s), 0)} kg
              </span>
            </a>
          ))}
          {next && next.inDays > 0 && <p className="pt-1 text-xs text-muted">Nächstes: {next.day.name}</p>}
        </div>
      ) : next ? (
        <>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{next.day.name}</span>
            <Badge tone={next.inDays === 0 ? 'accent' : 'neutral'}>
              {next.inDays === 0 ? 'Heute geplant' : next.inDays === 1 ? 'Morgen' : `in ${next.inDays} Tagen`}
            </Badge>
          </div>
          <p className="mt-1 line-clamp-2 text-xs text-muted">{next.day.exercises.map((e) => exMap.get(e.exerciseId)?.name).filter(Boolean).join(' · ')}</p>
          <Button
            className="mt-3"
            variant={next.inDays === 0 ? 'primary' : 'secondary'}
            block
            icon={Play}
            onClick={() => {
              start({ planId: plan!.id, dayId: next.day.id });
              navigate('workout');
            }}
          >
            {next.inDays === 0 ? 'Starten' : 'Trotzdem heute starten'}
          </Button>
        </>
      ) : (
        <>
          <p className="text-sm text-muted">Kein aktiver Plan.</p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <Button onClick={() => navigate('plaene')}>Plan erstellen</Button>
            <Button
              onClick={() => {
                start();
                navigate('workout');
              }}
            >
              Frei trainieren
            </Button>
          </div>
        </>
      )}
    </Panel>
  );
}

function NutritionCard() {
  const log = useData((d) => d.foodLog);
  const water = useData((d) => d.dayLogs[today()]?.waterMl ?? 0);
  const waterTarget = useData((d) => d.profile?.waterTargetMl ?? 2500);
  const mutate = useStore((s) => s.mutate);
  const targets = useTargets();
  const totals = useMemo(() => dayTotals(log, today()), [log]);
  const t = today();
  return (
    <Panel title="Ernährung" action={<a href="#/ernaehrung" className="text-xs text-muted hover:text-fg">Tagebuch</a>}>
      <div className="flex items-baseline justify-between">
        <span className="text-xl font-semibold">
          {fmtInt(totals.kcal)}
          <span className="ml-1 text-xs font-normal text-muted">/ {targets ? fmtInt(targets.targetKcal) : '–'} kcal</span>
        </span>
        {targets && <span className="text-xs text-muted">{fmtInt(Math.max(0, targets.targetKcal - totals.kcal))} übrig</span>}
      </div>
      <ProgressBar className="mt-2" value={totals.kcal} max={targets?.targetKcal ?? 0} />
      <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
        {(
          [
            ['Protein', totals.protein, targets?.macros.protein],
            ['KH', totals.carbs, targets?.macros.carbs],
            ['Fett', totals.fat, targets?.macros.fat],
          ] as const
        ).map(([l, v, g]) => (
          <div key={l}>
            <span className="text-muted">{l} </span>
            <span>
              {fmt(v, 0)}/{g ?? '–'} g
            </span>
          </div>
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 border-t border-line pt-3 text-sm">
        <Droplet size={16} className="text-muted" />
        <span className="flex-1">
          {fmt(water / 1000, 2)} <span className="text-muted">/ {fmt(waterTarget / 1000, 1)} l</span>
        </span>
        <Button
          size="sm"
          onClick={() =>
            mutate((d) => {
              const cur = d.dayLogs[t] ?? { date: t, waterMl: 0, note: '' };
              d.dayLogs[t] = { ...cur, waterMl: cur.waterMl + 250 };
            })
          }
        >
          +250 ml
        </Button>
      </div>
    </Panel>
  );
}

function WeightCard() {
  const checkIns = useData((d) => d.checkIns);
  const save = useStore((s) => s.saveCheckIn);
  const notify = useStore((s) => s.notify);
  const t = today();
  const todays = checkIns.find((c) => c.date === t);
  const last = checkIns.at(-1);
  const [w, setW] = useState<number | undefined>(todays?.weightKg ?? last?.weightKg);
  const avg7 = useMemo(() => {
    const recent = checkIns.filter((c) => diffDays(t, c.date) < 7 && diffDays(t, c.date) >= 0);
    return recent.length ? recent.reduce((a, c) => a + c.weightKg, 0) / recent.length : null;
  }, [checkIns, t]);
  const trend = useMemo(() => weightTrendPerWeek(checkIns, t), [checkIns, t]);

  return (
    <Panel className="mt-4">
      <div className="flex flex-wrap items-end gap-4">
        <div className="flex items-end gap-2">
          <Field label="Gewicht heute">
            <NumInput value={w} onChange={setW} min={35} max={300} suffix="kg" className="w-32" />
          </Field>
          <Button
            icon={Scale}
            disabled={!w}
            onClick={() => {
              if (!w) return;
              save({ date: t, weightKg: w, weekly: false });
              notify('Gewicht gespeichert');
            }}
          >
            {todays ? 'Aktualisieren' : 'Speichern'}
          </Button>
        </div>
        <div className="ml-auto flex gap-6">
          <Metric label="Ø 7 Tage" value={avg7 ? fmtFixed(avg7, 1) : '–'} unit="kg" />
          <Metric label="Trend" value={trend !== null ? fmtSigned(trend, 2) : '–'} unit="kg/Wo." />
        </div>
      </div>
    </Panel>
  );
}

// ---------------- Fortschritts-Dashboard ----------------

type Chart = 'gewicht' | 'kalorien' | 'volumen' | 'e1rm' | 'frequenz';

function ProgressDashboard() {
  const [chart, setChart] = useState<Chart>('gewicht');
  return (
    <Panel pad={false}>
      <div className="overflow-x-auto border-b border-line p-2">
        <Segmented
          size="sm"
          value={chart}
          onChange={setChart}
          items={[
            { value: 'gewicht', label: 'Gewicht' },
            { value: 'kalorien', label: 'Kalorien' },
            { value: 'volumen', label: 'Volumen' },
            { value: 'e1rm', label: 'e1RM' },
            { value: 'frequenz', label: 'Frequenz' },
          ]}
        />
      </div>
      <div className="p-4">
        {chart === 'gewicht' && <WeightChart />}
        {chart === 'kalorien' && <CalorieChart />}
        {chart === 'volumen' && <VolumeChart />}
        {chart === 'e1rm' && <E1rmChart />}
        {chart === 'frequenz' && <FrequencyChart />}
      </div>
    </Panel>
  );
}

function NoData({ text }: { text: string }) {
  return <div className="flex h-56 items-center justify-center text-center text-sm text-muted">{text}</div>;
}

function WeightChart() {
  const checkIns = useData((d) => d.checkIns);
  const target = useData((d) => d.profile?.targetWeightKg);
  const t = today();
  const data = useMemo(() => movingAverage(checkIns.filter((c) => diffDays(t, c.date) < 56), 7), [checkIns, t]);
  if (data.length < 2) return <NoData text="Mindestens zwei Gewichtseinträge für den Verlauf nötig." />;
  return (
    <>
      <Legend items={[{ label: 'Ø 7 Tage', color: CHART.accent }, { label: 'Messung', color: CHART.ref }]} />
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
            <CartesianGrid stroke={CHART.grid} vertical={false} />
            <XAxis dataKey="date" tickFormatter={formatDateShort} {...axisProps} minTickGap={28} />
            <YAxis domain={['dataMin - 0.5', 'dataMax + 0.5']} {...axisProps} width={44} tickFormatter={(v) => fmt(v, 1)} />
            {target && <ReferenceLine y={target} stroke={CHART.ref} strokeDasharray="4 4" label={{ value: `Ziel ${fmt(target, 1)}`, fill: CHART.ref, fontSize: 11, position: 'insideTopRight' }} />}
            <Tooltip
              cursor={{ stroke: CHART.axis }}
              content={<ChartTooltip render={(p: { date: string; weightKg: number; avg: number }) => (
                <>
                  <div className="text-muted">{formatDateMedium(p.date)}</div>
                  <div>Messung {fmt(p.weightKg, 1)} kg</div>
                  <div>Ø 7 Tage {fmt(p.avg, 1)} kg</div>
                </>
              )} />}
            />
            <Line dataKey="weightKg" stroke="none" dot={{ r: 2.5, fill: CHART.ref, stroke: 'none' }} activeDot={{ r: 4, fill: CHART.ref }} isAnimationActive={false} />
            <Line type="monotone" dataKey="avg" stroke={CHART.accent} strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </>
  );
}

function CalorieChart() {
  const log = useData((d) => d.foodLog);
  const targets = useTargets();
  const t = today();
  const data = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const date = addDays(t, i - 13);
        return { date, kcal: dayTotals(log, date).kcal };
      }),
    [log, t],
  );
  const logged = data.filter((d) => d.kcal > 0 && d.date !== t);
  if (logged.length === 0) return <NoData text="Noch keine Ernährungseinträge in den letzten 14 Tagen." />;
  const avg = logged.reduce((a, d) => a + d.kcal, 0) / logged.length;
  const inRange = targets ? logged.filter((d) => Math.abs(d.kcal - targets.targetKcal) <= targets.targetKcal * 0.1).length : 0;
  return (
    <>
      <div className="mb-3 flex flex-wrap gap-6">
        <Metric label="Ø pro Tag" value={fmtInt(avg)} unit="kcal" />
        {targets && <Metric label="Im Zielbereich (±10 %)" value={`${inRange} / ${logged.length}`} unit="Tage" />}
      </div>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -6 }}>
            <CartesianGrid stroke={CHART.grid} vertical={false} />
            <XAxis dataKey="date" tickFormatter={formatDateShort} {...axisProps} minTickGap={16} />
            <YAxis {...axisProps} width={44} tickFormatter={(v) => fmt(v, 0)} />
            {targets && <ReferenceLine y={targets.targetKcal} stroke={CHART.ref} strokeDasharray="4 4" />}
            <Tooltip
              cursor={{ fill: CHART.grid }}
              content={<ChartTooltip render={(p: { date: string; kcal: number }) => (
                <>
                  <div className="text-muted">{formatDateMedium(p.date)}</div>
                  <div>{fmtInt(p.kcal)} kcal{targets ? ` · Ziel ${fmtInt(targets.targetKcal)}` : ''}</div>
                </>
              )} />}
            />
            <Bar dataKey="kcal" fill={CHART.accent} radius={[4, 4, 0, 0]} maxBarSize={22} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {targets && <p className="mt-2 text-xs text-muted">Gestrichelt: Zielkalorien ({fmtInt(targets.targetKcal)} kcal). Heute ist noch nicht abgeschlossen.</p>}
    </>
  );
}

function useWeeklyBuckets(weeks = 8) {
  const sessions = useData((d) => d.sessions);
  const t = today();
  return useMemo(() => {
    const thisWeek = startOfWeek(t);
    return Array.from({ length: weeks }, (_, i) => {
      const ws = addDays(thisWeek, (i - weeks + 1) * 7);
      const list = sessions.filter((s) => startOfWeek(s.date) === ws);
      return {
        week: ws,
        sessions: list.length,
        tonnage: Math.round(list.reduce((a, s) => a + sessionVolume(s), 0)),
        sets: list.reduce((a, s) => a + sessionSetCount(s), 0),
      };
    });
  }, [sessions, t, weeks]);
}

function VolumeChart() {
  const data = useWeeklyBuckets();
  if (data.every((d) => d.tonnage === 0)) return <NoData text="Noch keine Trainings in den letzten 8 Wochen." />;
  return (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -4 }}>
          <CartesianGrid stroke={CHART.grid} vertical={false} />
          <XAxis dataKey="week" tickFormatter={formatDateShort} {...axisProps} />
          <YAxis {...axisProps} width={44} tickFormatter={(v) => `${fmt(v / 1000, 0)} t`} />
          <Tooltip
            cursor={{ fill: CHART.grid }}
            content={<ChartTooltip render={(p: { week: string; tonnage: number; sets: number; sessions: number }) => (
              <>
                <div className="text-muted">Woche ab {formatDateShort(p.week)}</div>
                <div>{fmt(p.tonnage / 1000, 1)} t Volumen</div>
                <div>
                  {p.sets} Sätze · {p.sessions} Einheiten
                </div>
              </>
            )} />}
          />
          <Bar dataKey="tonnage" fill={CHART.accent} radius={[4, 4, 0, 0]} maxBarSize={28} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function FrequencyChart() {
  const data = useWeeklyBuckets();
  const planned = useData((d) => d.plans.find((p) => p.id === d.activePlanId)?.days.length ?? d.profile?.availableDays.length ?? 0);
  if (data.every((d) => d.sessions === 0)) return <NoData text="Noch keine Trainings in den letzten 8 Wochen." />;
  return (
    <>
      <div className="h-52">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid stroke={CHART.grid} vertical={false} />
            <XAxis dataKey="week" tickFormatter={formatDateShort} {...axisProps} />
            <YAxis allowDecimals={false} {...axisProps} width={36} />
            {planned > 0 && <ReferenceLine y={planned} stroke={CHART.ref} strokeDasharray="4 4" />}
            <Tooltip
              cursor={{ fill: CHART.grid }}
              content={<ChartTooltip render={(p: { week: string; sessions: number }) => (
                <>
                  <div className="text-muted">Woche ab {formatDateShort(p.week)}</div>
                  <div>
                    {p.sessions} von {planned} Einheiten
                  </div>
                </>
              )} />}
            />
            <Bar dataKey="sessions" fill={CHART.accent} radius={[4, 4, 0, 0]} maxBarSize={28} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {planned > 0 && <p className="mt-2 text-xs text-muted">Gestrichelt: geplante Einheiten pro Woche ({planned}).</p>}
    </>
  );
}

function E1rmChart() {
  const sessions = useData((d) => d.sessions);
  const exMap = useExerciseMap();
  const options = useMemo(() => {
    const count: Record<string, number> = {};
    for (const s of sessions) for (const e of s.exercises) count[e.exerciseId] = (count[e.exerciseId] ?? 0) + 1;
    return Object.entries(count)
      .filter(([id]) => exMap.has(id))
      .sort((a, b) => Number(Boolean(exMap.get(b[0])?.benchmark)) - Number(Boolean(exMap.get(a[0])?.benchmark)) || b[1] - a[1])
      .map(([id]) => ({ value: id, label: exMap.get(id)!.name }));
  }, [sessions, exMap]);
  const [ex, setEx] = useState<string | null>(null);
  const selected = ex ?? options[0]?.value ?? null;
  const data = useMemo(() => (selected ? e1rmHistory(sessions, selected) : []), [sessions, selected]);
  if (!options.length) return <NoData text="Noch keine Übungen geloggt." />;
  const first = data[0]?.e1rm;
  const last = data.at(-1)?.e1rm;
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Select value={selected!} onChange={setEx} options={options} className="max-w-xs" />
        {first && last && data.length > 1 && (
          <span className="text-sm text-muted">
            {fmt(first, 1)} → <span className="text-fg">{fmt(last, 1)} kg</span> ({fmtSigned(((last - first) / first) * 100, 1)} %)
          </span>
        )}
      </div>
      {data.length < 2 ? (
        <NoData text="Mindestens zwei Einheiten mit dieser Übung nötig." />
      ) : (
        <div className="h-52">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -12 }}>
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
    </>
  );
}

// ---------------- Wochen-Check-in ----------------

function WeeklyCheckIn() {
  const checkIns = useData((d) => d.checkIns);
  const profile = useData((d) => d.profile);
  const targets = useTargets();
  const save = useStore((s) => s.saveCheckIn);
  const mutate = useStore((s) => s.mutate);
  const t = today();
  const [weight, setWeight] = useState<number | undefined>(checkIns.at(-1)?.weightKg ?? profile?.weightKg);
  const [note, setNote] = useState('');
  const [advice, setAdvice] = useState<CheckInAdvice | null>(null);
  const weekly = useMemo(() => checkIns.filter((c) => c.weekly).slice(-4).reverse(), [checkIns]);

  const submit = () => {
    if (!weight) return;
    save({ date: t, weightKg: weight, note: note.trim() || undefined, weekly: true });
    const entries = [...checkIns.filter((c) => c.date !== t), { date: t, weightKg: weight }];
    if (profile && targets) setAdvice(checkInAdvice(entries, profile.goal, targets.weeklyChangeKg, t));
    else setAdvice({ status: 'zu_wenig_daten', actualPerWeek: null, expectedPerWeek: 0, suggestedAdjustmentKcal: 0, message: 'Für eine Empfehlung Körperprofil ausfüllen.' });
    setNote('');
  };

  return (
    <Panel>
      <div className="grid gap-3 sm:grid-cols-[140px_1fr_auto] sm:items-end">
        <Field label="Gewicht">
          <NumInput value={weight} onChange={setWeight} min={35} max={300} suffix="kg" />
        </Field>
        <Field label="Notiz zur Woche">
          <TextInput value={note} onChange={(e) => setNote(e.target.value)} placeholder="Schlaf, Stress, Ausreißer beim Essen" />
        </Field>
        <Button variant="primary" disabled={!weight} onClick={submit}>
          Check-in speichern
        </Button>
      </div>

      {advice && (
        <div className="mt-4 rounded-[8px] border border-line bg-elevated p-3">
          <div className="flex flex-wrap gap-6">
            <Metric label="Ist-Trend" value={advice.actualPerWeek !== null ? fmtSigned(advice.actualPerWeek, 2) : '–'} unit="kg/Wo." />
            <Metric label="Geplant" value={fmtSigned(advice.expectedPerWeek, 2)} unit="kg/Wo." />
          </div>
          <p className="mt-2 text-sm">{advice.message}</p>
          {advice.suggestedAdjustmentKcal !== 0 && profile && (
            <Button
              className="mt-3"
              size="sm"
              variant="primary"
              onClick={() => {
                mutate((d) => {
                  if (d.profile) d.profile.calorieAdjustmentKcal = (d.profile.calorieAdjustmentKcal || 0) + advice.suggestedAdjustmentKcal;
                }, 'Kalorienziel angepasst');
                setAdvice(null);
              }}
            >
              Kalorienziel um {fmtSigned(advice.suggestedAdjustmentKcal, 0)} kcal anpassen
            </Button>
          )}
        </div>
      )}

      {weekly.length > 0 && (
        <ul className="mt-4 divide-y divide-line border-t border-line">
          {weekly.map((c) => (
            <li key={c.id} className="flex items-baseline justify-between gap-3 py-2 text-sm">
              <span className="text-muted">{formatDateMedium(c.date)}</span>
              <span className="min-w-0 flex-1 truncate text-xs text-muted">{c.note}</span>
              <span className="font-medium">{fmtFixed(c.weightKg, 1)} kg</span>
            </li>
          ))}
        </ul>
      )}
      <a href="#/profil" className="mt-3 flex items-center gap-1 text-xs text-muted hover:text-fg">
        Ziel & Roadmap im Profil <ChevronRight size={14} />
      </a>
    </Panel>
  );
}
