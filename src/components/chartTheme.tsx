import type { ReactNode } from 'react';

export const CHART = {
  accent: '#F59E0B',
  ref: '#8B95A5',
  grid: '#232A34',
  axis: '#5A6372',
  surface: '#12161B',
  text: '#E6EAF0',
};

export const axisProps = {
  stroke: CHART.axis,
  tick: { fill: CHART.axis, fontSize: 11 },
  tickLine: false,
  axisLine: false,
} as const;

export function ChartTooltip({ active, payload, label, render }: { active?: boolean; payload?: { payload: unknown }[]; label?: unknown; render: (p: never, label: unknown) => ReactNode }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-[6px] border border-line bg-elevated px-3 py-2 text-xs text-fg shadow-sm">
      {render(payload[0].payload as never, label)}
    </div>
  );
}

export function Legend({ items }: { items: { label: string; color: string; dashed?: boolean }[] }) {
  return (
    <div className="mb-2 flex flex-wrap gap-4 text-xs text-muted">
      {items.map((i) => (
        <span key={i.label} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-0 w-4 border-t-2" style={{ borderColor: i.color, borderStyle: i.dashed ? 'dashed' : 'solid' }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}
