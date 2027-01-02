/** How many of a long list are shown at first, and how many each press on "show more" adds. */
export const STEP = 10;

/**
 * How many the person sees. It is kept with the page in the history of the browser, so Back from another page shows as
 * many as before, and a page that is opened anew starts at the first ten.
 */
export function shownIn(state: unknown) {
  const shown = (state as { shown?: unknown } | null)?.shown;
  return Number.isInteger(shown) && (shown as number) > STEP ? (shown as number) : STEP;
}
