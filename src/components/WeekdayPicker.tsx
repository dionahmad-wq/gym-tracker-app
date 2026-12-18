import type { Weekday } from '../types';
import { WEEKDAYS_SHORT } from '../lib/date';
import { cx } from './ui';

export function WeekdayPicker({ value, onChange }: { value: Weekday[]; onChange: (v: Weekday[]) => void }) {
  return (
    <div className="grid grid-cols-7 gap-1">
      {WEEKDAYS_SHORT.map((label, i) => {
        const d = i as Weekday;
        const on = value.includes(d);
        return (
          <button
            key={label}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(on ? value.filter((x) => x !== d) : [...value, d].sort((a, b) => a - b))}
            className={cx(
              'h-11 rounded-[6px] border text-sm transition-colors',
              on ? 'border-accent/60 bg-accent-soft text-fg' : 'border-line bg-bg text-muted hover:text-fg',
            )}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}
