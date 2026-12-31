"use client";

import { useState, type InputHTMLAttributes } from "react";
import { Icon } from "./icons";

type Props = InputHTMLAttributes<HTMLInputElement> & { name: string; label: string; hint?: string; error?: string };

export function Field({ name, label, hint: rule, error, type, ...input }: Props) {
  const [shown, setShown] = useState(false);
  // Some errors repeat the rule. Show it once, in red.
  const hint = rule === error ? undefined : rule;
  const described = [hint && `${name}-hint`, error && `${name}-error`].filter(Boolean).join(" ");
  const control = (
    <input
      id={name}
      name={name}
      type={type === "password" && shown ? "text" : type}
      aria-invalid={error ? true : undefined}
      aria-describedby={described || undefined}
      autoCapitalize="none"
      spellCheck={false}
      {...input}
    />
  );
  return (
    <div className="field">
      <label htmlFor={name}>{label}</label>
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
      {hint && <small id={`${name}-hint`}>{hint}</small>}
      {error && (
        <p className="error" id={`${name}-error`}>
          <Icon name="warn" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
