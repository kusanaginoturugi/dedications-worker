import { Hono } from "hono";
import type { Context } from "hono";
import { redirectWith } from "../auth";
import { formDefinitions, isFormType } from "../domain/orders";
import type { InventoryRow, ProxyRow } from "../domain/reports";
import {
  INVENTORY_CHECK_FIELDS,
  INVENTORY_CHECK_ITEMS,
  PRE_EVENT_ITEMS,
  PROXY_INVENTORY_ITEMS,
  PROXY_REFUND_NOTE,
  REPORT_CONTACT,
  buildDedicationCounts,
  buildInventoryRows,
  buildPreEventRows,
  buildProxyRows,
  combineTotals,
  inventoryCheckKey,
  loadInventoryChecks,
  loadPreEventQuantities,
  loadProxyQuantities,
  orderQuantitiesByFormType,
  saveInventoryChecks,
  savePreEventQuantities,
  saveProxyQuantities,
  sumTotals,
} from "../domain/reports";
import { shiftJisCsvResponse } from "../lib/csv";
import { isBlank, nonNegativeInteger, todayCompact } from "../lib/format";
import type { FlatParams } from "../lib/params";
import { formParams, hasKeyWithPrefix, nested, nested2, queryParams } from "../lib/params";
import { ptMargin, renderPdfResponse } from "../lib/pdf";
import type { HonoEnv } from "../types";
import { layout } from "../views/layout";
import type { ProxyInventoryView } from "../views/reports";
import {
  dedicationCountsPdfHtml,
  preEventPdfHtml,
  proxyInventoryPdfHtml,
  renderDedicationCounts,
  renderPreEvent,
  renderProxyInventory,
} from "../views/reports";

export const reports = new Hono<HonoEnv>();

function page(c: Context<HonoEnv>, title: string, body: string) {
  return c.html(layout(title, body, {
    currentUser: c.get("currentUser"),
    currentEvent: c.get("currentEvent"),
    flash: c.get("flash"),
  }));
}

function eventId(c: Context<HonoEnv>): number | null {
  return c.get("currentEvent")?.id ?? null;
}

/** Rails normalized_pre_event_quantities: 範囲内の index だけ、0 以上の整数 */
function normalizedPreEventQuantities(params: FlatParams): Map<number, number> {
  const result = new Map<number, number>();
  for (const [key, value] of nested(params, "quantities")) {
    const index = nonNegativeIndex(key);
    if (index == null || index >= PRE_EVENT_ITEMS.length) continue;
    result.set(index, nonNegativeInteger(value));
  }
  return result;
}

/** Rails normalized_proxy_inventory_quantities: 空欄は nil */
function normalizedProxyQuantities(params: FlatParams): Map<number, number | null> {
  const result = new Map<number, number | null>();
  for (const [key, value] of nested(params, "quantities")) {
    const index = nonNegativeIndex(key);
    if (index == null || index >= PROXY_INVENTORY_ITEMS.length) continue;
    result.set(index, isBlank(value) ? null : nonNegativeInteger(value));
  }
  return result;
}

function normalizedInventoryChecks(params: FlatParams): Map<string, number | null> {
  const result = new Map<string, number | null>();
  for (const [key, fields] of nested2(params, "inventory_checks")) {
    const index = nonNegativeIndex(key);
    if (index == null || index >= INVENTORY_CHECK_ITEMS.length) continue;
    for (const [field, value] of fields) {
      if (!(INVENTORY_CHECK_FIELDS as readonly string[]).includes(field)) continue;
      result.set(inventoryCheckKey(index, field), isBlank(value) ? null : nonNegativeInteger(value));
    }
  }
  return result;
}

function nonNegativeIndex(key: string): number | null {
  return /^\d+$/.test(key) ? Number(key) : null;
}

// ---- 前夜祭・当日 ----

async function preEventQuantitiesFor(c: Context<HonoEnv>, params: FlatParams): Promise<Map<number, number>> {
  // CSV / PDF ボタンは保存前の入力値を GET で送ってくる
  if (hasKeyWithPrefix(params, "quantities")) return normalizedPreEventQuantities(params);
  return loadPreEventQuantities(c.env.DB, eventId(c));
}

reports.get("/reports/pre_event", async (c) => {
  const rows = buildPreEventRows(await preEventQuantitiesFor(c, queryParams(c.req.url)));
  return page(c, "帳票: 前夜祭・当日", renderPreEvent(rows, sumTotals(rows)));
});

reports.get("/reports/pre_event.csv", async (c) => {
  const rows = buildPreEventRows(await preEventQuantitiesFor(c, queryParams(c.req.url)));
  const totals = sumTotals(rows);
  return shiftJisCsvResponse(`前夜祭・当日_${todayCompact()}.csv`, [
    ["道具名", "奉納料", "奉納数", "売上", "還付金", "聖院還付分", "弥勒寺", "弥勒寺入金分"],
    ...rows.map((row) => [row.plainLabel, row.unitPrice, row.quantity, row.sales, row.refundUnit, row.seiinAmount, row.mirokuUnit, row.mirokuAmount]),
    ["合計", "-", "-", totals.sales, "-", totals.seiinAmount, "-", totals.mirokuAmount],
  ]);
});

