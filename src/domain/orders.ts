import { shortName } from "./fellowships";

export const formDefinitions = {
  wish_fulfillment_staff: {
    label: "八大明王如意棒",
    plainLabel: "八大明王如意棒",
    unitPrice: 2000,
    refundUnit: 800,
    mirokuUnit: 1200,
    reportLabel: "明王如意棒",
  },
  sankai_ryuge_pillar: {
    label: "三會龍華\n之御柱",
    plainLabel: "三會龍華之御柱",
    unitPrice: 500,
    refundUnit: 150,
    mirokuUnit: 350,
    reportLabel: "三會龍華\n之御柱",
  },
  sanki_reiboku: {
    label: "三期滅劫\n之霊木",
    plainLabel: "三期滅劫之霊木",
    unitPrice: 800,
    refundUnit: 100,
    mirokuUnit: 700,
    reportLabel: "三期滅劫\n之霊木",
  },
} as const;

export type FormType = keyof typeof formDefinitions;

export const formTypes = Object.keys(formDefinitions) as FormType[];

/** 一覧・処理状況で並べる順 */
export const displayFormTypes: FormType[] = ["wish_fulfillment_staff", "sanki_reiboku", "sankai_ryuge_pillar"];

export function isFormType(value: unknown): value is FormType {
  return typeof value === "string" && Object.hasOwn(formDefinitions, value);
}

type SerialRange = {
  serial_number_start: number | null;
  serial_number_end: number | null;
};

export function totalQuantity(row: SerialRange): number | null {
  if (row.serial_number_start == null || row.serial_number_end == null) return null;
  return row.serial_number_end - row.serial_number_start + 1;
}

export function totalAmount(row: SerialRange & { form_type: string }): number | null {
  if (!isFormType(row.form_type)) return null;
  const quantity = totalQuantity(row);
  return quantity == null ? null : quantity * formDefinitions[row.form_type].unitPrice;
}

export function serialNumberRangeLabel(row: SerialRange): string | null {
  if (row.serial_number_start == null || row.serial_number_end == null) return null;
  return `${row.serial_number_start}〜${row.serial_number_end}`;
}

export function formLabel(formType: string): string {
  return isFormType(formType) ? formDefinitions[formType].label : formType;
}

export function plainFormLabel(formType: string): string {
  return isFormType(formType) ? formDefinitions[formType].plainLabel : formType;
}

export type OrderRecord = {
  id: number;
  user_id: number;
  fellowship_id: number;
  event_id: number | null;
  form_type: string;
  page_number: number;
  fax_received_on: string | null;
  dedication_on: string | null;
  offerer_name: string | null;
  serial_number_start: number | null;
  serial_number_end: number | null;
  paid: number;
  created_at: string;
  fellowship_code: string;
  fellowship_name: string;
  user_name: string;
  user_email: string;
};

const ORDER_SELECT = `SELECT
    orders.id, orders.user_id, orders.fellowship_id, orders.event_id, orders.form_type,
    orders.page_number, orders.fax_received_on, orders.dedication_on, orders.offerer_name,
    orders.serial_number_start, orders.serial_number_end, orders.paid, orders.created_at,
    fellowships.code AS fellowship_code, fellowships.name AS fellowship_name,
    users.name AS user_name, users.email AS user_email
  FROM orders
  JOIN fellowships ON fellowships.id = orders.fellowship_id
  JOIN users ON users.id = orders.user_id`;

export async function findOrder(db: D1Database, id: number): Promise<OrderRecord | null> {
  return db.prepare(`${ORDER_SELECT} WHERE orders.id = ? LIMIT 1`).bind(id).first<OrderRecord>();
}

/** 並べ替えできる列 (Rails OrdersController#sort_column) */
export const sortColumns = [
  "page_number",
  "offerer_name",
  "fellowship_name",
  "dedication_on",
  "created_at",
  "fax_received_on",
  "form_type",
  "paid",
] as const;

export type SortColumn = (typeof sortColumns)[number];
export type SortDirection = "asc" | "desc";

export type Sort = { column: SortColumn; direction: SortDirection };

export function parseSort(sort: string | undefined, direction: string | undefined): Sort {
  return {
    column: (sortColumns as readonly string[]).includes(sort ?? "") ? (sort as SortColumn) : "page_number",
    direction: direction === "asc" || direction === "desc" ? direction : "desc",
  };
}

/** Rails の ordered_orders。NULL は SQLite と同じく昇順で先頭に来る */
export async function orderedOrders(db: D1Database, sort: Sort): Promise<OrderRecord[]> {
  if (sort.column === "fellowship_name") {
    const { results } = await db.prepare(ORDER_SELECT).all<OrderRecord>();
    return results.sort((left, right) => {
      let comparison = compareText(shortName(left.fellowship_name), shortName(right.fellowship_name));
      if (comparison === 0) comparison = left.page_number - right.page_number;
      return sort.direction === "desc" ? -comparison : comparison;
    });
  }
  // 列名は sortColumns の固定値だけなので埋め込んでよい
  const direction = sort.direction === "asc" ? "ASC" : "DESC";
  const { results } = await db.prepare(
    `${ORDER_SELECT} ORDER BY orders.${sort.column} ${direction}, orders.id ${direction}`,
  ).all<OrderRecord>();
  return results;
}

