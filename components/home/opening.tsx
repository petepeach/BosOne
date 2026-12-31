"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { DISTRICTS } from "@/lib/districts";
import { scene } from "./scene";

// Where the circle starts in each drawing: its centre, the drawing's size and the radius.
const PHONE = { x: 490, y: 1100, width: 800, height: 1500, radius: 242 };
const COMPUTER = { x: 1180, y: 690, width: 1600, height: 900, radius: 250 };
const PHONE_QUERY = "(max-width: 820px)";

/** The circle of colour grows with the scroll, until the whole pencil drawing has colour. */
function paint(hero: HTMLElement, stage: HTMLElement) {
  const { clientWidth: width, clientHeight: height } = stage;
  const art = window.matchMedia(PHONE_QUERY).matches ? PHONE : COMPUTER;
  const scrolled = -hero.getBoundingClientRect().top / Math.max(1, hero.offsetHeight - height);
  const step = Math.min(1, Math.max(0, scrolled) / 0.86);
  const scale = Math.max(width / art.width, height / art.height);
  const x = width / 2 + (art.x - art.width / 2) * scale;
  const y = height - (art.height - art.y) * scale;
  const whole = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 8;
  const start = art.radius * scale;
  stage.style.setProperty("--x", `${x}px`);
  stage.style.setProperty("--y", `${y}px`);
  stage.style.setProperty("--r", `${start + (whole - start) * step * step * (3 - 2 * step)}px`);
  stage.dataset.moved = String(scrolled > 0.04);
  stage.dataset.done = String(step > 0.97);
}

// Both drawings are in the page and CSS shows the one that fits, so nothing jumps while loading.
function Scenes() {
  return [true, false].map((phone) => (
    <div
      key={String(phone)}
      className={phone ? "scene-box for-phone" : "scene-box for-computer"}
      dangerouslySetInnerHTML={{ __html: scene(phone) }}
    />
  ));
}

function PauseButton({ still, onPress }: { still: boolean; onPress: () => void }) {
  return (
    <button
      type="button"
      className="pause glass"
      aria-label={still ? "เล่นภาพเคลื่อนไหว" : "หยุดภาพเคลื่อนไหว"}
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
  const toggle = () => setStill(!still);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        if (hero.current && stage.current) paint(hero.current, stage.current);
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

  const goDown = () => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.getElementById("districts")?.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  };

  return (
    <div className={still ? "still" : undefined}>
      <svg width="0" height="0" className="rough-filter" aria-hidden="true">
        <filter id="rough" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="2" seed="4" />
          <feDisplacementMap in="SourceGraphic" scale="3" />
        </filter>
      </svg>
      <section ref={hero} className="hero">
        <div ref={stage} className="stage">
          <div className="layer pencil">
            <Scenes />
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
          <button type="button" className="more button" onClick={goDown}>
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
