"use server";

import { revalidatePath } from "next/cache";
import type { FormResult } from "@/app/account-actions";
import { ADMIN_COURTS, readCourtId } from "@/lib/admin-courts";
import { checkCourt, type CourtField } from "@/lib/court-form";
import { parsePriceInput } from "@/lib/court-price";
import { loginPath } from "@/lib/return-to";
import { getCourtToEdit, saveCourt, setCourtHidden } from "@/lib/server/admin-courts";
import { getMember } from "@/lib/server/member";
import { thaiToday } from "@/lib/thai-date";

const SAVE_FAILED = "บันทึกไม่สำเร็จ ลองอีกครั้ง";
// Other open pages of this browser must not show the old details.
const courtsChanged = () => revalidatePath("/", "layout");

export type CourtResult = FormResult<CourtField>;

/** Saves a new court, or the one whose number is in the field "id". */
export async function saveCourtAction(form: FormData): Promise<CourtResult> {
  const text = (name: string) => String(form.get(name) ?? "");
  const id = text("id") ? readCourtId(text("id")) : null;
  const path = `${ADMIN_COURTS}/${id ?? "new"}`;
  try {
    const member = await getMember();
    if (!member) return { next: loginPath(path), keep: true };
    // The page they go to says that they may not open it.
    if (!member.is_admin) return { next: ADMIN_COURTS };
    if (text("id") && !id) return { message: SAVE_FAILED };

    const price = parsePriceInput(text("price"));
    // Read here, not sent by the form, so only a price that is really there can stay in an old form.
    const oldPrice = price.kind === "old" && id ? ((await getCourtToEdit(id))?.price ?? null) : null;
    const { values, errors } = checkCourt(
      {
        name: text("name"), district: text("district"), address: text("address"), phone: text("phone"),
        openingHours: text("openingHours"), price, position: text("position"),
        checkedOn: { day: text("day"), month: text("month"), year: text("year") },
      },
      thaiToday(),
      oldPrice,
    );
    if (Object.keys(errors).length) return { errors };

    const refused = await saveCourt(member.id, id, values, text("sameNameOk") === "yes");
    if (refused === "same_name") return { confirm: `มีสนามชื่อนี้ในเขต${values.district}แล้ว บันทึกต่อไหม?` };
    if (refused === "no_court") return { message: SAVE_FAILED };
    if (!refused) courtsChanged();
    return { next: ADMIN_COURTS };
  } catch (error) {
    console.error("Saving a court failed:", (error as Error).message);
    return { message: SAVE_FAILED };
  }
}

export async function setCourtHiddenAction(courtId: number, hidden: boolean): Promise<{ next?: string; failed?: boolean }> {
  try {
    const member = await getMember();
    if (!member) return { next: loginPath(ADMIN_COURTS) };
    const id = readCourtId(courtId);
    if (!id || typeof hidden !== "boolean") return { failed: true };
    const refused = member.is_admin ? await setCourtHidden(member.id, id, hidden) : "not_admin";
    if (refused === "no_court") return { failed: true };
    // Also when refused: the list then loads again, and says that they may not open it.
    courtsChanged();
    return {};
  } catch (error) {
    console.error("Hiding or showing a court failed:", (error as Error).message);
    return { failed: true };
  }
}