function compareText(left: string, right: string): number {
  // Ruby の String#<=> と同じくコードポイント順
  if (left === right) return 0;
  return left < right ? -1 : 1;
}

/** 番号の抜けを "3"、"5〜7" の形で返す (Rails missing_ranges_for_numbers) */
export function missingRanges(numbers: number[]): string[] {
  const sorted = [...new Set(numbers)].sort((a, b) => a - b);
  if (sorted.length < 2) return [];
  const present = new Set(sorted);
  const ranges: string[] = [];
  let rangeStart: number | null = null;
  let previous: number | null = null;
  for (let number = sorted[0]; number <= sorted[sorted.length - 1]; number++) {
    if (present.has(number)) continue;
    if (rangeStart == null) {
      rangeStart = number;
    } else if (number !== previous! + 1) {
      ranges.push(formatRange(rangeStart, previous!));
      rangeStart = number;
    }
    previous = number;
  }
  if (rangeStart != null) ranges.push(formatRange(rangeStart, previous!));
  return ranges;
}

function formatRange(start: number, end: number): string {
  return start === end ? String(start) : `${start}〜${end}`;
}

export function missingPageNumberRanges(orders: OrderRecord[]): string[] {
  return missingRanges(orders.map((order) => order.page_number));
}

export function missingSerialNumberRanges(orders: OrderRecord[]): string[] {
  const numbers: number[] = [];
  for (const order of orders) {
    if (order.serial_number_start == null || order.serial_number_end == null) continue;
    for (let number = order.serial_number_start; number <= order.serial_number_end; number++) numbers.push(number);
  }
  return missingRanges(numbers);
}

export type OrderInput = {
  pageNumber: number | null;
  pageNumberRaw: string;
  formType: string;
  fellowshipId: number | null;
  fellowshipQuery: string;
  faxReceivedOn: string | null;
  dedicationOn: string | null;
  offererName: string | null;
  serialNumberStart: number | null;
  serialNumberStartRaw: string;
  serialNumberEnd: number | null;
  serialNumberEndRaw: string;
  paid: boolean;
};

/** Rails Order のバリデーション。メッセージは ja.yml の full_messages と同じ */
export async function validateOrder(
  db: D1Database,
  input: OrderInput,
  currentOrderId: number | null,
): Promise<string[]> {
  const errors: string[] = [];

  if (input.pageNumberRaw.trim() === "") {
    errors.push("ページ番号は数値で入力してください");
  } else if (input.pageNumber == null) {
    errors.push(/^-?\d+\.\d+$/.test(input.pageNumberRaw.trim())
      ? "ページ番号は整数で入力してください"
      : "ページ番号は数値で入力してください");
  } else if (input.pageNumber <= 0) {
    errors.push("ページ番号は0より大きい値にしてください");
  }

  if (!isFormType(input.formType)) errors.push("種類は一覧にありません");
  if (input.fellowshipId == null) errors.push("伝道会を選択してください");

  if (input.serialNumberStartRaw.trim() !== "" && input.serialNumberStart == null) {
    errors.push("通し番号(開始)は整数で入力してください");
  }
  if (input.serialNumberEndRaw.trim() !== "" && input.serialNumberEnd == null) {
    errors.push("通し番号(終了)は整数で入力してください");
  }

  if (
    input.serialNumberStart != null
    && input.serialNumberEnd != null
    && input.serialNumberEnd < input.serialNumberStart
  ) {
    errors.push("通し番号(終了)は通し番号(開始)以上にしてください");
  }

  if (isFormType(input.formType) && input.serialNumberStart != null && input.serialNumberEnd != null) {
    const overlap = await db.prepare(
      `SELECT id FROM orders
       WHERE form_type = ? AND serial_number_start <= ? AND serial_number_end >= ?
         AND (? IS NULL OR id != ?)
       LIMIT 1`,
    )
      .bind(input.formType, input.serialNumberEnd, input.serialNumberStart, currentOrderId, currentOrderId)
      .first();
    if (overlap) errors.push("通し番号は同じ申込書種類ですでに使われています。");
  }

  if (input.pageNumber != null && input.formType) {
    const duplicate = await db.prepare(
      `SELECT id FROM orders WHERE form_type = ? AND page_number = ? AND (? IS NULL OR id != ?) LIMIT 1`,
    )
      .bind(input.formType, input.pageNumber, currentOrderId, currentOrderId)
      .first();
    if (duplicate) errors.push("ページ番号は同じ申込書種類ですでに使われています");
  }

  return errors;
}
