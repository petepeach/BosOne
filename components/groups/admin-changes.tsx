import { Note } from "@/components/account-page";
import { CHANGES_FAILED, CHANGES_TITLE, changesIntro, changeText, NO_CHANGES, type AdminChange } from "@/lib/admin-changes";
import { DELETED_PERSON } from "@/lib/delete-account";
import { formatThaiDate, formatThaiTime } from "@/lib/thai-date";
import "./admin-changes.css";

/** Only for an Admin: what Admins changed in this group. `changes` is null when it could not be read. */
export function AdminChanges({ changes, managedFor }: { changes: AdminChange[] | null; managedFor: string | null }) {
  return (
    <section className="card admin-changes">
      <h2>{CHANGES_TITLE}</h2>
      <p>{changesIntro(managedFor)}</p>
      {changes === null ? (
        <Note>{CHANGES_FAILED}</Note>
      ) : changes.length === 0 ? (
        <p>{NO_CHANGES}</p>
      ) : (
        <ul>
          {changes.map((change, i) => (
            <li key={i}>
              <b>{changeText(change)}</b>
              <span>
                {change.admin ?? DELETED_PERSON} · <time dateTime={change.at} className="keep">{formatThaiDate(change.at)} {formatThaiTime(change.at)} น.</time>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