reports.get("/reports/pre_event.pdf", async (c) => {
  const rows = buildPreEventRows(await preEventQuantitiesFor(c, queryParams(c.req.url)));
  return renderPdfResponse(c.env.REPORT_RENDERER, {
    title: "帳票: 前夜祭・当日",
    html: preEventPdfHtml(rows, sumTotals(rows)),
    filename: `前夜祭・当日_${todayCompact()}.pdf`,
    margin: ptMargin(24, 18, 24, 18),
  });
});

reports.post("/reports/pre_event", async (c) => {
  const event = eventId(c);
  if (event == null) {
    return redirectWith(c, "/reports/pre_event", "alert", "保存先の回次がありません。管理者に確認してください。");
  }
  const params = await formParams(c.req.raw);
  if (!hasKeyWithPrefix(params, "quantities")) {
    return redirectWith(c, "/reports/pre_event", "alert", "奉納数が送信されませんでした。もう一度入力して保存してください。");
  }
  await savePreEventQuantities(c.env.DB, event, normalizedPreEventQuantities(params));
  return redirectWith(c, "/reports/pre_event", "notice", "前夜祭・当日の奉納数を保存しました。");
});

// ---- 代理・在庫 ----

/**
 * 画面と同じ集計。params があれば (CSV / PDF ボタン) 保存前の入力値を使う。
 * Rails 版は GET の quantities[] を前夜祭の奉納数として読んでしまうが、ここでは
 * 代理奉納の手入力欄と道具数チェックにだけ当てる。前夜祭は保存済みの値を使う。
 */
async function proxyInventoryView(c: Context<HonoEnv>, params: FlatParams | null): Promise<ProxyInventoryView> {
  const db = c.env.DB;
  const event = eventId(c);
  const savedProxy = await loadProxyQuantities(db, event);
  const manual = new Map(savedProxy);
  if (params) {
    for (const [index, quantity] of normalizedProxyQuantities(params)) {
      if (!PROXY_INVENTORY_ITEMS[index]?.formType) manual.set(index, quantity);
    }
  }

  const rows: ProxyRow[] = buildProxyRows(await orderQuantitiesByFormType(db, event), manual);
  const proxyTotals = sumTotals(rows);
  const preEventQuantities = await loadPreEventQuantities(db, event);
  const preEventTotals = sumTotals(buildPreEventRows(preEventQuantities));
  const checks = await loadInventoryChecks(db, event);
  if (params) {
    for (const [key, value] of normalizedInventoryChecks(params)) checks.set(key, value);
  }
  const inventoryRows: InventoryRow[] = buildInventoryRows(rows, preEventQuantities, checks);

  return {
    eventName: c.get("currentEvent")?.name ?? "",
    rows,
    proxyTotals,
    preEventTotals,
    grandTotals: combineTotals(proxyTotals, preEventTotals),
    inventoryRows,
  };
}

function requestParams(c: Context<HonoEnv>): FlatParams | null {
  const params = queryParams(c.req.url);
  return params.length > 0 ? params : null;
}

reports.get("/reports/proxy_inventory", async (c) => {
  return page(c, "帳票: 代理・在庫", renderProxyInventory(await proxyInventoryView(c, null)));
});

reports.get("/reports/proxy_inventory.csv", async (c) => {
  const view = await proxyInventoryView(c, requestParams(c));
  return shiftJisCsvResponse(`代理・在庫_${todayCompact()}.csv`, [
    [`聖明王院 ${view.eventName}八大明王護摩供 売上表`],
    ["代理奉納分は表②に記入（※各伝道会からの代理奉納報告書も一緒に提出をお願いします）"],
    ["表② 代理奉納（地方代理＝護摩センター振込分）"],
    ["道具名", "奉納料", "奉納数", "売上", "還付金", "聖院還付分", "弥勒寺", "弥勒寺入金分"],
    ...view.rows.map((row) => [row.label, row.unitPrice, row.quantity, row.sales, row.refundUnit, row.seiinAmount, row.mirokuUnit, row.mirokuAmount]),
    ["", "② 代理奉納合計", "", view.proxyTotals.sales, "※聖院分として入金", view.proxyTotals.seiinAmount, "弥勒寺分", view.proxyTotals.mirokuAmount],
    ["", "①前日・当日売上合計", "", view.preEventTotals.sales, "聖院分", view.preEventTotals.seiinAmount, "弥勒寺分", view.preEventTotals.mirokuAmount],
    ["", "地護摩供売上総合計（①＋②）", "", view.grandTotals.sales, "聖院還付合計", view.grandTotals.seiinAmount, "弥勒寺分合計", view.grandTotals.mirokuAmount],
    [],
    [PROXY_REFUND_NOTE],
    [],
    ["道具数チェック"],
    ["道具名", "在庫数", "注文数(合計)", "代理奉納数(合計)", "前日・当日売上数", "残数"],
    ...view.inventoryRows.map((row) => [
      row.label,
      row.stockSlash ? "／" : row.stock_count,
      row.order_total,
      row.proxy_quantity,
      row.pre_event_quantity,
      row.remaining_count,
    ]),
    [],
    [`報告担当者：${REPORT_CONTACT.name}`, `連絡先：${REPORT_CONTACT.phone}`],
  ]);
});

