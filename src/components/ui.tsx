'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { messageOf } from '@/lib/api';

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="rounded-md bg-bad/15 px-3 py-2 text-[#ffc9bd]">
      {children}
    </p>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: ReactNode;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block font-bold">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-dim">{hint}</span>}
    </label>
  );
}

/** Runs one async action at a time and keeps its error for display. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async (action: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run, setError };
}

export function Dialog({
  title,
  onClose,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      className={`m-0 h-dvh max-h-none w-full max-w-none overflow-y-auto bg-panel text-bone backdrop:bg-black/75 sm:m-auto sm:h-fit sm:max-h-[92dvh] sm:rounded-lg sm:border sm:border-line ${wide ? 'sm:max-w-5xl' : 'sm:max-w-lg'}`}
    >
      <div className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-line bg-panel px-5 py-3">
        <h2 className="text-2xl">{title}</h2>
        <button type="button" className="btn btn-small" onClick={() => ref.current?.close()}>
          Close
        </button>
      </div>
      <div className="p-5">{children}</div>
    </dialog>
  );
}

/** Radio cards: one choice from a few, each with a name and a line of explanation. */
export function Choices<T extends string>({
  legend,
  name,
  value,
  options,
  onChange,
  columns = 'sm:grid-cols-2',
}: {
  legend: string;
  name: string;
  value: T;
  options: readonly { id: T; name: string; blurb?: string }[];
  onChange: (id: T) => void;
  columns?: string;
}) {
  return (
    <fieldset>
      <legend className="mb-1.5 font-bold">{legend}</legend>
      <div className={`grid gap-2 ${columns}`}>
        {options.map((o) => (
          <label
            key={o.id}
            className="choice cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name={name}
              className="sr-only"
              checked={value === o.id}
              onChange={() => onChange(o.id)}
            />
            <span className="font-bold">{o.name}</span>
            {o.blurb && <span className="mt-0.5 block leading-snug text-dim">{o.blurb}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
