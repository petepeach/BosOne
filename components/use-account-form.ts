"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import type { FormResult } from "@/app/account-actions";

/** Sends a form once at a time, keeps what was typed, and moves to the first wrong field. */
export function useAccountForm(action: (form: FormData) => Promise<FormResult>, failed: string) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [result, setResult] = useState<FormResult>({});
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (result.errors) form.current?.querySelector<HTMLInputElement>("[aria-invalid]")?.focus();
  }, [result]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending) return;
    const data = new FormData(event.currentTarget);
    startTransition(async () => {
      let next: FormResult;
      try {
        next = await action(data);
      } catch {
        next = { message: failed };
      }
      startTransition(() => {
        setResult(next);
        if (next.next) router.push(next.next);
      });
    });
  };
  return { form, result, pending, onSubmit };
}
