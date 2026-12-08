import type { OrderRecord, Sort, SortColumn } from "../domain/orders";
import {
  displayFormTypes,
  formDefinitions,
  formLabel,
  formTypes,
  missingPageNumberRanges,
  missingSerialNumberRanges,
  serialNumberRangeLabel,
  totalAmount,
  totalQuantity,
} from "../domain/orders";
import { shortName } from "../domain/fellowships";
import { escapeAttr, escapeHtml, multiline, shortDate, shortDateFromTimestamp, yen } from "../lib/format";

/** 並べ替えリンク (Rails sort_arrow / next_direction / sort_link_class) */
function sortLink(basePath: string, sort: Sort, column: SortColumn, label: string, extra: Record<string, string> = {}): string {
  const active = sort.column === column;
  const arrow = active ? (sort.direction === "asc" ? " ▲" : " ▼") : "";
  const next = active && sort.direction === "asc" ? "desc" : "asc";
  const params = new URLSearchParams({ ...extra, sort: column, direction: next });
  return `<a href="${escapeAttr(`${basePath}?${params}`)}" class="${active ? "sort-link active" : "sort-link"}">${escapeHtml(label + arrow)}</a>`;
}

function quantityLabel(order: OrderRecord): string {
  const quantity = totalQuantity(order);
  return quantity == null ? "-" : `${quantity} 本`;
}

function amountLabel(order: OrderRecord): string {
  const amount = totalAmount(order);
  return amount == null ? "-" : yen(amount);
}

function paidBadge(order: OrderRecord): string {
  return order.paid
    ? `<span class="status-paid">入金済み</span>`
    : `<span class="status-unpaid">未入金</span>`;
}

const sumQuantity = (orders: OrderRecord[]) => orders.reduce((sum, order) => sum + (totalQuantity(order) ?? 0), 0);
const sumAmount = (orders: OrderRecord[]) => orders.reduce((sum, order) => sum + (totalAmount(order) ?? 0), 0);

const EMPTY = "<p>まだ申込は登録されていません。</p>";

