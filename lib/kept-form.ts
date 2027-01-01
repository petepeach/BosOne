// Holds a form while its owner logs in again. It stays in this tab, is used once, and never has a password.
const PREFIX = "bos-form:";
type Input = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const canKeep = (input: Element): input is Input =>
  input.matches("input[name]:not([type=password], [type=hidden], [type=file], [type=checkbox], [type=radio]), textarea[name], select[name]");
const inputs = (form: HTMLFormElement) => [...form.elements].filter(canKeep);

export function keepForm(key: string, form: HTMLFormElement) {
  try {
    sessionStorage.setItem(PREFIX + key, JSON.stringify(inputs(form).map((input) => [input.name, input.value])));
  } catch {
    // Storage can be switched off. The form works without it.
  }
}

export function restoreForm(key: string, form: HTMLFormElement) {
  try {
    const kept = JSON.parse(sessionStorage.getItem(PREFIX + key) ?? "[]");
    sessionStorage.removeItem(PREFIX + key);
    const values = new Map<string, string>(kept);
    for (const input of inputs(form)) input.value = values.get(input.name) ?? input.value;
  } catch {}
}
