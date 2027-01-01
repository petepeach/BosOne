// What was typed in the sign up form, never the password, while the person reads the policy or fixes their email.
// It stays in one tab, until someone logs in. The email link often opens another tab, which cannot reach this one,
// so a login also leaves its time behind for all tabs: a draft from before it is not shown again.
const DRAFT = "bos-signup";
const LOGIN_AT = "bos-login-at";
type Draft = Record<string, unknown>;

// Storage can be switched off. Everything works without it.
export function saveDraft(values: Draft) {
  try {
    sessionStorage.setItem(DRAFT, JSON.stringify({ ...values, savedAt: Date.now() }));
  } catch {}
}

export function readDraft(): Draft {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? "{}");
    if ((draft.savedAt ?? 0) > Number(localStorage.getItem(LOGIN_AT) ?? 0)) return draft;
    sessionStorage.removeItem(DRAFT);
  } catch {}
  return {};
}

/** After a login. */
export function forgetDrafts() {
  try {
    sessionStorage.removeItem(DRAFT);
    localStorage.setItem(LOGIN_AT, String(Date.now()));
  } catch {}
}
