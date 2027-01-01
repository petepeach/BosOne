export type SignupField = "username" | "displayName" | "email" | "password";
export type SignupErrors = Partial<Record<SignupField, string>>;

export const USERNAME_RULE = "ใช้ได้เฉพาะ a-z, 0-9 และ _ ยาว 3-20 ตัว";
export const USERNAME_TAKEN = "username นี้มีคนใช้แล้ว";
export const EMAIL_WRONG = "รูปแบบอีเมลไม่ถูกต้อง";
export const NAME_MAX = 30;
export const NAME_FAILED = "บันทึกไม่สำเร็จ ยังไม่มีอะไรเปลี่ยน ลองอีกครั้ง";

// The same shape browsers accept in an email field, with a dot required in the domain.
const EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

/** The name as it is saved, and what is wrong with it. */
export function checkName(input: unknown) {
  const name = typeof input === "string" ? input.replace(/\p{Cc}/gu, "").trim() : "";
  let error: string | undefined;
  // Characters that cannot be seen do not count as a name.
  if (!name.replace(/[\p{C}\p{Z}]/gu, "")) error = "ใส่ชื่อที่แสดง";
  else if ([...name].length > NAME_MAX) error = `ชื่อที่แสดงยาวได้ไม่เกิน ${NAME_MAX} ตัว`;
  return { name, error };
}

/** The email as it is saved, and what is wrong with it. */
export function checkEmail(input: unknown) {
  const email = typeof input === "string" ? input.trim() : "";
  const error = !email ? "ใส่อีเมล" : email.length > 254 || !EMAIL.test(email) ? EMAIL_WRONG : undefined;
  return { email: email.toLowerCase(), error };
}

/** What is wrong with a new password, or nothing. */
export function passwordError(password: string) {
  if (!password) return "ใส่รหัสผ่าน";
  if ([...password].length < 8) return "รหัสผ่านต้องมีอย่างน้อย 8 ตัว";
  // The password store cannot hold more than 72 bytes.
  if (new TextEncoder().encode(password).length > 72) return "รหัสผ่านยาวเกินไป ลองใช้รหัสที่สั้นลง";
}

/** Checks the sign up form. Returns the values as they are saved, or a message for each wrong field. */
export function checkSignup(input: Record<SignupField, unknown>) {
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const username = text(input.username).trim();
  const { name: displayName, error: wrongName } = checkName(input.displayName);
  const { email, error: wrongEmail } = checkEmail(input.email);
  const password = text(input.password);
  const errors: SignupErrors = {};

  if (!username) errors.username = "ใส่ username";
  // Checked before changing to small letters: some foreign letters turn into a-z.
  else if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) errors.username = USERNAME_RULE;

  if (wrongName) errors.displayName = wrongName;

  if (wrongEmail) errors.email = wrongEmail;
  const wrongPassword = passwordError(password);
  if (wrongPassword) errors.password = wrongPassword;

  return {
    values: { username: username.toLowerCase(), displayName, email, password },
    errors,
  };
}

/** mind@example.com becomes m•••@example.com */
export const maskEmail = (email: string) => `${email[0] ?? ""}•••${email.slice(email.lastIndexOf("@"))}`;
