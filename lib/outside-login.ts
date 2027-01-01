/** The other ways to log in, in the order of their buttons. */
export const WAYS = { line: "LINE", google: "Google", facebook: "Facebook" } as const;
export type Way = keyof typeof WAYS;

export const isWay = (value: unknown): value is Way => typeof value === "string" && Object.hasOwn(WAYS, value);

/** The browser inside the LINE app. Google refuses to log anyone in there, and Facebook advises against it. */
export const inLineApp = (userAgent: string | null) => /\bLine\/\d/i.test(userAgent ?? "");

/** The ways that are switched on with the setting LOGIN_WITH, for example "line,google,facebook". */
export const waysFrom = (setting = "") => {
  const on = setting.split(",").map((way) => way.trim());
  return (Object.keys(WAYS) as Way[]).filter((way) => on.includes(way));
};
