"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { NearButton, useSharedNear } from "@/components/near";
import { useReady } from "@/components/use-ready";
import { DISTRICTS } from "@/lib/districts";
import { COURTS_ID, focusCourtsTitle } from "./courts-section";
import tallPhone from "./lines/tall-phone.svg";
import tallTablet from "./lines/tall-tablet.svg";
import wideLow from "./lines/wide-low.svg";
import wide from "./lines/wide.svg";
import { scene, SPARE } from "./scene";

// Where the circle starts in each drawing: its centre, the drawing's size and the radius.
const TALL = { x: 490, y: 1100, width: 800, height: 1500, radius: 242 };
const WIDE = { x: 1180, y: 690, width: 1600, height: 900, radius: 250 };
const WIDE_QUERY = "(min-aspect-ratio: 4/5)"; // the same as in home.css
const MOVED = 0.04; // after this part of the scroll the button down goes away
const COMPUTER = 1024; // from this width a new height is a new window size, not the bars of a phone

type Place = { art: typeof TALL; width: number; tall: number; scale: number; x: number; y: number; start: number; whole: number; travel: number };

/** Where everything is on this screen. Only a new screen size changes it, not the scroll. */
function measure(hero: HTMLElement, stage: HTMLElement, last?: Place) {
  const width = stage.clientWidth;
  const height = parseFloat(getComputedStyle(stage).minHeight) || stage.clientHeight; // the screen while the bars of a phone's browser show
  const art = window.matchMedia(WIDE_QUERY).matches ? WIDE : TALL;
  // The same width with a little more or less height: the bars of a phone's browser came or went, so nothing may move.
  const sameScreen = last && last.art === art && last.width === width && width < COMPUTER;
  // Only when the bars come for the first time, at the top of the page, everything moves up once: the button down would be on the panda.
  const buttonOnPanda = last && height < last.tall && -hero.getBoundingClientRect().top <= MOVED * last.travel;
  if (sameScreen && !buttonOnPanda && Math.abs(height - last.tall) <= SPARE * last.scale) return last;
  const scale = Math.max(width / art.width, height / art.height);
  const middle = (width - art.width * scale) / 2;
  // The panda is on the right of the wide drawing. A narrow window shows more of that side, up to 1440.
  const left = art === WIDE ? Math.min(middle, width - 1440 * scale) : middle;
  const x = left + art.x * scale;
  const y = height - (art.height - art.y) * scale;
  const whole = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 8;
  hero.style.setProperty("--tall", `${height}px`);
  // home.css has the same sums, and only a scrollbar makes them differ. Setting them without need makes work for the browser.
  const now = getComputedStyle(stage);
  for (const [name, value] of [["--x", x], ["--y", y]] as const) {
    const off = Math.abs(parseFloat(now.getPropertyValue(name)) - value);
    if (!(off < 0.5)) stage.style.setProperty(name, `${value}px`); // also when an old browser cannot tell
  }
  return { art, width, tall: height, scale, x, y, start: art.radius * scale, whole, travel: Math.max(1, hero.offsetHeight - stage.clientHeight) };
}

/**
 * The circle of colour grows with the scroll, until the whole pencil drawing has colour.
 * It sets the size on the two parts that change. A CSS variable on the stage would make Safari redo the styles of the whole drawing.
 */
function paint(hero: HTMLElement, stage: HTMLElement, { x, y, start, whole, travel }: Place) {
  const scrolled = -hero.getBoundingClientRect().top / travel;
  const step = Math.min(1, Math.max(0, scrolled) / 0.86);
  const r = start + (whole - start) * step * step * (3 - 2 * step);
  stage.querySelector<HTMLElement>(".layer.colour")!.style.clipPath = `circle(${r}px at ${x}px ${y}px)`;
  const ring = stage.querySelector<HTMLElement>(".ring")!;
  ring.style.width = ring.style.height = `${r * 2}px`;
  stage.dataset.moved = String(scrolled > MOVED);
  stage.dataset.done = String(step > 0.97);
}

