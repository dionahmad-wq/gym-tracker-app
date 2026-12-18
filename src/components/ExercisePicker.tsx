import { useMemo, useState } from 'react';
import { Plus, Search } from 'lucide-react';
import type { Region } from '../types';
import { MUSCLE_LABEL, MUSCLE_REGION, REGIONS, REGION_LABEL } from '../lib/muscles';
import { useData } from '../store/selectors';
import { Button, Chip, Sheet, TextInput } from './ui';
import { ExerciseForm } from './ExerciseForm';

export function ExercisePicker({ open, onClose, onPick, title = 'Übung hinzufügen' }: { open: boolean; onClose: () => void; onPick: (id: string) => void; title?: string }) {
  const exercises = useData((d) => d.exercises);
  const [q, setQ] = useState('');
  const [region, setRegion] = useState<Region | null>(null);
  const [creating, setCreating] = useState(false);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return exercises
      .filter((e) => (!term || e.name.toLowerCase().includes(term)) && (!region || e.primary.some((m) => MUSCLE_REGION[m] === region)))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }, [exercises, q, region]);

  return (
    <>
      <Sheet open={open && !creating} onClose={onClose} title={title} wide>
        <div className="relative mb-3">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
          <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Übung suchen" className="pl-9" autoFocus />
        </div>
        <div className="mb-3 flex flex-wrap gap-1.5">
          <Chip active={region === null} onClick={() => setRegion(null)}>Alle</Chip>
          {REGIONS.map((r) => (
            <Chip key={r} active={region === r} onClick={() => setRegion(region === r ? null : r)}>{REGION_LABEL[r]}</Chip>
          ))}
        </div>
        <ul className="divide-y divide-line rounded-[8px] border border-line">
          {list.map((e) => (
            <li key={e.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(e.id);
                  onClose();
                }}
                className="flex min-h-12 w-full items-center justify-between gap-3 px-3 py-2 text-left hover:bg-elevated"
              >
                <span className="min-w-0">
                  <span className="block truncate text-sm">{e.name}</span>
                  <span className="block truncate text-xs text-muted">{e.primary.map((m) => MUSCLE_LABEL[m]).join(', ')}</span>
                </span>
                <Plus size={16} className="shrink-0 text-faint" />
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted">Keine Übung gefunden.</li>}
        </ul>
        <Button className="mt-3" icon={Plus} block onClick={() => setCreating(true)}>Eigene Übung anlegen</Button>
      </Sheet>
      <ExerciseForm
        open={open && creating}
        onClose={() => setCreating(false)}
        prefillName={q.trim()}
        onSaved={(e) => {
          onPick(e.id);
          onClose();
        }}
      />
    </>
  );
}
