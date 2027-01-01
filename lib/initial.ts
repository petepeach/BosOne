/** The letter that stands for a name. Thai vowels written in front are skipped: "เมย์" gives "ม". */
export const initial = (name: string) =>
  name.match(/(?![เแโใไ])[\p{L}\p{N}]/u)?.[0].toUpperCase() ?? [...name.trim()][0] ?? "";