reports.get("/reports/proxy_inventory.pdf", async (c) => {
  const view = await proxyInventoryView(c, requestParams(c));
  return renderPdfResponse(c.env.REPORT_RENDERER, {
    title: "帳票: 代理・在庫",
    html: proxyInventoryPdfHtml(view),
    filename: `代理・在庫_${todayCompact()}.pdf`,
    margin: ptMargin(24, 18, 24, 18),
  });
});

reports.post("/reports/proxy_inventory", async (c) => {
  const event = eventId(c);
  if (event == null) {
    return redirectWith(c, "/reports/proxy_inventory", "alert", "保存先の回次がありません。管理者に確認してください。");
  }
  const params = await formParams(c.req.raw);
  if (!hasKeyWithPrefix(params, "quantities") && !hasKeyWithPrefix(params, "inventory_checks")) {
    return redirectWith(c, "/reports/proxy_inventory", "alert", "奉納数が送信されませんでした。もう一度入力して保存してください。");
  }
  await saveProxyQuantities(c.env.DB, event, normalizedProxyQuantities(params));
  await saveInventoryChecks(c.env.DB, event, normalizedInventoryChecks(params));
  return redirectWith(c, "/reports/proxy_inventory", "notice", "代理・在庫の奉納数を保存しました。");
});

// ---- 各種代理奉納 (伝道会別本数) ----

async function dedicationCounts(c: Context<HonoEnv>, rawFormType: string | undefined) {
  if (rawFormType != null && !isFormType(rawFormType)) return null;
  const formType = rawFormType ?? null;
  const label = formType ? formDefinitions[formType].plainLabel : null;
  const counts = await buildDedicationCounts(c.env.DB, eventId(c), formType);
  return {
    ...counts,
    title: label ?? "各種代理奉納（合計）",
    filenameBase: label ?? "各種代理奉納合計",
    basePath: formType ? `/reports/dedication_counts/${formType}` : "/reports/dedication_counts",
  };
}

async function dedicationHtml(c: Context<HonoEnv>, formType?: string) {
  const data = await dedicationCounts(c, formType);
  if (!data) return c.notFound();
  return page(c, `帳票: ${data.title}`, renderDedicationCounts(data.title, data.basePath, data.left, data.right));
}

async function dedicationCsv(c: Context<HonoEnv>, formType?: string) {
  const data = await dedicationCounts(c, formType);
  if (!data) return c.notFound();
  const rows = [...data.left, ...data.right].flatMap((row) => row.isBlank ? [] : [[
    row.code ?? null,
    row.name.replaceAll("<br>", " "),
    row.paidCount,
    row.unpaidCount,
    row.totalCount,
  ]]);
  return shiftJisCsvResponse(`${data.filenameBase}_${todayCompact()}.csv`, [
    ["コード", "伝道会名", "入金済み", "未入金", "合計本数"],
    ...rows,
  ]);
}

async function dedicationPdf(c: Context<HonoEnv>, formType?: string) {
  const data = await dedicationCounts(c, formType);
  if (!data) return c.notFound();
  return renderPdfResponse(c.env.REPORT_RENDERER, {
    title: `帳票: ${data.title}`,
    html: dedicationCountsPdfHtml(data.title, data.left, data.right),
    filename: `${data.filenameBase}_${todayCompact()}.pdf`,
    margin: ptMargin(6, 6, 6, 6),
  });
}

reports.get("/reports/dedication_counts", (c) => dedicationHtml(c));
reports.get("/reports/dedication_counts.csv", (c) => dedicationCsv(c));
reports.get("/reports/dedication_counts.pdf", (c) => dedicationPdf(c));
// /reports/dedication_counts/:form_type(.csv|.pdf)
reports.get("/reports/dedication_counts/:file", (c) => {
  const match = c.req.param("file").match(/^([a-z_]+)(?:\.(csv|pdf))?$/);
  if (!match) return c.notFound();
  const [, formType, format] = match;
  if (format === "csv") return dedicationCsv(c, formType);
  if (format === "pdf") return dedicationPdf(c, formType);
  return dedicationHtml(c, formType);
});
