"use client";

import { ReactNode, useState } from "react";
import { useFormStatus } from "react-dom";
import { btnDanger, btnGhost, btnPrimary, input, label as labelClass } from "./ui";

export function SaveButton({ children = "Save", pending = "Saving" }: { children?: ReactNode; pending?: string }) {
  const status = useFormStatus();
  return (
    <button type="submit" disabled={status.pending} className={`${btnPrimary} w-full sm:w-auto`}>
      {status.pending ? pending : children}
    </button>
  );
}

export function GhostSubmit({ children, pending = "Working" }: { children: ReactNode; pending?: string }) {
  const status = useFormStatus();
  return (
    <button type="submit" disabled={status.pending} className={btnGhost}>
      {status.pending ? pending : children}
    </button>
  );
}

/** A destructive button that needs a second, deliberate tap. */
export function ConfirmSubmit({ children, confirm }: { children: ReactNode; confirm: string }) {
  const status = useFormStatus();
  const [armed, setArmed] = useState(false);
  if (!armed) {
    return (
      <button type="button" onClick={() => setArmed(true)} className={btnDanger}>
        {children}
      </button>
    );
  }
  return (
    <span className="flex flex-wrap items-center gap-3">
      <button type="submit" disabled={status.pending} className={`${btnDanger} bg-danger !text-white`}>
        {status.pending ? "Working" : confirm}
      </button>
      <button type="button" onClick={() => setArmed(false)} className={btnGhost}>
        Cancel
      </button>
    </span>
  );
}

type FieldProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "className"> & {
  label: string;
  name: string;
  error?: string;
  hint?: ReactNode;
};

export function AdminField({ label, name, error, hint, ...rest }: FieldProps) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={name} className={labelClass}>
        {label}
      </label>
      <input id={name} name={name} aria-invalid={error ? true : undefined} className={input} {...rest} />
      {error ? <p className="font-sans text-sm text-danger">{error}</p> : hint ? <p className="font-sans text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

export function AdminTextArea({
  label,
  name,
  error,
  hint,
  rows = 4,
  defaultValue,
}: {
  label: string;
  name: string;
  error?: string;
  hint?: ReactNode;
  rows?: number;
  defaultValue?: string;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={name} className={labelClass}>
        {label}
      </label>
      <textarea id={name} name={name} rows={rows} defaultValue={defaultValue} className={`${input} resize-y`} />
      {error ? <p className="font-sans text-sm text-danger">{error}</p> : hint ? <p className="font-sans text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

export function FormMessage({ state }: { state: { ok?: boolean; message?: string } }) {
  if (!state.message) return null;
  return (
    <p role={state.ok ? "status" : "alert"} className={`font-sans text-sm ${state.ok ? "text-fg" : "text-danger"}`}>
      {state.message}
    </p>
  );
}
