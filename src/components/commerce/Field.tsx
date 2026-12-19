import { ReactNode } from "react";
import { clsx } from "clsx";
import { input, label as labelClass } from "./ui";

type Props = Omit<React.InputHTMLAttributes<HTMLInputElement>, "className"> & {
  label: string;
  name: string;
  error?: string;
  hint?: ReactNode;
  optional?: boolean;
  className?: string;
};

export default function Field({ label, name, error, hint, optional, className, ...rest }: Props) {
  const describedBy = error ? `${name}-error` : hint ? `${name}-hint` : undefined;
  return (
    <div className={clsx("flex flex-col gap-2", className)}>
      <label htmlFor={name} className={labelClass}>
        {label}
        {optional ? <span className="ml-2 normal-case tracking-normal text-muted/70">optional</span> : null}
      </label>
      <input
        id={name}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={input}
        {...rest}
      />
      {error ? (
        <p id={`${name}-error`} className="font-sans text-sm text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${name}-hint`} className="font-sans text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
