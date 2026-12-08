import { Hono } from "hono";
import type { Context } from "hono";
import { redirectWith } from "../auth";
import { findFellowship, resolveFellowshipQuery } from "../domain/fellowships";
import type { OrderInput, OrderRecord } from "../domain/orders";
import {
  displayFormTypes,
  findOrder,
  formDefinitions,
  formTypes,
  isFormType,
  orderedOrders,
  parseSort,
  totalAmount,
  validateOrder,
} from "../domain/orders";
import { cleanDate, cleanString, nowIso, parseInteger, today } from "../lib/format";
import { formParams, nested } from "../lib/params";
import type { HonoEnv } from "../types";
import { layout } from "../views/layout";
import type { OrderFormValues, UserSummary } from "../views/orders";
import {
  renderOrderForm,
  renderOrderShow,
  renderOrdersIndex,
  renderPersonalSummary,
  renderProcessingStatus,
} from "../views/orders";

export const orders = new Hono<HonoEnv>();

function page(c: Context<HonoEnv>, title: string, body: string, status: 200 | 404 | 422 = 200) {
  return c.html(layout(title, body, {
    currentUser: c.get("currentUser"),
    currentEvent: c.get("currentEvent"),
    flash: c.get("flash"),
  }), status);
}

function sortFrom(c: Context<HonoEnv>) {
  return parseSort(c.req.query("sort"), c.req.query("direction"));
}

orders.get("/orders", async (c) => {
  const rows = await orderedOrders(c.env.DB, sortFrom(c));
  return page(c, "申込一覧", renderOrdersIndex(rows, sortFrom(c)));
});

orders.get("/orders/summary", (c) => c.redirect("/orders", 302));

orders.get("/orders/personal_summary", async (c) => {
  const sort = sortFrom(c);
  const rows = await orderedOrders(c.env.DB, sort);

  const byUser = new Map<number, { name: string; orders: OrderRecord[] }>();
  for (const order of rows) {
    const entry = byUser.get(order.user_id) ?? { name: order.user_name || order.user_email, orders: [] };
    entry.orders.push(order);
    byUser.set(order.user_id, entry);
  }
  const summaries: UserSummary[] = [...byUser.values()].map((entry) => ({
    name: entry.name,
    orderCount: entry.orders.length,
    totalAmount: entry.orders.reduce((sum, order) => sum + (totalAmount(order) ?? 0), 0),
    unpaidCount: entry.orders.filter((order) => !order.paid).length,
  })).sort((left, right) => right.totalAmount - left.totalAmount || (left.name < right.name ? -1 : left.name > right.name ? 1 : 0));

  return page(c, "個別集計", renderPersonalSummary(rows, summaries, sort));
});

orders.get("/orders/processing_status", async (c) => {
  const sort = sortFrom(c);
  const rows = await orderedOrders(c.env.DB, sort);
  const requested = c.req.query("form_type") || null;
  const formType = isFormType(requested) ? requested : null;
  const title = formType ? `処理状況: ${formDefinitions[formType].label}` : "処理状況";
  const groups = (formType ? [formType] : displayFormTypes)
    .map((type) => ({ label: formDefinitions[type].label, orders: rows.filter((order) => order.form_type === type) }))
    .filter((group) => group.orders.length > 0);
  return page(c, title, renderProcessingStatus(title, groups, sort, formType));
});

orders.get("/orders/new", async (c) => {
  const requested = c.req.query("order[form_type]") || c.req.query("form_type");
  const values: OrderFormValues = {
    id: null,
    offererName: "",
    dedicationOn: today(),
    formType: isFormType(requested) ? requested : formTypes[0],
    fellowshipId: null,
    fellowshipCode: "",
    fellowshipName: "",
    fellowshipQuery: "",
    faxReceivedOn: today(),
    pageNumber: "",
    serialNumberStart: "",
    serialNumberEnd: "",
    paid: false,
    originalFellowshipId: null,
    originalFellowshipCode: "",
  };
  return page(c, "申込入力", renderOrderForm(values, []));
});

