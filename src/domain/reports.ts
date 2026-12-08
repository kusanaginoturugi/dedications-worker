import { nowIso } from "../lib/format";
import type { FormType } from "./orders";
import { totalQuantity } from "./orders";

/** Rails ReportsController::PRE_EVENT_ITEMS */
export const PRE_EVENT_ITEMS = [
  { label: "弥勒収円\n大護摩板", plainLabel: "弥勒収円大護摩板", unitPrice: 4000, refundUnit: 2000, mirokuUnit: 2000 },
  { label: "各種平定\n之御柱", plainLabel: "各種平定之御柱", unitPrice: 2000, refundUnit: 300, mirokuUnit: 1700 },
  { label: "三期滅劫\n之霊木", plainLabel: "三期滅劫之霊木", unitPrice: 800, refundUnit: 100, mirokuUnit: 700 },
  { label: "三會龍華\n之御柱", plainLabel: "三會龍華之御柱", unitPrice: 500, refundUnit: 150, mirokuUnit: 350 },
  { label: "その他のハッピーポール", plainLabel: "その他のハッピーポール", unitPrice: 500, refundUnit: 150, mirokuUnit: 350 },
  { label: "灶君護摩木・収天護摩木", plainLabel: "灶君護摩木・収天護摩木", unitPrice: 200, refundUnit: 60, mirokuUnit: 140 },
  { label: "地護摩木", plainLabel: "地護摩木", unitPrice: 100, refundUnit: 50, mirokuUnit: 50 },
  { label: "天地免劫護摩木", plainLabel: "天地免劫護摩木", unitPrice: 100, refundUnit: 40, mirokuUnit: 60 },
  { label: "原佛子結集の護摩木", plainLabel: "原佛子結集の護摩木", unitPrice: 40, refundUnit: 0, mirokuUnit: 40 },
  { label: "おかげ符", plainLabel: "おかげ符", unitPrice: 100, refundUnit: 40, mirokuUnit: 60 },
  { label: "仙丹茶\n（禄存五聖杯）", plainLabel: "仙丹茶（禄存五聖杯）", unitPrice: 300, refundUnit: 0, mirokuUnit: 300 },
  { label: "特別祈祷", plainLabel: "特別祈祷", unitPrice: 5000, refundUnit: 1000, mirokuUnit: 4000 },
  { label: "明王如意棒", plainLabel: "明王如意棒", unitPrice: 2000, refundUnit: 800, mirokuUnit: 1200 },
  { label: "八大明王札", plainLabel: "八大明王札", unitPrice: 600, refundUnit: 600, mirokuUnit: 0 },
  { label: "幟", plainLabel: "幟", unitPrice: 3000, refundUnit: 0, mirokuUnit: 3000 },
  { label: "泉珠卜占", plainLabel: "泉珠卜占", unitPrice: 500, refundUnit: 200, mirokuUnit: 300 },
] as const;

type ProxyItem = {
  label: string;
  unitPrice: number;
  refundUnit: number | null;
  mirokuUnit: number | null;
  formType?: FormType;
};

/** Rails ReportsController::PROXY_INVENTORY_ITEMS。formType があれば申込から集計、なければ手入力 */
export const PROXY_INVENTORY_ITEMS: ProxyItem[] = [
  { label: "弥勒収円大護摩板", unitPrice: 4000, refundUnit: 2000, mirokuUnit: 2000 },
  { label: "三期滅劫之霊木", unitPrice: 800, refundUnit: 100, mirokuUnit: 700, formType: "sanki_reiboku" },
  { label: "三會龍華之御柱", unitPrice: 500, refundUnit: 150, mirokuUnit: 350, formType: "sankai_ryuge_pillar" },
  { label: "特別祈祷", unitPrice: 5000, refundUnit: 1000, mirokuUnit: 4000 },
  { label: "明王如意棒", unitPrice: 2000, refundUnit: 800, mirokuUnit: 1200, formType: "wish_fulfillment_staff" },
  { label: "幟", unitPrice: 3000, refundUnit: null, mirokuUnit: 3000 },
];

type InventoryItem = {
  label: string;
  orderTotal?: number;
  stockCount?: number;
  proxyQuantity?: number;
  formType?: FormType;
  preEventIndex: number;
  stockSlash?: boolean;
};

/** Rails ReportsController::INVENTORY_CHECK_ITEMS */
export const INVENTORY_CHECK_ITEMS: InventoryItem[] = [
  { label: "弥勒収円大護摩板", orderTotal: 60, preEventIndex: 0 },
  { label: "※各種平定之御柱", orderTotal: 130, preEventIndex: 1, stockSlash: true },
  { label: "※三期滅劫之霊木", orderTotal: 830, formType: "sanki_reiboku", preEventIndex: 2, stockSlash: true },
  { label: "※三會龍華之御柱", orderTotal: 650, formType: "sankai_ryuge_pillar", preEventIndex: 3, stockSlash: true },
  { label: "明王如意棒", orderTotal: 900, formType: "wish_fulfillment_staff", preEventIndex: 12 },
  { label: "幟", stockCount: 61, proxyQuantity: 15, preEventIndex: 14 },
];

