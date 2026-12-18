import { useState } from 'react';
import type { Equipment, Exercise, Mechanic, MovementPattern, MuscleGroup } from '../types';
import { EQUIPMENT_LABEL, MUSCLES, MUSCLE_LABEL, PATTERN_LABEL } from '../lib/muscles';
import { uid } from '../lib/id';
import { useStore } from '../store/useStore';
import { Button, Chip, Field, Segmented, Select, Sheet, TextArea, TextInput } from './ui';

export function ExerciseForm({ open, onClose, initial, onSaved, prefillName }: { open: boolean; onClose: () => void; initial?: Exercise | null; onSaved?: (e: Exercise) => void; prefillName?: string }) {
  return open ? <ExerciseFormInner onClose={onClose} initial={initial} onSaved={onSaved} prefillName={prefillName} /> : null;
}

function ExerciseFormInner({ onClose, initial, onSaved, prefillName }: { onClose: () => void; initial?: Exercise | null; onSaved?: (e: Exercise) => void; prefillName?: string }) {
  const mutate = useStore((s) => s.mutate);
  const existingNames = useStore((s) => s.data.exercises.filter((e) => e.id !== initial?.id).map((e) => e.name.toLowerCase()));
  const [name, setName] = useState(initial?.name ?? prefillName ?? '');
  const [primary, setPrimary] = useState<MuscleGroup[]>(initial?.primary ?? []);
  const [secondary, setSecondary] = useState<MuscleGroup[]>(initial?.secondary ?? []);
  const [equipment, setEquipment] = useState<Equipment>(initial?.equipment ?? 'kurzhantel');
  const [pattern, setPattern] = useState<MovementPattern>(initial?.pattern ?? 'push');
  const [mechanic, setMechanic] = useState<Mechanic>(initial?.mechanic ?? 'compound');
  const [cue, setCue] = useState(initial?.cue ?? '');
  const [touched, setTouched] = useState(false);

  const nameErr = !name.trim() ? 'Name fehlt.' : existingNames.includes(name.trim().toLowerCase()) ? 'Name existiert bereits.' : null;
  const primErr = primary.length === 0 ? 'Mindestens eine primäre Muskelgruppe wählen.' : null;
  const valid = !nameErr && !primErr;

  const toggle = (list: MuscleGroup[], set: (v: MuscleGroup[]) => void, m: MuscleGroup, other: MuscleGroup[], setOther: (v: MuscleGroup[]) => void) => {
    if (list.includes(m)) set(list.filter((x) => x !== m));
    else {
      set([...list, m]);
      if (other.includes(m)) setOther(other.filter((x) => x !== m));
    }
  };

  const save = () => {
    setTouched(true);
    if (!valid) return;
    const ex: Exercise = {
      id: initial?.id ?? uid('ex_'),
      name: name.trim(),
      primary,
      secondary,
      equipment,
      pattern,
      mechanic,
      cue: cue.trim() || undefined,
      beginnerFriendly: initial?.beginnerFriendly ?? true,
      benchmark: initial?.benchmark,
      custom: initial ? initial.custom : true,
    };
    mutate((d) => {
      const i = d.exercises.findIndex((e) => e.id === ex.id);
      if (i >= 0) d.exercises[i] = ex;
      else d.exercises.push(ex);
    });
    onSaved?.(ex);
    onClose();
  };

  return (
    <Sheet
      open
      onClose={onClose}
      title={initial ? 'Übung bearbeiten' : 'Neue Übung'}
      wide
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" onClick={save}>Speichern</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Name" error={touched ? nameErr : null}>
          <TextInput value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. Schrägbankdrücken Multipresse" autoFocus />
        </Field>
        <Field label="Primäre Muskelgruppen" error={touched ? primErr : null}>
          <div className="flex flex-wrap gap-1.5">
            {MUSCLES.map((m) => (
              <Chip key={m} active={primary.includes(m)} onClick={() => toggle(primary, setPrimary, m, secondary, setSecondary)}>
                {MUSCLE_LABEL[m]}
              </Chip>
            ))}
          </div>
        </Field>
        <Field label="Sekundäre Muskelgruppen">
          <div className="flex flex-wrap gap-1.5">
            {MUSCLES.filter((m) => !primary.includes(m)).map((m) => (
              <Chip key={m} active={secondary.includes(m)} onClick={() => toggle(secondary, setSecondary, m, [], () => {})}>
                {MUSCLE_LABEL[m]}
              </Chip>
            ))}
          </div>
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Equipment">
            <Select value={equipment} onChange={setEquipment} options={(Object.keys(EQUIPMENT_LABEL) as Equipment[]).map((k) => ({ value: k, label: EQUIPMENT_LABEL[k] }))} />
          </Field>
          <Field label="Bewegungstyp">
            <Select value={pattern} onChange={setPattern} options={(Object.keys(PATTERN_LABEL) as MovementPattern[]).map((k) => ({ value: k, label: PATTERN_LABEL[k] }))} />
          </Field>
        </div>
        <Field label="Art">
          <Segmented value={mechanic} onChange={setMechanic} items={[{ value: 'compound', label: 'Mehrgelenkig (Compound)' }, { value: 'isolation', label: 'Isolation' }]} />
        </Field>
        <Field label="Ausführungshinweis">
          <TextArea value={cue} onChange={(e) => setCue(e.target.value)} placeholder="Kurzer Technik-Hinweis" />
        </Field>
      </div>
    </Sheet>
  );
}
