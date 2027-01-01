import type { Court } from "./courts";

/** Where the person is. It stays in the browser: never send it to the server or save it. */
export type Here = { latitude: number; longitude: number; /** How far off it may be, in metres */ accuracy: number };
export type Answer = { here: Here } | { problem: string };
export type NearCourt = Court & { km: number };

export const NOT_ALLOWED = "เว็บยังใช้ตำแหน่งของคุณไม่ได้ เลือกเขตเพื่อค้นหาแทน หรือเปิดสิทธิ์ตำแหน่งในเบราว์เซอร์";
export const NOT_FOUND = "หาตำแหน่งไม่พบ ลองอีกครั้งหรือเลือกเขต";
export const NO_DISTANCES = "ยังไม่มีสนามที่บอกระยะทางได้ เลือกเขตเพื่อค้นหาแทน";
export const ROUGH = "ตำแหน่งของคุณอาจไม่ตรง ระยะทางจึงอาจคลาดเคลื่อน ลองเลือกเขตแทนได้";
export const STRAIGHT_LINE = "ระยะทางเป็นเส้นตรง ไม่ใช่ระยะขับรถ";

const ROUGH_FROM_METRES = 1000;
const SEARCH_MS = 10_000;
const NO_REPLY_MS = 60_000;

type Point = { latitude: number; longitude: number };

/** Kilometres in a straight line (haversine formula). */
export function distanceKm(a: Point, b: Point) {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export const distanceText = (km: number) => `ประมาณ ${Math.max(km, 0.1).toFixed(1)} กม.`;

const hasPosition = (court: Court): court is Court & Point => court.latitude != null && court.longitude != null;

/** Nearest first. Courts without a position are left out, because their distance is unknown. */
export const nearest = (courts: Court[], here: Point): NearCourt[] =>
  courts
    .filter(hasPosition)
    .map((court) => ({ ...court, km: distanceKm(here, court) }))
    .sort((a, b) => a.km - b.km);

/** The message above the courts, if there is one. */
export function noticeFor(found: NearCourt[], here: Here | null, problem: string | null) {
  if (problem || !here) return problem;
  if (!found.length) return NO_DISTANCES;
  return here.accuracy > ROUGH_FROM_METRES ? ROUGH : null;
}

/** True when the browser may use the position without asking the person. */
export async function isAllowed() {
  try {
    return (await navigator.permissions.query({ name: "geolocation" })).state === "granted";
  } catch {
    return false; // an old browser that cannot tell
  }
}

/** Asks the browser for the position. Always answers, also when the browser never does. */
export function locate(): Promise<Answer> {
  return new Promise((resolve) => {
    let timer: ReturnType<typeof setTimeout>;
    const answer = (result: Answer) => {
      clearTimeout(timer);
      resolve(result);
    };
    const giveUpAfter = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(() => resolve({ problem: NOT_FOUND }), ms);
    };
    if (!navigator.geolocation) return resolve({ problem: NOT_FOUND });
    giveUpAfter(NO_REPLY_MS); // time for the person to answer the browser's question
    let answered = false;
    isAllowed().then((allowed) => allowed && !answered && giveUpAfter(SEARCH_MS));
    navigator.geolocation.getCurrentPosition(
      ({ coords: { latitude, longitude, accuracy } }) => {
        answered = true;
        answer({ here: { latitude, longitude, accuracy } });
      },
      ({ code }) => {
        answered = true;
        answer({ problem: code === 1 ? NOT_ALLOWED : NOT_FOUND });
      },
      { timeout: SEARCH_MS }, // counts from when the person allows it
    );
  });
}
