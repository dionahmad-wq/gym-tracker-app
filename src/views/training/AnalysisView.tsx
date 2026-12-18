import { useState } from 'react';
import { Info, Wand2 } from 'lucide-react';
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ResponsiveContainer, Tooltip } from 'recharts';
import type { AssessmentKind, MuscleAssessment, MuscleGroup } from '../../types';
import { useStore } from '../../store/useStore';
import { useData, useReport } from '../../store/selectors';
import { navigate } from '../../lib/router';
import { fmt } from '../../lib/format';
import { INDIRECT_ONLY, MUSCLES, MUSCLE_LABEL } from '../../lib/muscles';
import { BENCHMARK_LABEL, strengthsAndWeaknesses } from '../../lib/calc/analysis';
import { Badge, Button, Panel, SectionLabel, Segmented, cx } from '../../components/ui';
import { CHART, ChartTooltip } from '../../components/chartTheme';

const SOURCE_LABEL = { daten: 'Daten', manuell: 'Manuell', kombiniert: 'Daten + manuell' } as const;

export function AnalysisView() {
  const report = useReport();
  const manual = useData((d) => d.manualAssessments);
  const manualPriority = useData((d) => d.settings.manualPriority);
  const mutate = useStore((s) => s.mutate);
  const { strengths, weaknesses } = strengthsAndWeaknesses(report);
  const [showAll, setShowAll] = useState(false);

  const setManual = (muscle: MuscleGroup, kind: AssessmentKind | 'none') =>
    mutate((d) => {
      d.manualAssessments = d.manualAssessments.filter((m) => m.muscle !== muscle);
      if (kind !== 'none') d.manualAssessments.push({ muscle, kind });
    });

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-2 rounded-[10px] border border-line bg-surface p-3 text-sm text-muted">
        <Info size={16} className="mt-0.5 shrink-0" />
        {report.hasEnoughData ? (
          <span>
            Basis: {report.sessionsAnalyzed} Einheiten der letzten {report.weeks} Wochen (Volumen) und 8 Wochen (Kraftentwicklung). Eigene Einschätzungen{' '}
            {manualPriority ? 'haben Vorrang vor den Daten.' : 'werden mit den Daten kombiniert.'}
          </span>
        ) : (
          <span>Für eine datenbasierte Auswertung sind mindestens 3 Einheiten in den letzten 4 Wochen nötig. Bis dahin zählen nur deine eigenen Einschätzungen.</span>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_1fr]">
        <Panel title="Profil nach Region">
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={report.regions} outerRadius="72%">
                <PolarGrid stroke={CHART.grid} />
                <PolarAngleAxis dataKey="label" tick={{ fill: CHART.ref, fontSize: 12 }} />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                <Radar dataKey={() => 50} stroke={CHART.ref} strokeDasharray="4 4" strokeWidth={1} fill="none" isAnimationActive={false} />
                <Radar dataKey="index" stroke={CHART.accent} strokeWidth={2} fill={CHART.accent} fillOpacity={0.12} dot={{ r: 3, fill: CHART.accent }} />
                <Tooltip content={<ChartTooltip render={(p: { label: string; index: number }) => <>{p.label}: Index {p.index} / 100</>} />} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <p className="text-xs text-muted">Index 50 (gestrichelt) = ausgewogen. Darüber eher Stärke, darunter eher Schwäche.</p>
        </Panel>

        <Panel title="Ergebnis">
          <SectionLabel>Schwächen</SectionLabel>
          {weaknesses.length ? <AssessmentList items={weaknesses.slice(0, 5)} /> : <p className="text-sm text-muted">Keine eindeutigen Schwächen.</p>}
          <SectionLabel>Stärken</SectionLabel>
          {strengths.length ? <AssessmentList items={strengths.slice(0, 5)} /> : <p className="text-sm text-muted">Keine eindeutigen Stärken.</p>}
          <Button className="mt-5" variant="primary" icon={Wand2} block onClick={() => navigate('plaene/neu/generator')}>
            Plan aus Analyse erstellen
          </Button>
        </Panel>
      </div>

      <Panel title="Wöchentliche Sätze pro Muskelgruppe" action={<span className="text-xs text-muted">Ø {report.weeks} Wochen</span>}>
        <VolumeBars muscles={report.muscles} />
      </Panel>

      <div className="grid gap-4 md:grid-cols-2">
        <Panel title="Verhältnisse" pad={false}>
          <ul className="divide-y divide-line">
            {report.ratios.map((r) => (
              <li key={r.id} className="px-4 py-3">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span>{r.label}</span>
                  <span className={cx('font-medium', r.status === 'ok' ? 'text-fg' : r.status === 'keine_daten' ? 'text-muted' : 'text-accent')}>
                    {r.value === null ? (r.status === 'keine_daten' ? '–' : '∞') : fmt(r.value, 2)}
                  </span>
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  Ziel {fmt(r.target[0], 2)}–{fmt(r.target[1], 2)} · {r.text}
                </div>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Kraft-Benchmarks (e1RM ÷ Körpergewicht)" pad={false}>
          {report.benchmarks.length === 0 ? (
            <p className="p-4 text-sm text-muted">Noch keine Werte für Bankdrücken, Kniebeuge, Kreuzheben, Schulterdrücken oder Rudern.</p>
          ) : (
            <ul className="divide-y divide-line">
              {report.benchmarks.map((b) => (
                <li key={b.lift} className="px-4 py-3">
                  <div className="flex items-baseline justify-between text-sm">
                    <span>{BENCHMARK_LABEL[b.lift]}</span>
                    <span className={cx('font-medium', b.score >= 0 ? 'text-fg' : 'text-accent')}>{fmt(b.ratioBW, 2)}×</span>
                  </div>
                  <div className="mt-0.5 text-xs text-muted">
                    {b.exerciseName}: {fmt(b.e1rm, 1)} kg · Richtwert {fmt(b.standard, 2)}×
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>

      <Panel
        title="Eigene Einschätzung"
        action={
          <Segmented
            size="sm"
            value={manualPriority ? 'prio' : 'mix'}
            onChange={(v) => mutate((d) => void (d.settings.manualPriority = v === 'prio'))}
            items={[
              { value: 'prio', label: 'Vorrang' },
              { value: 'mix', label: 'Kombinieren' },
            ]}
          />
        }
        pad={false}
      >
        <ul className="divide-y divide-line">
          {MUSCLES.filter((m) => showAll || !INDIRECT_ONLY.includes(m)).map((m) => {
            const cur = manual.find((x) => x.muscle === m)?.kind ?? 'none';
            return (
              <li key={m} className="flex items-center justify-between gap-2 px-4 py-2">
                <span className="text-sm">{MUSCLE_LABEL[m]}</span>
                <Segmented
                  size="sm"
                  value={cur}
                  onChange={(v) => setManual(m, v)}
                  items={[
                    { value: 'schwaeche', label: 'Schwäche' },
                    { value: 'none', label: '–' },
                    { value: 'staerke', label: 'Stärke' },
                  ]}
                />
              </li>
            );
          })}
        </ul>
        <div className="border-t border-line p-2">
          <Button variant="ghost" size="sm" onClick={() => setShowAll(!showAll)}>
            {showAll ? 'Weniger anzeigen' : 'Alle Muskelgruppen anzeigen'}
          </Button>
        </div>
      </Panel>
    </div>
  );
}

function AssessmentList({ items }: { items: MuscleAssessment[] }) {
  return (
    <ul className="space-y-3">
      {items.map((m) => (
        <li key={m.muscle}>
          <div className="flex items-center gap-2 text-sm font-medium">
            {MUSCLE_LABEL[m.muscle]}
            <Badge tone={m.source === 'daten' ? 'neutral' : 'accent'}>{SOURCE_LABEL[m.source]}</Badge>
          </div>
          <ul className="mt-1 space-y-0.5">
            {m.reasons.slice(0, 3).map((r, i) => (
              <li key={i} className="text-xs text-muted">
                {r}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function VolumeBars({ muscles }: { muscles: MuscleAssessment[] }) {
  const list = muscles.filter((m) => !INDIRECT_ONLY.includes(m.muscle));
  const maxScale = Math.max(20, ...list.map((m) => Math.max(m.weeklySets, m.targetSets[1])));
  return (
    <div>
      <div className="mb-3 flex gap-4 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-4 rounded-sm bg-accent" /> Ist
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2 w-4 rounded-sm bg-line" /> Richtwert
        </span>
      </div>
      <ul className="space-y-2.5">
        {list.map((m) => {
          const [lo, hi] = m.targetSets;
          const below = m.weeklySets < lo;
          return (
            <li key={m.muscle} className="grid grid-cols-[110px_1fr_44px] items-center gap-3 text-sm" title={`${MUSCLE_LABEL[m.muscle]}: ${fmt(m.weeklySets)} Sätze/Woche, Richtwert ${lo}–${hi}`}>
              <span className="truncate text-muted">{MUSCLE_LABEL[m.muscle]}</span>
              <div className="relative h-3">
                <div className="absolute inset-y-0 rounded-sm bg-line" style={{ left: `${(lo / maxScale) * 100}%`, width: `${((hi - lo) / maxScale) * 100}%` }} />
                <div className="absolute inset-y-[3px] left-0 rounded-r-[3px] bg-accent" style={{ width: `${Math.min(100, (m.weeklySets / maxScale) * 100)}%` }} />
              </div>
              <span className={cx('text-right', below ? 'text-accent' : 'text-fg')}>{fmt(m.weeklySets)}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
