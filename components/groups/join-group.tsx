"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, useTransition } from "react";
import type { JoinResult } from "@/app/group-actions";
import { Note } from "@/components/account-page";
import { FailedNote, whyFailed } from "@/components/failed-note";
import { Icon } from "@/components/icons";
import { PeriodRow } from "@/components/groups/period-row";
import type { PeriodView } from "@/lib/group-view";
import { chosenInAddress, choices, GROUP_CANCELLED, GROUP_STARTED, JOIN_FAILED, LEAVE_FAILED, periodText, removedText } from "@/lib/join-rules";
import { SITE_UPDATED } from "@/lib/messages";

const never = () => () => {};
const SAVING = "กำลังบันทึก";

type Props = {
  groupId: string;
  periods: PeriodView[];
  /** Ids of the periods this person is in, also cancelled ones */
  mine: string[];
  /** Ids of the periods the organizer took this person out of */
  removedFrom: string[];
  /** The organizer gets the button to their own page instead */
  organizer: boolean;
  /** Ids chosen before logging in */
  start: string[];
  join: (groupId: string, periodIds: string[], chosen: string) => Promise<JoinResult>;
  leave: (groupId: string, periodId: string | null) => Promise<JoinResult>;
};

/** The periods of a group, with what this person can do: choose and join, leave, or read why not. */
export function JoinGroup({ groupId, periods, mine: everyMine, removedFrom, organizer, start, join, leave }: Props) {
  const router = useRouter();
  // Presses before the page's script runs would be lost
  const ready = useSyncExternalStore(never, () => true, () => false);
  const [ticked, setTicked] = useState(start);
  const [message, setMessage] = useState<string>();
  /** What "leave" asks about: one period, or null for all */
  const [asking, setAsking] = useState<PeriodView | null>(null);
  const [pending, startTransition] = useTransition();
  const dialog = useRef<HTMLDialogElement>(null);
  const news = useRef<HTMLDivElement>(null);
  const title = useRef<HTMLHeadingElement>(null);

  const mine = everyMine.filter((id) => periods.some((p) => p.id === id && p.state !== "cancelled"));
  const several = periods.length > 1;
  const { open, leave: canLeave, offer } = choices({ periods }, mine, removedFrom.length > 0);
  const chosen = open.filter((p) => ticked.includes(p.id)); // without what filled up or started meanwhile
  const closed = offer === "cancelled" || offer === "started"; // these reasons count before the others
  const removed = removedFrom.length > 0 && !closed;
  const inGroup = mine.length > 0 && (organizer || !closed);

  // The choice came with the address. Without it there, a reload or a shared address starts with nothing chosen.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has("join")) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  // The page must be loaded again after an update of the site, so the choice goes into the address, like for logging in.
  const choice = message === SITE_UPDATED && several ? chosenInAddress(chosen) : undefined;
  useEffect(() => {
    if (choice !== undefined) window.history.replaceState(null, "", window.location.pathname + (choice && `?join=${choice}`));
  }, [choice]);

  // The button that was pressed is gone after joining or leaving, so the keyboard and screen readers go on at the news.
  const places = mine.join();
  const before = useRef(places);
  useEffect(() => {
    if (before.current === places) return;
    before.current = places;
    (news.current ?? title.current)?.focus();
  }, [places]);
  useEffect(() => {
    if (message) document.querySelector(".group-join [role=alert]")?.scrollIntoView({ block: "nearest" });
  }, [message]);

  const send = (action: () => Promise<JoinResult>, failed: string) => {
    if (pending) return;
    setMessage(undefined);
    startTransition(async () => {
      let result: JoinResult;
      try {
        result = await action();
      } catch (error) {
        result = { message: whyFailed(error, failed) };
      }
      startTransition(() => {
        dialog.current?.close();
        setMessage(result.message);
        if (result.next) (result.gone ? router.replace : router.push)(result.next);
      });
    });
  };
  const onJoin = () => {
    if (several && !chosen.length) return;
    send(
      () => join(groupId, (several ? chosen : open).map((p) => p.id), several ? chosenInAddress(chosen) : ""),
      JOIN_FAILED,
    );
  };
  const ask = (button: HTMLButtonElement, period: PeriodView | null) => {
    button.focus(); // Safari does not do this on a press, and closing the question returns to it
    setAsking(period);
    dialog.current?.showModal();
  };

  const wantsPeriod = several && asking;
  const stays = wantsPeriod ? periods.filter((p) => mine.includes(p.id) && p.id !== asking.id) : [];
  const question = wantsPeriod ? `ออกจากช่วง ${asking.time} น.?` : several ? "ออกจากทุกช่วง?" : "ยกเลิกการเข้าร่วม?";
  const yes = wantsPeriod ? "ออกจากช่วงนี้" : several ? "ออกจากทุกช่วง" : "ยกเลิกการเข้าร่วม";
  const choosing = several && !organizer && offer === "join" && !mine.length;
  return (
    <>
      {inGroup && (
        <div ref={news} tabIndex={-1} className="note good">
          <Icon name="check" />
          <span>{several ? `คุณอยู่ในก๊วนนี้แล้ว ${mine.length} ช่วง` : "คุณอยู่ในก๊วนนี้แล้ว"}</span>
        </div>
      )}
      {removed && <Note plain>{removedText(periods.filter((p) => removedFrom.includes(p.id)), several)}</Note>}
      <section className="card group-join">
        <h2 ref={title} tabIndex={-1}>{choosing ? "เลือกช่วงที่จะไป" : several ? "ช่วงเวลา" : "เวลาและที่ว่าง"}</h2>
        {choosing && open.length > 1 && <p className="join-hint">เลือกได้มากกว่า 1 ช่วง</p>}
        <ul className="group-periods">
          {periods.map((period) => {
            const row = <PeriodRow period={period} text={periodText(period, several)} />;
            const canChoose = several && !organizer && open.includes(period);
            return (
              <li key={period.id} className={period.state === "cancelled" ? "full" : undefined}>
                {canChoose ? (
                  <label className="choose">
                    <input
                      type="checkbox"
                      disabled={!ready || pending}
                      checked={ticked.includes(period.id)}
                      onChange={({ target }) =>
                        setTicked(target.checked ? [...ticked, period.id] : ticked.filter((id) => id !== period.id))
                      }
                    />
                    {row}
                  </label>
                ) : (
                  row
                )}
                {several && mine.includes(period.id) && (
                  <div className="in-period">
                    <p>
                      <Icon name="check" />
                      อยู่ในช่วงนี้
                    </p>
                    {!organizer && canLeave.includes(period) && (
                      <button
                        type="button"
                        className="button"
                        aria-label={`ออกจากช่วงนี้ ${period.time} น.`}
                        disabled={!ready}
                        aria-disabled={pending}
                        onClick={(event) => !pending && ask(event.currentTarget, period)}
                      >
                        ออกจากช่วงนี้
                      </button>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
        {message && offer !== "cancelled" && !(offer === "started" && message === GROUP_STARTED) && !removed && <FailedNote>{message}</FailedNote>}
        {offer === "cancelled" && <Note plain>{GROUP_CANCELLED}</Note>}
        {organizer ? (
          <Link href={`/groups/${groupId}/manage`} prefetch={false} className="button primary">
            จัดการก๊วน
          </Link>
        ) : offer === "cancelled" ? null : offer === "started" ? (
          <Note plain>{GROUP_STARTED}</Note>
        ) : offer === "leave" ? (
          <button
            type="button"
            className="button danger"
            disabled={!ready}
            aria-disabled={pending}
            onClick={(event) => !pending && ask(event.currentTarget, null)}
          >
            {several ? "ออกจากทุกช่วง" : "ยกเลิกการเข้าร่วม"}
          </button>
        ) : (
          offer && offer !== "removed" && (
            // On a phone it stays in sight, in the place of the menu, until the person is in the group
            <div className={mine.length ? "join-more" : "join-bar"}>
              {offer === "full" ? (
                <button type="button" className="button off" disabled>
                  ก๊วนเต็มแล้ว
                </button>
              ) : several && !chosen.length ? (
                <button type="button" className="button off" disabled>
                  เลือกช่วงที่จะไป
                </button>
              ) : (
                <button type="button" className="button primary" disabled={!ready} aria-disabled={pending} onClick={onJoin}>
                  {pending ? SAVING : several ? `เข้าร่วม ${chosen.length} ช่วง` : "เข้าร่วมก๊วน"}
                </button>
              )}
            </div>
          )
        )}
      </section>

      {/* A press on the dark area around the question lands on the dialog itself. */}
      <dialog
        ref={dialog}
        className="confirm"
        aria-labelledby="leave-title"
        aria-describedby={stays.length ? "leave-detail" : undefined}
        onCancel={(event) => pending && event.preventDefault()}
        onClick={(event) => event.target === event.currentTarget && !pending && event.currentTarget.close()}
      >
        <div>
          <h2 id="leave-title">{question}</h2>
          {stays.length > 0 && <p id="leave-detail">คุณยังอยู่ในช่วง {stays.map((p) => `${p.time} น.`).join(" และ ")}</p>}
          <div className="confirm-buttons">
            <button
              type="button"
              className="button danger"
              aria-disabled={pending}
              onClick={() => send(() => leave(groupId, several ? (asking?.id ?? null) : periods[0].id), LEAVE_FAILED)}
            >
              {pending ? SAVING : yes}
            </button>
            <button type="button" className="button" aria-disabled={pending} onClick={() => !pending && dialog.current?.close()}>
              {several ? "ไม่ออก" : "ไม่ยกเลิก"}
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
