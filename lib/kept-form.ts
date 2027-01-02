// Holds a form while its owner logs in again, or while the page is loaded again after an update of the site.
// It stays in this tab, is used once, and never has a password.
// Another person can log in in the same tab, so it is given back to its owner only.
const PREFIX = "bos-form:";

/** Loading a page again takes seconds. Later, what was typed can be out of date, or someone else's. */
const RELOAD_MS = 60_000;

/**
 * `owner` is the id of the member who opened the page. When the form is kept, their login may have ended.
 * It is left out on pages for guests.
 */
export type Kept = { name: string; owner?: string };
/** Kept for loading the page again: given back for one minute only. */
type Use = { reload?: boolean };

export function keep({ name, owner }: Kept, value: unknown, { reload }: Use = {}) {
  try {
    sessionStorage.setItem(PREFIX + name, JSON.stringify({ owner, value, until: reload && Date.now() + RELOAD_MS }));
  } catch {
    // Storage can be switched off. The form works without it.
  }
}

/** What was kept for this member, or nothing. It is gone afterwards, also when it belongs to someone else. */
export function takeKept<Value>({ name, owner }: Kept): Value | undefined {
  try {
    const kept = JSON.parse(sessionStorage.getItem(PREFIX + name) ?? "null");
    sessionStorage.removeItem(PREFIX + name);
    return kept?.owner === owner && !(kept.until < Date.now()) ? kept.value : undefined;
  } catch {}
}

// "Show password" turns a password field into a text field, so its type alone says too little.
const SECRET = "[type=password], [name*=password i], [autocomplete*=password i]";
type Input = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const canKeep = (input: Element): input is Input =>
  input.matches(`input[name]:not(${SECRET}, [type=hidden], [type=file], [type=checkbox], [type=radio]), textarea[name], select[name]`);
const inputs = (form: HTMLFormElement) => [...form.elements].filter(canKeep);

export const keepForm = (kept: Kept, form: HTMLFormElement, use?: Use) =>
  keep(kept, inputs(form).map((input) => [input.name, input.value]), use);

export function restoreForm(kept: Kept, form: HTMLFormElement) {
  const values = new Map(takeKept<[string, string][]>(kept));
  for (const input of inputs(form)) input.value = values.get(input.name) ?? input.value;
}