// Both drawings are in the page and CSS shows the one that fits the shape of the screen, so nothing jumps while loading.
function Scenes() {
  return [true, false].map((tall) => (
    <div
      key={String(tall)}
      className={tall ? "scene-box tall" : "scene-box wide"}
      dangerouslySetInnerHTML={{ __html: scene(tall) }}
    />
  ));
}

/**
 * The same drawing as pencil lines. They are pictures from scripts/draw-pencil.mjs, with the wobble already in the lines.
 * The wobble has the same size on every screen, so a small and a large screen have their own picture. The shapes are the same as in home.css.
 */
function Lines() {
  return (
    <picture className="lines">
      <source media="(min-aspect-ratio: 5/4) and (max-height: 620px)" srcSet={wideLow.src} />
      <source media={WIDE_QUERY} srcSet={wide.src} />
      <source media="(min-width: 600px)" srcSet={tallTablet.src} />
      <img src={tallPhone.src} alt="" fetchPriority="high" />
    </picture>
  );
}

function PauseButton({ still, onPress }: { still: boolean; onPress: () => void }) {
  const ready = useReady();
  return (
    <button
      type="button"
      className="pause glass"
      aria-label={still ? "เล่นภาพเคลื่อนไหว" : "หยุดภาพเคลื่อนไหว"}
      disabled={!ready}
      onClick={onPress}
    >
      <Icon name={still ? "play" : "pause"} />
    </button>
  );
}

/** Top of the home page: the panda drawing and the moving row of districts. One button stops both. */
export function Opening() {
  const hero = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [still, setStill] = useState(false);
  const ready = useReady();
  const near = useSharedNear();
  const router = useRouter();
  const toggle = () => setStill(!still);

  useEffect(() => {
    let frame = 0;
    let place: Place | undefined;
    const update = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        if (!hero.current || !stage.current) return;
        place = measure(hero.current, stage.current, place);
        paint(hero.current, stage.current, place);
      });
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, []);

  const goTo = (section: Element | null) => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    section?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  };
  const showNear = async () => {
    const section = document.getElementById(COURTS_ID);
    if (!section) return router.push("/courts"); // no courts yet, and that page says so
    goTo(section);
    if (await near.find()) focusCourtsTitle();
  };

  return (
    <div className={still ? "still" : undefined}>
      <section ref={hero} className="hero">
        <div ref={stage} className="stage">
          <div className="layer pencil">
            <Lines />
            <h1 className="slogan">
              <span>ค้นหาสนาม</span>
              <span>แบดมินตัน</span>
            </h1>
          </div>
          <div className="layer colour" aria-hidden="true">
            <Scenes />
            <p className="slogan">
              <span>นัดเวลา</span>
              <span>แล้วลงสนาม</span>
            </p>
          </div>
          <div className="ring" />
          <div className="stage-buttons">
            <NearButton primary label="สนามใกล้ฉัน" finding={near.finding} onPress={showNear} />
            <Link href="/groups" className="button">
              ดูก๊วน
            </Link>
          </div>
          <button type="button" className="more button" disabled={!ready} onClick={() => goTo(document.getElementById("districts"))}>
            เลื่อนลง
            <Icon name="down" />
          </button>
          <PauseButton still={still} onPress={toggle} />
        </div>
      </section>

      <section id="districts" className="districts">
        <div className="wrap">
          <h2>
            ค้นหาได้ครบ <span className="keep">50 เขต</span>ในกรุงเทพฯ
          </h2>
          <PauseButton still={still} onPress={toggle} />
        </div>
        <div className="belt">
          {/* The second copy only makes the loop seamless. Keyboards and screen readers skip it. */}
          <div>
            {[false, true].map((copy) =>
              DISTRICTS.map((name) => (
                <Link
                  key={name + copy}
                  href={`/courts?district=${encodeURIComponent(name)}`}
                  prefetch={false}
                  aria-hidden={copy || undefined}
                  tabIndex={copy ? -1 : undefined}
                >
                  {name}
                </Link>
              )),
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