export const INVENTORY_CHECK_FIELDS = [
  "stock_count",
  "order_total",
  "proxy_quantity",
  "pre_event_quantity",
  "remaining_count",
] as const;

export type InventoryCheckField = (typeof INVENTORY_CHECK_FIELDS)[number];

export const REPORT_CONTACT = { name: "尾ノ上裕美", phone: "09041779036" };
export const PROXY_REFUND_NOTE =
  "※令和元年より、代理奉納の聖院還付は、みろく寺の道具請求(平成27年度までの未入金分）の方へ当てさせていただくことになりました。（4月18日の通達参照）";

export type Totals = { sales: number; seiinAmount: number; mirokuAmount: number };

export type PreEventRow = (typeof PRE_EVENT_ITEMS)[number] & {
  quantity: number;
  sales: number;
  seiinAmount: number;
  mirokuAmount: number;
};

export type ProxyRow = {
  label: string;
  unitPrice: number;
  quantity: number | null;
  sales: number | null;
  refundUnit: number | null;
  seiinAmount: number | null;
  mirokuUnit: number | null;
  mirokuAmount: number | null;
  formType?: FormType;
  itemIndex: number;
};

export type InventoryRow = {
  label: string;
  itemIndex: number;
  stockSlash: boolean;
} & Record<InventoryCheckField, number | null>;

export function buildPreEventRows(quantities: Map<number, number>): PreEventRow[] {
  return PRE_EVENT_ITEMS.map((item, index) => {
    const quantity = quantities.get(index) ?? 0;
    return {
      ...item,
      quantity,
      sales: quantity * item.unitPrice,
      seiinAmount: quantity * item.refundUnit,
      mirokuAmount: quantity * item.mirokuUnit,
    };
  });
}

export function sumTotals(rows: Array<{ sales: number | null; seiinAmount: number | null; mirokuAmount: number | null }>): Totals {
  return rows.reduce<Totals>((acc, row) => ({
    sales: acc.sales + (row.sales ?? 0),
    seiinAmount: acc.seiinAmount + (row.seiinAmount ?? 0),
    mirokuAmount: acc.mirokuAmount + (row.mirokuAmount ?? 0),
  }), { sales: 0, seiinAmount: 0, mirokuAmount: 0 });
}

export function combineTotals(...totals: Totals[]): Totals {
  return sumTotals(totals);
}

/** Rails scoped_orders: 現在の回次か回次なしの申込 */
function scopedOrdersCondition(eventId: number | null): { sql: string; binds: number[] } {
  return eventId == null
    ? { sql: "1 = 1", binds: [] }
    : { sql: "(orders.event_id = ? OR orders.event_id IS NULL)", binds: [eventId] };
}

/** 申込書種類ごとの合計本数 (回次で絞る) */
export async function orderQuantitiesByFormType(db: D1Database, eventId: number | null): Promise<Map<string, number>> {
  const scope = scopedOrdersCondition(eventId);
  const { results } = await db.prepare(
    `SELECT form_type, serial_number_start, serial_number_end FROM orders WHERE ${scope.sql}`,
  ).bind(...scope.binds).all<{ form_type: string; serial_number_start: number | null; serial_number_end: number | null }>();
  const quantities = new Map<string, number>();
  for (const row of results) {
    quantities.set(row.form_type, (quantities.get(row.form_type) ?? 0) + (totalQuantity(row) ?? 0));
  }
  return quantities;
}

export function buildProxyRows(
  orderQuantities: Map<string, number>,
  manualQuantities: Map<number, number | null>,
): ProxyRow[] {
  return PROXY_INVENTORY_ITEMS.map((item, index) => {
    const quantity = item.formType
      ? orderQuantities.get(item.formType) ?? 0
      : manualQuantities.has(index) ? manualQuantities.get(index)! : null;
    return {
      label: item.label,
      unitPrice: item.unitPrice,
      quantity,
      sales: quantity != null ? quantity * item.unitPrice : null,
      refundUnit: item.refundUnit,
      seiinAmount: quantity != null && item.refundUnit != null ? quantity * item.refundUnit : null,
      mirokuUnit: item.mirokuUnit,
      mirokuAmount: quantity != null && item.mirokuUnit != null ? quantity * item.mirokuUnit : null,
      formType: item.formType,
      itemIndex: index,
    };
  });
}

