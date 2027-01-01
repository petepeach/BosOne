import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Court } from "@/lib/courts";
import { distanceKm, distanceText, locate, nearest, NO_DISTANCES, NOT_ALLOWED, NOT_FOUND, noticeFor, ROUGH } from "@/lib/near";

const here = { latitude: 13.75, longitude: 100.5, accuracy: 20 };
let id = 0;
const court = (name: string, latitude: number | null, longitude: number | null = latitude && 100.5): Court => ({
  id: ++id, name, district: "บางนา", address: "test", openingHours: null, price: null, checkedOn: "2026-12-01", latitude, longitude,
});

describe("distance", () => {
  it("is a straight line in kilometres", () => {
    expect(distanceKm({ latitude: 0, longitude: 0 }, { latitude: 1, longitude: 0 })).toBeCloseTo(111.19, 1);
    // Bangkok to Chiang Mai is about 583 km as the crow flies.
    expect(Math.abs(distanceKm({ latitude: 13.7563, longitude: 100.5018 }, { latitude: 18.7883, longitude: 98.9853 }) - 583)).toBeLessThan(3);
    expect(distanceKm(here, here)).toBe(0);
  });

  it.each([[2.4, "2.4"], [2.449, "2.4"], [0, "0.1"], [0.04, "0.1"], [12.96, "13.0"]])("%s km reads %s", (km, text) =>
    expect(distanceText(km)).toBe(`ประมาณ ${text} กม.`),
  );

  it("sorts nearest first and leaves out courts without a position", () => {
    const list = [court("far", 13.9), court("unknown", null), court("near", 13.76), court("middle", 13.8)];
    expect(nearest(list, here).map((c) => c.name)).toEqual(["near", "middle", "far"]);
    expect(list[0].name).toBe("far");
  });
});

describe("message above the courts", () => {
  const found = nearest([court("a", 13.76)], here);
  it("warns only when the position may be more than 1 km off", () => {
    expect(noticeFor(found, here, null)).toBeNull();
    expect(noticeFor(found, { ...here, accuracy: 1000 }, null)).toBeNull();
    expect(noticeFor(found, { ...here, accuracy: 1001 }, null)).toBe(ROUGH);
  });
  it("tells why there are no distances", () => {
    expect(noticeFor([], here, null)).toBe(NO_DISTANCES);
    expect(noticeFor([], null, NOT_FOUND)).toBe(NOT_FOUND);
    expect(noticeFor([], null, null)).toBeNull();
  });
});

describe("asking the browser", () => {
  const getCurrentPosition = vi.fn();
  const browser = (state: string | null, geolocation: object | undefined = { getCurrentPosition }) =>
    vi.stubGlobal("navigator", {
      geolocation,
      permissions: { query: () => (state ? Promise.resolve({ state }) : Promise.reject(new Error("unknown"))) },
    });
  beforeEach(() => {
    vi.useFakeTimers();
    getCurrentPosition.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("gives the position", async () => {
    browser("prompt");
    getCurrentPosition.mockImplementation((ok) => ok({ coords: { ...here, speed: 3 } }));
    expect(await locate()).toEqual({ here });
  });

  it.each([[1, NOT_ALLOWED], [2, NOT_FOUND], [3, NOT_FOUND]])("explains error %s", async (code, problem) => {
    browser(null);
    getCurrentPosition.mockImplementation((_, fail) => fail({ code }));
    expect(await locate()).toEqual({ problem });
  });

  it("works without any support for positions", async () => {
    vi.stubGlobal("navigator", {});
    expect(await locate()).toEqual({ problem: NOT_FOUND });
  });

  it.each([["granted", 10_000], ["prompt", 60_000], [null, 60_000]])(
    "never waits for ever when the browser stays silent: %s", async (state, ms) => {
      browser(state);
      const done = vi.fn();
      locate().then(done);
      await vi.advanceTimersByTimeAsync(ms - 100);
      expect(done).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(200);
      expect(done).toHaveBeenCalledWith({ problem: NOT_FOUND });
      expect(getCurrentPosition.mock.calls[0][2]).toEqual({ timeout: 10_000 });
    },
  );
});
