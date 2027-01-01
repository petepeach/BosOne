"use client";

import { useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { Icon } from "./icons";

type FrameProps = { name: string; label: string; hint?: string; error?: string };

/** Some errors repeat the rule. Show it once, in red. */
const hintOf = ({ hint, error }: FrameProps) => (hint === error ? undefined : hint);

/** What the control needs to be tied to its label, hint and error. */
const controlProps = (frame: FrameProps) => ({
  id: frame.name,
  name: frame.name,
  "aria-invalid": frame.error ? true : undefined,
  "aria-describedby":
    [hintOf(frame) && `${frame.name}-hint`, frame.error && `${frame.name}-error`].filter(Boolean).join(" ") || undefined,
});

/** With `focusable`, a form can move here: for an error that belongs to several fields together. */
export function FieldError({ id, focusable, children }: { id?: string; focusable?: boolean; children: ReactNode }) {
  return (
    <p className="error" id={id} tabIndex={focusable ? -1 : undefined}>
      <Icon name="warn" />
      <span>{children}</span>
    </p>
  );
}

function Frame({ children, ...frame }: FrameProps & { children: ReactNode }) {
  const { name, label, error } = frame;
  const hint = hintOf(frame);
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
      {children}
      {hint && <small id={`${name}-hint`}>{hint}</small>}
      {error && <FieldError id={`${name}-error`}>{error}</FieldError>}
    </div>
  );
}

export function Field({ name, label, hint, error, type, ...input }: InputHTMLAttributes<HTMLInputElement> & FrameProps) {
  const [shown, setShown] = useState(false);
  const frame = { name, label, hint, error };
  const control = (
    <input
      {...controlProps(frame)}
      type={type === "password" && shown ? "text" : type}
      autoCapitalize="none"
      spellCheck={false}
      {...input}
    />
  );
  return (
    <Frame {...frame}>
      {type === "password" ? (
        <span className="password">
          {control}
          <button type="button" aria-label="แสดงรหัสผ่าน" aria-pressed={shown} onClick={() => setShown(!shown)}>
            <Icon name="eye" />
          </button>
        </span>
      ) : (
        control
      )}
    </Frame>
  );
}

export function SelectField({ name, label, hint, error, ...select }: SelectHTMLAttributes<HTMLSelectElement> & FrameProps) {
  const frame = { name, label, hint, error };
  return (
    <Frame {...frame}>
      <span className="select">
        <select {...controlProps(frame)} {...select} />
        <Icon name="down" />
      </span>
    </Frame>
  );
}