export function isManualProxyItem(index: number): boolean {
  const item = PROXY_INVENTORY_ITEMS[index];
  return !!item && !item.formType;
}

export function buildInventoryRows(
  proxyRows: ProxyRow[],
  preEventQuantities: Map<number, number>,
  savedChecks: Map<string, number | null>,
): InventoryRow[] {
  const byFormType = new Map(proxyRows.filter((row) => row.formType).map((row) => [row.formType!, row]));
  const byLabel = new Map(proxyRows.map((row) => [row.label, row]));

  return INVENTORY_CHECK_ITEMS.map((item, index) => {
    const proxyQuantity = item.formType
      ? byFormType.get(item.formType)?.quantity ?? 0
      : item.proxyQuantity != null
        ? item.proxyQuantity
        : byLabel.get(item.label)?.quantity ?? 0;
    const preEventQuantity = preEventQuantities.get(item.preEventIndex) ?? 0;
    const baseCount = item.orderTotal ?? item.stockCount ?? 0;
    const remainingCount = baseCount - proxyQuantity - preEventQuantity;

    const value = (field: InventoryCheckField, fallback: number | null): number | null => {
      const key = inventoryCheckKey(index, field);
      return savedChecks.has(key) ? savedChecks.get(key)! : fallback;
    };

    return {
      label: item.label,
      itemIndex: index,
      stockSlash: !!item.stockSlash,
      stock_count: value("stock_count", item.stockCount ?? null),
      order_total: value("order_total", item.orderTotal ?? null),
      proxy_quantity: value("proxy_quantity", proxyQuantity > 0 ? proxyQuantity : null),
      pre_event_quantity: value("pre_event_quantity", preEventQuantity > 0 ? preEventQuantity : null),
      remaining_count: value("remaining_count", remainingCount > 0 ? remainingCount : null),
    };
  });
}

export function inventoryCheckKey(itemIndex: number, field: string): string {
  return `${itemIndex}:${field}`;
}

export async function loadPreEventQuantities(db: D1Database, eventId: number | null): Promise<Map<number, number>> {
  if (eventId == null) return new Map();
  const { results } = await db.prepare(
    "SELECT item_index, quantity FROM pre_event_quantities WHERE event_id = ?",
  ).bind(eventId).all<{ item_index: number; quantity: number }>();
  return new Map(results.map((row) => [row.item_index, row.quantity]));
}

export async function loadProxyQuantities(db: D1Database, eventId: number | null): Promise<Map<number, number | null>> {
  if (eventId == null) return new Map();
  const { results } = await db.prepare(
    "SELECT item_index, quantity FROM proxy_inventory_quantities WHERE event_id = ?",
  ).bind(eventId).all<{ item_index: number; quantity: number | null }>();
  return new Map(results.map((row) => [row.item_index, row.quantity]));
}

export async function loadInventoryChecks(db: D1Database, eventId: number | null): Promise<Map<string, number | null>> {
  if (eventId == null) return new Map();
  const { results } = await db.prepare(
    "SELECT item_index, field_name, quantity FROM inventory_check_quantities WHERE event_id = ?",
  ).bind(eventId).all<{ item_index: number; field_name: string; quantity: number | null }>();
  return new Map(results.map((row) => [inventoryCheckKey(row.item_index, row.field_name), row.quantity]));
}

export async function savePreEventQuantities(db: D1Database, eventId: number, quantities: Map<number, number>) {
  const now = nowIso();
  const statements = [...quantities].map(([itemIndex, quantity]) => db.prepare(
    `INSERT INTO pre_event_quantities (event_id, item_index, quantity, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(event_id, item_index) DO UPDATE SET quantity = excluded.quantity, updated_at = excluded.updated_at`,
  ).bind(eventId, itemIndex, quantity, now, now));
  if (statements.length > 0) await db.batch(statements);
}

export async function saveProxyQuantities(db: D1Database, eventId: number, quantities: Map<number, number | null>) {
  const now = nowIso();
  const statements = [...quantities]
    .filter(([itemIndex]) => isManualProxyItem(itemIndex))
    .map(([itemIndex, quantity]) => db.prepare(
      `INSERT INTO proxy_inventory_quantities (event_id, item_index, quantity, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(event_id, item_index) DO UPDATE SET quantity = excluded.quantity, updated_at = excluded.updated_at`,
    ).bind(eventId, itemIndex, quantity, now, now));
  if (statements.length > 0) await db.batch(statements);
}

export async function saveInventoryChecks(db: D1Database, eventId: number, checks: Map<string, number | null>) {
  const now = nowIso();
  const statements = [...checks].map(([key, quantity]) => {
    const [itemIndex, field] = key.split(":");
    return db.prepare(
      `INSERT INTO inventory_check_quantities (event_id, item_index, field_name, quantity, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(event_id, item_index, field_name) DO UPDATE SET quantity = excluded.quantity, updated_at = excluded.updated_at`,
    ).bind(eventId, Number(itemIndex), field, quantity, now, now);
  });
  if (statements.length > 0) await db.batch(statements);
}

