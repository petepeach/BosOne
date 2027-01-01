// Holds a form while its owner logs in again. It stays in this tab, is used once, and never has a password.
// Another person can log in in the same tab, so it is given back to its owner only.
const PREFIX = "bos-form:";

/** `owner` is the id of the member who opened the page. When the form is kept, their login has already ended. */
export type Kept = { name: string; owner: string };

export function keep({ name, owner }: Kept, value: unknown) {
  try {
    sessionStorage.setItem(PREFIX + name, JSON.stringify({ owner, value }));
  } catch {
    // Storage can be switched off. The form works without it.
  }
}

/** What was kept for this member, or nothing. It is gone afterwards, also when it belongs to someone else. */
export function takeKept<Value>({ name, owner }: Kept): Value | undefined {
  try {
    const kept = JSON.parse(sessionStorage.getItem(PREFIX + name) ?? "null");
    sessionStorage.removeItem(PREFIX + name);
    return kept?.owner === owner ? kept.value : undefined;
  } catch {}
}

type Input = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const canKeep = (input: Element): input is Input =>
  input.matches("input[name]:not([type=password], [type=hidden], [type=file], [type=checkbox], [type=radio]), textarea[name], select[name]");
const inputs = (form: HTMLFormElement) => [...form.elements].filter(canKeep);

export const keepForm = (kept: Kept, form: HTMLFormElement) =>
  keep(kept, inputs(form).map((input) => [input.name, input.value]));

export function restoreForm(kept: Kept, form: HTMLFormElement) {
  const values = new Map(takeKept<[string, string][]>(kept));
  for (const input of inputs(form)) input.value = values.get(input.name) ?? input.value;
}
