import { useSyncExternalStore } from "react";

const never = () => () => {};

/** False until the script of the page runs. Until then a press does nothing, so what needs the script is switched off. */
export const useReady = () => useSyncExternalStore(never, () => true, () => false);
