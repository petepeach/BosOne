"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import type { FormResult } from "@/app/account-actions";
import { useKeepOnReload, whyFailed } from "@/components/failed-note";
import { keepForm, restoreForm, type Kept } from "@/lib/kept-form";

/**
 * Sends a form once at a time, keeps what was typed, and moves to the first wrong field.
 * With `kept`, what was typed also survives logging in again, when the action answers `{ next: loginPath(...), keep: true }`,
 * and loading the page again after an update of the site. Show `result.message` with `FailedNote`.
 */
export function useAccountForm<Field extends string>(
  action: (form: FormData) => Promise<FormResult<Field>>,
  failed: string,
  kept?: Kept,
) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const [result, setResult] = useState<FormResult<Field>>({});
  const [pending, startTransition] = useTransition();
  const { name: keptName, owner: keptOwner } = kept ?? {};

  useEffect(() => {
    if (keptName) restoreForm({ name: keptName, owner: keptOwner }, form.current!);
  }, [keptName, keptOwner]);
  useKeepOnReload(result.message, (use) => kept && form.current && keepForm(kept, form.current, use));

  useEffect(() => {
    const wrong = result.errors && form.current?.querySelector<HTMLInputElement>("[aria-invalid]");
    wrong?.focus({ preventScroll: true });
    // The whole field with its message, also when the field already had the focus. The menu is left free by
    // `scroll-padding` in globals.css.
    const news = wrong ? wrong.closest(".field") : result.message && form.current?.querySelector("[role=alert]");
    if (news) news.scrollIntoView({ block: "nearest" });
  }, [result]);

  // Leaves the page only when React has finished everything it was still doing. While it is busy it shows the
  // browser's loading sign with a small navigation of its own, and that can cancel ours: the person would be stuck.
  useEffect(() => {
    if (result.fresh && result.next) window.location.replace(result.next);
  }, [result]);

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (pending || result.fresh) return;
    const sent = event.currentTarget;
    const data = new FormData(sent);
    startTransition(async () => {
      let next: FormResult<Field>;
      try {
        next = await action(data);
      } catch (error) {
        next = { message: whyFailed(error, failed) };
      }
      if (next.keep && kept) keepForm(kept, sent);
      startTransition(() => {
        setResult(next);
        if (next.next && !next.fresh) router.push(next.next);
      });
    });
  };
  return { form, result, pending: pending || Boolean(result.fresh), onSubmit };
}
