export function escapeHtml(value: unknown): string {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export const escapeAttr = escapeHtml;

/** 改行を <br> にして表示する (Rails の label.html_safe 相当。値はエスケープする) */
export function multiline(value: string): string {
  return escapeHtml(value).replaceAll("\n", "<br>");
}

/** Rails の number_with_delimiter */
export function delimited(value: number): string {
  return Math.trunc(value).toLocaleString("en-US");
}

/** Rails の number_to_currency(value, unit: "¥", precision: 0) */
export function yen(value: number | null | undefined): string {
  const amount = Math.trunc(value ?? 0);
  return amount < 0 ? `-¥${delimited(-amount)}` : `¥${delimited(amount)}`;
}

/** 空なら空文字。帳票の「値がない欄」用 */
export function amountOrBlank(value: number | null | undefined): string {
  return value == null ? "" : delimited(value);
}

/** Rails の l(date) (ja: "%m/%d") */
export function shortDate(value: string | null | undefined): string {
  const match = value?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return match ? `${match[2]}/${match[3]}` : "-";
}

/** created_at (UTC の ISO 文字列) を JST の日付にして l(date) で表示する */
export function shortDateFromTimestamp(value: string | null | undefined): string {
  if (!value) return "-";
  const date = new Date(value.includes("T") || value.endsWith("Z") ? value : `${value.replace(" ", "T")}Z`);
  if (Number.isNaN(date.getTime())) return shortDate(value);
  return shortDate(date.toLocaleDateString("en-CA", { timeZone: "Asia/Tokyo" }));
}

export function today(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tokyo" });
}

/** YYYYMMDD (JST)。ダウンロードのファイル名用 */
export function todayCompact(): string {
  return today().replaceAll("-", "");
}

export function parseInteger(value: unknown): number | null {
  const text = String(value ?? "").trim();
  if (!/^-?\d+$/.test(text)) return null;
  const number = Number.parseInt(text, 10);
  return Number.isSafeInteger(number) ? number : null;
}

/** Rails の value.to_i を 0 以上に丸めたもの ([value.to_i, 0].max) */
export function nonNegativeInteger(value: unknown): number {
  const match = String(value ?? "").trim().match(/^[+-]?\d+/);
  const number = match ? Number.parseInt(match[0], 10) : 0;
  return Number.isSafeInteger(number) && number > 0 ? number : 0;
}

export function isBlank(value: unknown): boolean {
  return value == null || String(value).trim() === "";
}

export function cleanString(value: unknown): string | null {
  const text = String(value ?? "").trim();
  return text.length > 0 ? text : null;
}

export function cleanDate(value: unknown): string | null {
  const text = String(value ?? "").trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : null;
}

export function escapeLike(value: string): string {
  return value.replace(/[\\%_]/g, (match) => `\\${match}`);
}

export function nowIso(): string {
  return new Date().toISOString();
}

/** 全角数字にする (Rails の pdf_count) */
export function fullWidthDigits(value: number): string {
  return String(Math.trunc(value)).replace(/[0-9]/g, (digit) => String.fromCharCode(digit.charCodeAt(0) + 0xfee0));
}