export function renderOrdersIndex(orders: OrderRecord[], sort: Sort): string {
  // 番号・通し番号の抜けは、並び順に関係なく申込書種類ごとに出す
  const groups = displayFormTypes
    .map((formType) => ({ formType, label: formDefinitions[formType].label, orders: orders.filter((order) => order.form_type === formType) }))
    .filter((group) => group.orders.length > 0);

  const tabs = groups.map((group, index) => `<button type="button" class="order-tab${index === 0 ? " is-active" : ""}"
      data-order-tab="${group.formType}" aria-controls="order-panel-${group.formType}" aria-selected="${index === 0}">
      <span>${escapeHtml(group.label.replace(/\s+/g, ""))}</span>
      <strong>${sumQuantity(group.orders)} 本</strong>
    </button>`).join("");

  const panels = groups.map((group, index) => {
    const missingNumbers = missingPageNumberRanges(group.orders);
    const missingSerials = missingSerialNumberRanges(group.orders);
    const warning = missingNumbers.length || missingSerials.length
      ? `<div class="serial-gap-warning" role="alert">
          ${missingNumbers.length ? `<p><strong>番号に抜けがあります。</strong><span>${escapeHtml(missingNumbers.join("、"))}</span></p>` : ""}
          ${missingSerials.length ? `<p><strong>通し番号に抜けがあります。</strong><span>${escapeHtml(missingSerials.join("、"))}</span></p>` : ""}
        </div>`
      : "";

    const paid = group.orders.filter((order) => order.paid);
    const unpaid = group.orders.filter((order) => !order.paid);
    const unpaidQuantity = sumQuantity(unpaid);
    const unpaidAmount = sumAmount(unpaid);

    const rows = group.orders.map((order) => `<tr class="clickable-row" data-href="/orders/${order.id}/edit" tabindex="0" role="link" aria-label="番号 ${order.page_number} の申込を編集">
        <td data-label="番号">${order.page_number}</td>
        <td data-label="奉納者名">${escapeHtml(order.offerer_name || "-")}</td>
        <td data-label="伝道会名">${escapeHtml(shortName(order.fellowship_name))}</td>
        <td data-label="FAX受信日">${shortDate(order.fax_received_on)}</td>
        <td data-label="奉納日">${shortDate(order.dedication_on)}</td>
        <td data-label="通し番号" class="text-right">${escapeHtml(serialNumberRangeLabel(order) ?? "-")}</td>
        <td data-label="本数" class="text-right">${quantityLabel(order)}</td>
        <td data-label="金額" class="text-right">${amountLabel(order)}</td>
        <td data-label="入金状態">${paidBadge(order)}</td>
      </tr>`).join("");

    return `<section class="order-group" id="order-panel-${group.formType}" data-order-panel="${group.formType}"${index === 0 ? "" : " hidden"}>
      <header class="order-group-header">
        <h3>${multiline(group.label)}</h3>
        <p>${group.orders.length}件</p>
      </header>
      ${warning}
      <div class="summary-totals summary-totals-mixed">
        <div class="summary-total-card">
          <span class="summary-total-label">合計本数</span>
          <strong>${sumQuantity(group.orders)} 本</strong>
        </div>
        <div class="summary-total-card">
          <span class="summary-total-label">入金済み</span>
          <strong>${sumQuantity(paid)} 本</strong>
          <small>${yen(sumAmount(paid))}</small>
        </div>
        <div class="summary-total-card">
          <span class="summary-total-label">未入金</span>
          <strong class="${unpaidQuantity > 0 ? "status-unpaid" : ""}">${unpaidQuantity} 本</strong>
          <small class="${unpaidAmount > 0 ? "status-unpaid" : ""}">${yen(unpaidAmount)}</small>
        </div>
        <div class="summary-total-card">
          <span class="summary-total-label">合計金額</span>
          <strong>${yen(sumAmount(group.orders))}</strong>
        </div>
      </div>
      <div class="table-wrap">
        <table class="stack-on-mobile orders-table">
          <colgroup>
            <col class="orders-page-column"><col class="orders-offerer-column"><col class="orders-fellowship-column">
            <col class="orders-date-column"><col class="orders-date-column"><col class="orders-serial-column">
            <col class="orders-quantity-column"><col class="orders-amount-column"><col class="orders-status-column">
          </colgroup>
          <thead>
            <tr>
              <th>${sortLink("/orders", sort, "page_number", "番号")}</th>
              <th>${sortLink("/orders", sort, "offerer_name", "奉納者名")}</th>
              <th>${sortLink("/orders", sort, "fellowship_name", "伝道会名")}</th>
              <th>${sortLink("/orders", sort, "fax_received_on", "FAX受信日")}</th>
              <th>${sortLink("/orders", sort, "dedication_on", "奉納日")}</th>
              <th class="text-right">通し番号</th>
              <th class="text-right">本数</th>
              <th class="text-right">金額</th>
              <th>${sortLink("/orders", sort, "paid", "入金状態")}</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
  }).join("");

  return `<section class="page-head">
    <div>
      <h2>申込一覧</h2>
      <p class="section-lead">FAX 1枚ごとに登録した申込の一覧です。</p>
    </div>
  </section>
  <section class="card">
    ${orders.length > 0
      ? `<nav class="order-tabs no-print" aria-label="申込種別">${tabs}</nav>${panels}`
      : EMPTY}
  </section>`;
}

export type UserSummary = {
  name: string;
  orderCount: number;
  totalAmount: number;
  unpaidCount: number;
};

export function renderPersonalSummary(orders: OrderRecord[], summaries: UserSummary[], sort: Sort): string {
  if (orders.length === 0) {
    return `${personalHead()}<section class="card">${EMPTY}</section>`;
  }

  const cards = summaries.map((summary) => `<article class="summary-total-card personal-summary-card text-right">
      <h3>${escapeHtml(summary.name)}</h3>
      <p><span>件数</span><strong>${summary.orderCount}件</strong></p>
      <p><span>金額</span><strong>${yen(summary.totalAmount)}</strong></p>
      <p><span>未入金</span><strong class="${summary.unpaidCount > 0 ? "status-unpaid" : ""}">${summary.unpaidCount}件</strong></p>
    </article>`).join("");

  const path = "/orders/personal_summary";
  const rows = orders.map((order) => `<tr class="clickable-row" data-href="/orders/${order.id}/edit" tabindex="0" role="link" aria-label="ページ ${order.page_number} の申込を編集">
      <td data-label="番号">${order.page_number}</td>
      <td data-label="奉納者名">${escapeHtml(order.offerer_name || "-")}</td>
      <td data-label="入力日">${shortDateFromTimestamp(order.created_at)}</td>
      <td data-label="FAX受信日">${shortDate(order.fax_received_on)}</td>
      <td data-label="種類">${multiline(formLabel(order.form_type))}</td>
      <td data-label="本数">${quantityLabel(order)}</td>
      <td data-label="金額">${amountLabel(order)}</td>
      <td data-label="入金状態">${paidBadge(order)}</td>
    </tr>`).join("");

  return `${personalHead()}
  <section class="card">
    <section class="personal-summary-overview">${cards}</section>
    <div class="table-wrap">
      <table class="stack-on-mobile personal-summary-table">
        <thead>
          <tr>
            <th>${sortLink(path, sort, "page_number", "番号")}</th>
            <th>${sortLink(path, sort, "offerer_name", "奉納者名")}</th>
            <th>${sortLink(path, sort, "created_at", "入力日")}</th>
            <th>${sortLink(path, sort, "fax_received_on", "FAX受信日")}</th>
            <th>${sortLink(path, sort, "form_type", "種類")}</th>
            <th>本数</th>
            <th>金額</th>
            <th>${sortLink(path, sort, "paid", "入金状態")}</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </section>`;
}

function personalHead(): string {
  return `<section class="page-head">
    <div>
      <h2>個別集計</h2>
      <p class="section-lead">入力者ごとの実績と、申込明細を時系列で確認します。</p>
    </div>
  </section>`;
}

export function renderProcessingStatus(
  title: string,
  groups: Array<{ label: string; orders: OrderRecord[] }>,
  sort: Sort,
  formType: string | null,
): string {
  const path = "/orders/processing_status";
  const extra: Record<string, string> = formType ? { form_type: formType } : {};
  const head = (column: SortColumn, label: string) => sortLink(path, sort, column, label, extra);

  const sections = groups.map((group) => {
    const rows = group.orders.map((order) => `<tr class="clickable-row" data-href="/orders/${order.id}/edit" tabindex="0" role="link" aria-label="番号 ${order.page_number} の申込を編集">
        <td data-label="番号">${order.page_number}</td>
        <td data-label="奉納者名">${escapeHtml(order.offerer_name || "-")}</td>
        <td data-label="伝道会名">${escapeHtml(order.fellowship_name)}</td>
        <td data-label="FAX受信日">${shortDate(order.fax_received_on)}</td>
        <td data-label="奉納日">${shortDate(order.dedication_on)}</td>
        <td data-label="種類">${multiline(formLabel(order.form_type))}</td>
        <td data-label="通し番号" class="text-right">${escapeHtml(serialNumberRangeLabel(order) ?? "-")}</td>
        <td data-label="本数" class="text-right">${quantityLabel(order)}</td>
        <td data-label="金額" class="text-right">${amountLabel(order)}</td>
        <td data-label="入金状態">${paidBadge(order)}</td>
        <td data-label="入力日">${shortDateFromTimestamp(order.created_at)}</td>
      </tr>`).join("");

    return `<section class="order-group">
      <header class="order-group-header">
        <h3>${multiline(group.label)}</h3>
        <p>${group.orders.length}件</p>
      </header>
      <div class="table-wrap">
        <table class="stack-on-mobile orders-table processing-status-table">
          <colgroup>
            <col class="orders-page-column"><col class="orders-offerer-column"><col class="orders-fellowship-column">
            <col class="orders-date-column"><col class="orders-date-column"><col class="orders-type-column">
            <col class="orders-serial-column"><col class="orders-quantity-column"><col class="orders-amount-column">
            <col class="orders-status-column"><col class="orders-date-column">
          </colgroup>
          <thead>
            <tr>
              <th>${head("page_number", "番号")}</th>
              <th>${head("offerer_name", "奉納者名")}</th>
              <th>伝道会名</th>
              <th>${head("fax_received_on", "FAX受信日")}</th>
              <th>${head("dedication_on", "奉納日")}</th>
              <th>${head("form_type", "種類")}</th>
              <th class="text-right">通し番号</th>
              <th class="text-right">本数</th>
              <th class="text-right">金額</th>
              <th>${head("paid", "入金状態")}</th>
              <th>${head("created_at", "入力日")}</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </section>`;
  }).join("");

  return `<section class="page-head">
    <div>
      <h2>${escapeHtml(title)}</h2>
      <p class="section-lead">申込書種類ごとに処理状況を確認します。</p>
    </div>
  </section>
  <section class="card">${groups.length > 0 ? sections : EMPTY}</section>`;
}

export function renderOrderShow(order: OrderRecord): string {
  return `<section class="page-head">
    <div>
      <h2>申込詳細</h2>
      <p class="section-lead">FAX 1枚分の入力内容です。</p>
    </div>
    <div class="page-head-actions">
      <a href="/orders/new" class="secondary-link">新規登録</a>
      <a href="/orders" class="secondary-link">一覧へ戻る</a>
    </div>
  </section>
  <section class="card">
    <div class="form-two-columns">
      <div class="sheet-grid">
        ${readonlyPair("奉納者", escapeHtml(order.offerer_name || "-"))}
        ${readonlyPair("奉納日", shortDate(order.dedication_on))}
        ${readonlyPair("種類", escapeHtml(formLabel(order.form_type).replaceAll("\n", "")))}
        ${readonlyPair("伝道会名", escapeHtml(`${order.fellowship_code} ${order.fellowship_name}`))}
        ${readonlyPair("FAX受信日", shortDate(order.fax_received_on))}
      </div>
      <div class="sheet-grid">
        ${readonlyPair("ページ番号", String(order.page_number), true)}
        ${readonlyPair("通し番号", escapeHtml(serialNumberRangeLabel(order) ?? "-"), true)}
        ${readonlyPair("合計本数", quantityLabel(order))}
        ${readonlyPair("合計金額", amountLabel(order))}
        <div class="sheet-pair">
          <div class="sheet-label">入金状態</div>
          <div class="sheet-value sheet-readonly">
            <div class="payment-choices payment-choices-static">
              <span class="payment-choice payment-choice-static">
                <span class="payment-check payment-check-static${order.paid ? "" : " payment-check-static-unchecked"}"></span>
                <span class="payment-choice-text${order.paid ? "" : " status-unpaid"}">${order.paid ? "入金済み" : "未入金"}</span>
              </span>
            </div>
          </div>
        </div>
        ${readonlyPair("入力者", "管理者")}
      </div>
    </div>
    <div class="form-actions">
      <a href="/orders/${order.id}/edit" class="primary-button">編集する</a>
    </div>
  </section>`;
}

function readonlyPair(label: string, valueHtml: string, right = false): string {
  return `<div class="sheet-pair">
    <div class="sheet-label">${label}</div>
    <div class="sheet-value sheet-readonly${right ? " sheet-value-right" : ""}">${valueHtml}</div>
  </div>`;
}

/** フォームに出す値 (保存前の入力値も含む) */
export type OrderFormValues = {
  id: number | null;
  offererName: string;
  dedicationOn: string;
  formType: string;
  fellowshipId: number | null;
  fellowshipCode: string;
  fellowshipName: string;
  fellowshipQuery: string;
  faxReceivedOn: string;
  pageNumber: string;
  serialNumberStart: string;
  serialNumberEnd: string;
  paid: boolean;
  /** 保存済みの伝道会 (Rails の order.fellowship_was 相当。編集時の data-original-*) */
  originalFellowshipId: number | null;
  originalFellowshipCode: string;
};

export function renderOrderForm(values: OrderFormValues, errors: string[]): string {
  const persisted = values.id != null;
  const title = persisted ? "申込編集" : "申込入力";
  const lead = persisted
    ? "登録済みの申込内容を編集します。"
    : "FAX 1枚分をそのまま入力します。伝道会コードは新コードで選択します。";
  const action = persisted ? `/orders/${values.id}` : "/orders";
  const submitLabel = persisted ? "申込を更新" : "申込を登録";

  const errorBox = errors.length > 0
    ? `<div class="error-box">
        <h3>入力内容を確認してください</h3>
        <ul>${errors.map((error) => `<li>${escapeHtml(error)}</li>`).join("")}</ul>
      </div>`
    : "";

  const formTypeChoices = formTypes.map((formType) => `<label class="form-type-choice">
      <input type="radio" value="${formType}" name="order[form_type]" id="order_form_type_${formType}" data-form-type-choice${values.formType === formType ? " checked" : ""}>
      <span>${escapeHtml(formDefinitions[formType].plainLabel)}</span>
    </label>`).join("");

  const unitPrices = Object.fromEntries(formTypes.map((formType) => [formType, formDefinitions[formType].unitPrice]));
  const unitPrice = formDefinitions[values.formType as keyof typeof formDefinitions]?.unitPrice
    ?? formDefinitions.wish_fulfillment_staff.unitPrice;

  const start = Number(values.serialNumberStart);
  const end = Number(values.serialNumberEnd);
  const computable = values.serialNumberStart !== "" && values.serialNumberEnd !== "" && Number.isInteger(start) && Number.isInteger(end);
  const quantity = computable ? end - start + 1 : null;

  const selected = values.fellowshipId != null && values.fellowshipCode
    ? `<button type="button" class="search-result active">${escapeHtml(`${values.fellowshipCode} ${values.fellowshipName}`)}</button>`
    : "<span>未選択</span>";

  const deleteForm = persisted
    ? `<form method="post" action="/orders/${values.id}/delete" class="delete-order-form" data-confirm="この申込を削除します。よろしいですか？">
        <input type="submit" value="削除" class="danger-button">
      </form>`
    : "";

  return `<section class="page-head">
    <div>
      <h2>${title}</h2>
      <p class="section-lead">${lead}</p>
    </div>
    ${persisted ? `<a href="/orders" class="secondary-link">一覧へ戻る</a>` : ""}
  </section>
  <section class="card" data-order-form data-fellowships-url="/fellowships" data-unit-prices="${escapeAttr(JSON.stringify(unitPrices))}">
    <form method="post" action="${action}" class="stack-form" accept-charset="UTF-8">
      ${errorBox}
      <div class="form-two-columns">
        <div class="sheet-grid">
          <div class="sheet-pair">
            <div class="sheet-label">奉納者</div>
            <div class="sheet-value"><div class="field compact-field">
              <input type="text" name="order[offerer_name]" id="order_offerer_name" value="${escapeAttr(values.offererName)}" placeholder="氏名を入力" autocomplete="off">
            </div></div>
          </div>
          <div class="sheet-pair">
            <div class="sheet-label">奉納日</div>
            <div class="sheet-value"><div class="field compact-field">
              <input type="date" name="order[dedication_on]" id="order_dedication_on" value="${escapeAttr(values.dedicationOn)}">
            </div></div>
          </div>
          <div class="sheet-pair">
            <div class="sheet-label">種類</div>
            <div class="sheet-value"><div class="form-type-choices">${formTypeChoices}</div></div>
          </div>
          <div class="sheet-pair">
            <div class="sheet-label">伝道会名</div>
            <div class="sheet-value">
              <div class="field compact-field fellowship-field">
                <input id="fellowship-code-search" name="order[fellowship_query]" type="text" value="${escapeAttr(values.fellowshipQuery)}" placeholder="コードまたは伝道会名" autocomplete="off" data-fellowship-search-input>
                <input type="hidden" name="order[fellowship_id]" value="${values.fellowshipId ?? ""}" data-fellowship-search-target="hidden">
                <input type="hidden" value="${values.originalFellowshipId ?? ""}" data-original-fellowship-id>
                <input type="hidden" value="${escapeAttr(values.originalFellowshipCode)}" data-original-fellowship-code>
                <div class="selected-fellowship" data-selected-fellowship>${selected}</div>
                <div class="search-results" data-fellowship-results></div>
              </div>
            </div>
          </div>
          <div class="sheet-pair">
            <div class="sheet-label">FAX受信日</div>
            <div class="sheet-value"><div class="field compact-field">
              <input type="date" name="order[fax_received_on]" id="order_fax_received_on" value="${escapeAttr(values.faxReceivedOn)}">
            </div></div>
          </div>
        </div>

        <div class="sheet-grid">
          <div class="sheet-pair">
            <div class="sheet-label">ページ番号</div>
            <div class="sheet-value sheet-value-right"><div class="field compact-field">
              <input type="number" name="order[page_number]" id="order_page_number" value="${escapeAttr(values.pageNumber)}" min="1" required>
            </div></div>
          </div>
          <div class="sheet-pair">
            <div class="sheet-label">通し番号</div>
            <div class="sheet-value sheet-range sheet-value-right">
              <div class="field compact-field">
                <input type="number" name="order[serial_number_start]" id="order_serial_number_start" value="${escapeAttr(values.serialNumberStart)}" min="0" step="1" data-quantity-calc-input>
              </div>
              <span class="sheet-range-separator">〜</span>
              <div class="field compact-field">
                <input type="number" name="order[serial_number_end]" id="order_serial_number_end" value="${escapeAttr(values.serialNumberEnd)}" min="0" step="1" data-quantity-calc-input>
              </div>
            </div>
          </div>
          <div class="sheet-pair">
            <div class="sheet-label">合計本数</div>
            <div class="sheet-value"><div class="derived-value" data-total-quantity-display>${quantity == null ? "未計算" : `${quantity} 本`}</div></div>
          </div>
          <div class="sheet-pair">
            <div class="sheet-label">合計金額</div>
            <div class="sheet-value"><div class="derived-value" data-total-amount-display data-unit-price="${unitPrice}">${quantity == null ? "未計算" : yen(quantity * unitPrice)}</div></div>
          </div>
          <div class="sheet-pair">
            <div class="sheet-label">入金状態</div>
            <div class="sheet-value">
              <div class="payment-choices">
                <label class="payment-choice">
                  <input type="radio" value="true" name="order[paid]" id="order_paid_true"${values.paid ? " checked" : ""}>
                  <span class="payment-check"></span>
                  <span class="payment-choice-text">入金済み</span>
                </label>
                <label class="payment-choice">
                  <input type="radio" value="false" name="order[paid]" id="order_paid_false"${values.paid ? "" : " checked"}>
                  <span class="payment-check"></span>
                  <span class="payment-choice-text">未入金</span>
                </label>
              </div>
            </div>
          </div>
          <div class="sheet-pair">
            <div class="sheet-label">入力者</div>
            <div class="sheet-value sheet-readonly">管理者</div>
          </div>
        </div>
      </div>
      <div class="form-actions${persisted ? " form-actions-split" : ""}">
        ${persisted ? "<span></span>" : ""}
        <input type="submit" value="${submitLabel}" class="primary-button">
      </div>
    </form>
    ${deleteForm}
  </section>`;
}