/** 各種代理奉納 (伝道会別本数) の並び。Rails ReportsController#dedication_counts */
export const DEDICATION_LEFT_CODES: Array<string | null> = [
  "10121", "10122", "10131", "10141",
  null,
  "20201", "20301", "20401", "20501", "20603", "20605", "20606", "20701",
  null,
  "31101", "31201", "31305", "31304", "31303", "31407", "32204", "32205", "31901",
  null,
  "92001", "41505", null, "41605", "42153", "42154", "42152", "42110", "42111", "42303", "42304", "42305", "42403", "42404", "42411", "42410", "42407", "42408",
];

export const DEDICATION_RIGHT_CODES: Array<string | null> = [
  "52501", "52601", "52703", "52702", "52801", "52802", "52901",
  null,
  "63101", "63201", "63302", "63401", "63501", "63601", "63602", "63702", "63703", "63801", "63804", "63803", "63901", "63902",
  null,
  "74001", "74101", "74201", "74310", "74502", "74504", "74503", "74605", "74606",
  null,
  "84702", "84703",
  null,
  "90000", "10000", "90001", "10001",
];

export const DEDICATION_NAME_OVERRIDES: Record<string, string> = {
  "41505": "新潟公壇",
  "41605": "北陸公壇",
  "63302": "岡山北大楽伝道会",
  "90000": "弥勒寺",
  "10000": "聖治命院(モンゴル)",
  "90001": "(株)加賀御神水",
  "10001": "聖龍華院",
};

export type DedicationRow =
  | { isBlank: true }
  | { isBlank: false; isTotal?: boolean; code?: string; name: string; paidCount: number; unpaidCount: number; totalCount: number };

export async function buildDedicationCounts(
  db: D1Database,
  eventId: number | null,
  formType: FormType | null,
): Promise<{ left: DedicationRow[]; right: DedicationRow[]; totals: { paidCount: number; unpaidCount: number; totalCount: number } }> {
  const { results: fellowships } = await db.prepare("SELECT id, code, name FROM fellowships")
    .all<{ id: number; code: string; name: string }>();
  const fellowshipByCode = new Map(fellowships.map((row) => [row.code, row]));

  const scope = scopedOrdersCondition(eventId);
  const formCondition = formType ? " AND orders.form_type = ?" : "";
  const { results: orders } = await db.prepare(
    `SELECT fellowship_id, paid, serial_number_start, serial_number_end FROM orders WHERE ${scope.sql}${formCondition}`,
  ).bind(...scope.binds, ...(formType ? [formType] : []))
    .all<{ fellowship_id: number; paid: number; serial_number_start: number | null; serial_number_end: number | null }>();

  const counts = new Map<number, { paid: number; unpaid: number }>();
  for (const order of orders) {
    const entry = counts.get(order.fellowship_id) ?? { paid: 0, unpaid: 0 };
    const quantity = totalQuantity(order) ?? 0;
    if (order.paid) entry.paid += quantity;
    else entry.unpaid += quantity;
    counts.set(order.fellowship_id, entry);
  }

  const buildRow = (code: string | null): DedicationRow | null => {
    if (code == null) return { isBlank: true };
    const fellowship = fellowshipByCode.get(code);
    if (!fellowship && !DEDICATION_NAME_OVERRIDES[code]) return null;
    const entry = fellowship ? counts.get(fellowship.id) : undefined;
    const paidCount = entry?.paid ?? 0;
    const unpaidCount = entry?.unpaid ?? 0;
    return {
      isBlank: false,
      code,
      name: DEDICATION_NAME_OVERRIDES[code] ?? fellowship!.name,
      paidCount,
      unpaidCount,
      totalCount: paidCount + unpaidCount,
    };
  };

  const left = DEDICATION_LEFT_CODES.map(buildRow).filter((row): row is DedicationRow => row != null);
  const right = DEDICATION_RIGHT_CODES.map(buildRow).filter((row): row is DedicationRow => row != null);
  const totals = [...left, ...right].reduce((acc, row) => row.isBlank ? acc : {
    paidCount: acc.paidCount + row.paidCount,
    unpaidCount: acc.unpaidCount + row.unpaidCount,
    totalCount: acc.totalCount + row.totalCount,
  }, { paidCount: 0, unpaidCount: 0, totalCount: 0 });

  right.push({ isBlank: true });
  right.push({ isBlank: false, isTotal: true, name: "合計", ...totals });
  return { left, right, totals };
}
