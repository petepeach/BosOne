/** The part of the home page with courts. The button at the top of the page goes there. */
export const COURTS_ID = "home-courts";
export const COURTS_TITLE_ID = "home-courts-title";
export const focusCourtsTitle = () => document.getElementById(COURTS_TITLE_ID)?.focus({ preventScroll: true });
