import type { ReactNode } from "react";

type FieldProps = {
  label: string;
  /** The id of the control inside, so clicking the label focuses it. */
  htmlFor: string;
  /** Marks the field "Optional". Fields are required unless this is set. */
  optional?: boolean;
  /** Help text under the control, e.g. what format is expected. */
  hint?: ReactNode;
  /** Replaces the hint when the value is invalid. Give the control aria-invalid too. */
  error?: string;
  /** Span both columns of a .form-grid. */
  full?: boolean;
  children: ReactNode;
};

/** A labelled form control with optional hint and error text. */
export function Field({ label, htmlFor, optional, hint, error, full, children }: FieldProps) {
  return (
    <div className={full ? "field field-full" : "field"}>
      <label className="field-label" htmlFor={htmlFor}>
        {label}
        {optional && <span className="field-optional">Optional</span>}
      </label>
      {children}
      {error ? (
        <p className="field-error" id={`${htmlFor}-error`} role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p className="field-hint" id={`${htmlFor}-hint`}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}
