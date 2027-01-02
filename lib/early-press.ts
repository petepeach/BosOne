/**
 * A tiny script at the start of every page. Until the real script of the page runs, a press on a button does nothing,
 * which can take seconds on a slow connection. This remembers the last press on a button marked `data-early`,
 * and `useEarlyPress` carries it out. Plain old JavaScript, because it goes to the browser as it is.
 */
export const REMEMBER_EARLY_PRESS =
  'addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("[data-early]");if(b)window.earlyPress=b},true)';

declare global {
  interface Window {
    earlyPress?: Element;
  }
}