orders.post("/orders", async (c) => {
  const input = await readOrderInput(c);
  const errors = await validateOrder(c.env.DB, input, null);
  if (errors.length > 0) {
    return page(c, "申込入力", renderOrderForm(await formValuesFromInput(c.env.DB, input, null), errors), 422);
  }

  const now = nowIso();
  const inserted = await c.env.DB.prepare(
    `INSERT INTO orders (
      user_id, fellowship_id, event_id, form_type, page_number, fax_received_on,
      dedication_on, offerer_name, serial_number_start, serial_number_end, paid,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
  ).bind(
    c.get("currentUser").id,
    input.fellowshipId,
    c.get("currentEvent")?.id ?? null,
    input.formType,
    input.pageNumber,
    input.faxReceivedOn,
    input.dedicationOn,
    input.offererName,
    input.serialNumberStart,
    input.serialNumberEnd,
    input.paid ? 1 : 0,
    now,
    now,
  ).first<{ id: number }>();

  return redirectWith(c, `/orders/${inserted!.id}`, "notice", "申込を登録しました。");
});

orders.get("/orders/:id{[0-9]+}", async (c) => {
  const order = await findOrder(c.env.DB, Number(c.req.param("id")));
  if (!order) return c.notFound();
  return page(c, "申込詳細", renderOrderShow(order));
});

orders.get("/orders/:id{[0-9]+}/edit", async (c) => {
  const order = await findOrder(c.env.DB, Number(c.req.param("id")));
  if (!order) return c.notFound();
  const values: OrderFormValues = {
    id: order.id,
    offererName: order.offerer_name ?? "",
    dedicationOn: order.dedication_on ?? "",
    formType: order.form_type,
    fellowshipId: order.fellowship_id,
    fellowshipCode: order.fellowship_code,
    fellowshipName: order.fellowship_name,
    fellowshipQuery: order.fellowship_code,
    faxReceivedOn: order.fax_received_on ?? "",
    pageNumber: String(order.page_number),
    serialNumberStart: order.serial_number_start?.toString() ?? "",
    serialNumberEnd: order.serial_number_end?.toString() ?? "",
    paid: order.paid === 1,
    originalFellowshipId: order.fellowship_id,
    originalFellowshipCode: order.fellowship_code,
  };
  return page(c, "申込編集", renderOrderForm(values, []));
});

orders.post("/orders/:id{[0-9]+}", async (c) => {
  const order = await findOrder(c.env.DB, Number(c.req.param("id")));
  if (!order) return c.notFound();

  const input = preserveBlankAttributes(await readOrderInput(c), order);
  const errors = await validateOrder(c.env.DB, input, order.id);
  if (errors.length > 0) {
    return page(c, "申込編集", renderOrderForm(await formValuesFromInput(c.env.DB, input, order), errors), 422);
  }

  await c.env.DB.prepare(
    `UPDATE orders
     SET fellowship_id = ?, form_type = ?, page_number = ?, fax_received_on = ?, dedication_on = ?,
         offerer_name = ?, serial_number_start = ?, serial_number_end = ?, paid = ?, updated_at = ?
     WHERE id = ?`,
  ).bind(
    input.fellowshipId,
    input.formType,
    input.pageNumber,
    input.faxReceivedOn,
    input.dedicationOn,
    input.offererName,
    input.serialNumberStart,
    input.serialNumberEnd,
    input.paid ? 1 : 0,
    nowIso(),
    order.id,
  ).run();

  return redirectWith(c, "/orders", "notice", "申込を更新しました。");
});

orders.post("/orders/:id{[0-9]+}/delete", async (c) => {
  const order = await findOrder(c.env.DB, Number(c.req.param("id")));
  if (!order) return c.notFound();
  await c.env.DB.prepare("DELETE FROM orders WHERE id = ?").bind(order.id).run();
  return redirectWith(c, "/orders", "notice", "申込を削除しました。");
});

async function readOrderInput(c: Context<HonoEnv>): Promise<OrderInput> {
  const params = nested(await formParams(c.req.raw), "order");
  const get = (key: string) => params.get(key) ?? "";

  // Rails apply_fellowship_query: fellowship_id が空なら入力文字列から解決する
  let fellowshipId = parseInteger(get("fellowship_id"));
  if (fellowshipId != null && !(await findFellowship(c.env.DB, fellowshipId))) fellowshipId = null;
  if (fellowshipId == null) {
    fellowshipId = (await resolveFellowshipQuery(c.env.DB, get("fellowship_query")))?.id ?? null;
  }

  return {
    pageNumber: parseInteger(get("page_number")),
    pageNumberRaw: get("page_number"),
    formType: get("form_type").trim(),
    fellowshipId,
    fellowshipQuery: get("fellowship_query"),
    faxReceivedOn: cleanDate(get("fax_received_on")),
    dedicationOn: cleanDate(get("dedication_on")),
    offererName: cleanString(get("offerer_name")),
    serialNumberStart: parseInteger(get("serial_number_start")),
    serialNumberStartRaw: get("serial_number_start"),
    serialNumberEnd: parseInteger(get("serial_number_end")),
    serialNumberEndRaw: get("serial_number_end"),
    paid: get("paid") === "true" || get("paid") === "1",
  };
}

/** Rails PRESERVE_ON_BLANK_ATTRIBUTES: 更新時に空欄で送られた項目は今の値を残す */
function preserveBlankAttributes(input: OrderInput, order: OrderRecord): OrderInput {
  const result = { ...input };
  if (result.pageNumberRaw.trim() === "") {
    result.pageNumber = order.page_number;
    result.pageNumberRaw = String(order.page_number);
  }
  if (result.faxReceivedOn == null && order.fax_received_on) result.faxReceivedOn = order.fax_received_on;
  if (result.dedicationOn == null && order.dedication_on) result.dedicationOn = order.dedication_on;
  if (result.formType === "") result.formType = order.form_type;
  if (result.fellowshipId == null) result.fellowshipId = order.fellowship_id;
  if (result.serialNumberStartRaw.trim() === "" && order.serial_number_start != null) {
    result.serialNumberStart = order.serial_number_start;
    result.serialNumberStartRaw = String(order.serial_number_start);
  }
  if (result.serialNumberEndRaw.trim() === "" && order.serial_number_end != null) {
    result.serialNumberEnd = order.serial_number_end;
    result.serialNumberEndRaw = String(order.serial_number_end);
  }
  if (result.offererName == null && order.offerer_name) result.offererName = order.offerer_name;
  return result;
}

async function formValuesFromInput(db: D1Database, input: OrderInput, order: OrderRecord | null): Promise<OrderFormValues> {
  const fellowship = input.fellowshipId != null ? await findFellowship(db, input.fellowshipId) : null;
  return {
    id: order?.id ?? null,
    offererName: input.offererName ?? "",
    dedicationOn: input.dedicationOn ?? "",
    formType: input.formType,
    fellowshipId: fellowship?.id ?? null,
    fellowshipCode: fellowship?.code ?? "",
    fellowshipName: fellowship?.name ?? "",
    fellowshipQuery: fellowship?.code ?? input.fellowshipQuery,
    faxReceivedOn: input.faxReceivedOn ?? "",
    pageNumber: input.pageNumberRaw,
    serialNumberStart: input.serialNumberStartRaw,
    serialNumberEnd: input.serialNumberEndRaw,
    paid: input.paid,
    originalFellowshipId: order?.fellowship_id ?? null,
    originalFellowshipCode: order?.fellowship_code ?? "",
  };
}
