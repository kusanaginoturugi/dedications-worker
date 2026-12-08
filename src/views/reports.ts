import type { DedicationRow, InventoryRow, PreEventRow, ProxyRow, Totals } from "../domain/reports";
import { INVENTORY_CHECK_FIELDS, PROXY_REFUND_NOTE, REPORT_CONTACT } from "../domain/reports";
import { amountOrBlank, escapeAttr, escapeHtml, fullWidthDigits, yen } from "../lib/format";

const REPORT_HEADERS = ["道具名", "奉納料", "奉納数", "売上", "還付金", "聖院還付分", "弥勒寺", "弥勒寺入金分"];

function reportActions(savePath: string | null, basePath: string, asForm: boolean): string {
  if (!asForm) {
    return `<div class="page-head-actions no-print report-actions">
      <a href="${escapeAttr(`${basePath}.csv`)}" class="secondary-button">CSV</a>
      <a href="${escapeAttr(`${basePath}.pdf`)}" class="secondary-button">PDF保存</a>
    </div>`;
  }
  // 保存前の入力値で CSV / PDF を出せるよう、同じフォームを GET で送る (Rails と同じ)
  return `<div class="page-head-actions no-print report-actions">
    ${savePath ? `<button class="primary-button" type="submit">保存</button>` : ""}
    <button class="secondary-button" type="submit" formmethod="get" formaction="${escapeAttr(`${basePath}.csv`)}">CSV</button>
    <button class="secondary-button" type="submit" formmethod="get" formaction="${escapeAttr(`${basePath}.pdf`)}">PDF保存</button>
  </div>`;
}

export function renderPreEvent(rows: PreEventRow[], totals: Totals): string {
  const body = rows.map((row, index) => `<tr data-row="${index}" data-unit-price="${row.unitPrice}" data-refund-unit="${row.refundUnit}" data-miroku-unit="${row.mirokuUnit}">
      <td>${escapeHtml(row.plainLabel)}</td>
      <td class="text-right">${yen(row.unitPrice)}</td>
      <td><input type="number" min="0" value="${row.quantity}" name="quantities[${index}]" class="report-input" data-quantity-input></td>
      <td class="text-right" data-sales-display>${yen(row.sales)}</td>
      <td class="text-right">${yen(row.refundUnit)}</td>
      <td class="text-right" data-seiin-amount-display>${yen(row.seiinAmount)}</td>
      <td class="text-right">${yen(row.mirokuUnit)}</td>
      <td class="text-right" data-miroku-amount-display>${yen(row.mirokuAmount)}</td>
    </tr>`).join("");

  return `<form id="pre-event-report-form" action="/reports/pre_event" method="post">
    <section class="page-head">
      <div>
        <h2>帳票: 前夜祭・当日</h2>
        <p class="section-lead">還付.ods の「前夜祭・当日」シート相当です。奉納数を入力すると自動計算されます。</p>
      </div>
      ${reportActions("/reports/pre_event", "/reports/pre_event", true)}
    </section>
    <section class="card" data-pre-event-report>
      <div class="table-wrap">
        <table class="report-table">
          <thead>
            <tr>
              <th>道具名</th><th>奉納料</th><th class="pre-event-quantity-column">奉納数</th><th>売上</th>
              <th>還付金</th><th>聖院還付分</th><th>弥勒寺</th><th>弥勒寺入金分</th>
            </tr>
          </thead>
          <tbody>${body}</tbody>
          <tfoot>
            <tr class="total-row">
              <td colspan="2">合計</td>
              <td>-</td>
              <td class="text-right" data-total-sales>${yen(totals.sales)}</td>
              <td>-</td>
              <td class="text-right" data-total-seiin>${yen(totals.seiinAmount)}</td>
              <td>-</td>
              <td class="text-right" data-total-miroku>${yen(totals.mirokuAmount)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </section>
  </form>`;
}

function proxySummaryRows(proxy: Totals, preEvent: Totals, grand: Totals, live: boolean): string {
  const attr = (name: string) => (live ? ` ${name}` : "");
  return `<tr class="proxy-summary-row">
      <td></td>
      <th colspan="2">② 代理奉納合計</th>
      <td class="text-right"${attr("data-proxy-total-sales")}>${yen(proxy.sales)}</td>
      <th class="proxy-summary-note">※聖院分<br>として<br>入金</th>
      <td class="text-right"${attr("data-proxy-total-seiin")}>${yen(proxy.seiinAmount)}</td>
      <th class="proxy-summary-note">弥勒寺分</th>
      <td class="text-right"${attr("data-proxy-total-miroku")}>${yen(proxy.mirokuAmount)}</td>
    </tr>
    <tr class="proxy-summary-row">
      <td></td>
      <th colspan="2">①前日・当日売上合計</th>
      <td class="text-right">${yen(preEvent.sales)}</td>
      <th class="proxy-summary-note">聖院分</th>
      <td class="text-right">${yen(preEvent.seiinAmount)}</td>
      <th class="proxy-summary-note">弥勒寺分</th>
      <td class="text-right">${yen(preEvent.mirokuAmount)}</td>
    </tr>
    <tr class="proxy-summary-row">
      <td></td>
      <th colspan="2">地護摩供売上総合計（①＋②）</th>
      <td class="text-right"${attr("data-grand-total-sales")}>${yen(grand.sales)}</td>
      <th class="proxy-summary-note">聖院還付<br>合計</th>
      <td class="text-right"${attr("data-grand-total-seiin")}>${yen(grand.seiinAmount)}</td>
      <th class="proxy-summary-note">弥勒寺分<br>合計</th>
      <td class="text-right"${attr("data-grand-total-miroku")}>${yen(grand.mirokuAmount)}</td>
    </tr>`;
}

export type ProxyInventoryView = {
  eventName: string;
  rows: ProxyRow[];
  proxyTotals: Totals;
  preEventTotals: Totals;
  grandTotals: Totals;
  inventoryRows: InventoryRow[];
};

export function renderProxyInventory(view: ProxyInventoryView): string {
  const body = view.rows.map((row, index) => `<tr data-row="${index}" data-unit-price="${row.unitPrice}" data-quantity="${row.quantity ?? ""}" data-refund-unit="${row.refundUnit ?? ""}" data-miroku-unit="${row.mirokuUnit ?? ""}">
      <td>${escapeHtml(row.label)}</td>
      <td class="text-right">${amountOrBlank(row.unitPrice)}</td>
      ${row.formType
        ? `<td class="text-right" data-auto-quantity-display>${amountOrBlank(row.quantity)}</td>`
        : `<td><input type="number" min="0" value="${row.quantity ?? ""}" name="quantities[${index}]" class="report-input proxy-quantity-input" data-quantity-input></td>`}
      <td class="text-right" data-sales-display>${amountOrBlank(row.sales)}</td>
      <td class="text-right">${amountOrBlank(row.refundUnit)}</td>
      <td class="text-right" data-seiin-amount-display>${amountOrBlank(row.seiinAmount)}</td>
      <td class="text-right">${amountOrBlank(row.mirokuUnit)}</td>
      <td class="text-right" data-miroku-amount-display>${amountOrBlank(row.mirokuAmount)}</td>
    </tr>`).join("");

  const inventory = view.inventoryRows.map((row, index) => `<tr>
      <td>${escapeHtml(row.label)}</td>
      ${INVENTORY_CHECK_FIELDS.map((field) => field === "stock_count" && row.stockSlash
        ? `<td class="text-center inventory-check-slash">／</td>`
        : `<td><input type="number" min="0" value="${row[field] ?? ""}" name="inventory_checks[${index}][${field}]" class="report-input inventory-check-input"></td>`).join("")}
    </tr>`).join("");

  return `<form id="proxy-inventory-report-form" action="/reports/proxy_inventory" method="post">
    <section class="page-head">
      <div>
        <h2>帳票: 代理・在庫</h2>
        <p class="section-lead">聖明王院 ${escapeHtml(view.eventName)}八大明王護摩供 売上表</p>
      </div>
      ${reportActions("/reports/proxy_inventory", "/reports/proxy_inventory", true)}
    </section>
    <section class="card proxy-inventory-sheet" data-proxy-inventory-report data-pre-event-sales="${view.preEventTotals.sales}" data-pre-event-seiin="${view.preEventTotals.seiinAmount}" data-pre-event-miroku="${view.preEventTotals.mirokuAmount}">
      <header class="report-document-head">
        <div>
          <h3>表② 代理奉納</h3>
          <p>地方代理＝護摩センター振込分。代理奉納分は表②に記入します。</p>
        </div>
      </header>
      <div class="table-wrap">
        <table class="report-table proxy-report-table">
          <thead>
            <tr>
              <th>道具名</th>${REPORT_HEADERS.slice(1).map((header) => `<th class="text-right">${header}</th>`).join("")}
            </tr>
          </thead>
          <tbody>${body}</tbody>
          <tfoot>${proxySummaryRows(view.proxyTotals, view.preEventTotals, view.grandTotals, true)}</tfoot>
        </table>
      </div>
      <p class="report-note">${escapeHtml(PROXY_REFUND_NOTE)}</p>
      <h4 class="inventory-heading">道具数チェック</h4>
      <div class="table-wrap">
        <table class="report-table inventory-check-table">
          <thead>
            <tr>
              <th>道具名</th><th class="text-right">在庫数</th><th class="text-right">注文数(合計)</th>
              <th class="text-right">代理奉納数(合計)</th><th class="text-right">前日・当日売上数</th><th class="text-right">残数</th>
            </tr>
          </thead>
          <tbody>${inventory}</tbody>
        </table>
      </div>
      <p class="report-contact">報告担当者：${REPORT_CONTACT.name}　連絡先：${REPORT_CONTACT.phone}</p>
    </section>
  </form>`;
}

function dedicationTable(rows: DedicationRow[]): string {
  const body = rows.map((row) => {
    if (row.isBlank) return `<tr class="blank-row"><td colspan="4">&nbsp;</td></tr>`;
    return `<tr class="${row.isTotal ? "total-row" : ""}">
      <td>${escapeHtml(row.name)}</td>
      <td class="text-right">${row.paidCount}</td>
      <td class="text-right ${row.unpaidCount > 0 ? "status-unpaid" : ""}">${row.unpaidCount}</td>
      <td class="text-right">${row.totalCount} 本</td>
    </tr>`;
  }).join("");

  return `<section>
    <table class="report-table report-table-compact">
      <colgroup>
        <col class="dedication-name-column"><col class="dedication-count-column">
        <col class="dedication-count-column"><col class="dedication-total-column">
      </colgroup>
      <thead>
        <tr><th>伝道会</th><th class="text-right">入金済み</th><th class="text-right">未入金</th><th class="text-right">合計本数</th></tr>
      </thead>
      <tbody>${body}</tbody>
    </table>
  </section>`;
}

export function renderDedicationCounts(title: string, basePath: string, left: DedicationRow[], right: DedicationRow[]): string {
  return `<section class="page-head">
    <div><h2>帳票: ${escapeHtml(title)}</h2></div>
    ${reportActions(null, basePath, false)}
  </section>
  <section class="card dedication-counts-sheet">
    <div class="counts-sheet-grid">
      ${dedicationTable(left)}
      ${dedicationTable(right)}
    </div>
  </section>`;
}

// ---- PDF 用の HTML (Rails の Prawn レイアウトに寄せる) ----

function pdfDocument(style: string, body: string): string {
  return `<!doctype html>
<html lang="ja">
<head>
  <meta charset="utf-8">
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      color: #000;
      font-family: "Noto Sans CJK JP", "Noto Sans JP", "IPAGothic", "Hiragino Sans", sans-serif;
    }
    h1 { margin: 0; font-weight: 700; }
    table { width: 100%; border-collapse: collapse; table-layout: fixed; }
    .r { text-align: right; }
    .c { text-align: center; }
    ${style}
  </style>
</head>
<body>${body}</body>
</html>`;
}

/** 前夜祭・当日 (Rails generate_full_page_table_pdf) */
export function preEventPdfHtml(rows: PreEventRow[], totals: Totals): string {
  const widths = [23, 11, 9, 12, 11, 12, 10, 12];
  const body = rows.map((row) => `<tr>
      <td>${escapeHtml(row.plainLabel)}</td><td class="r">${yen(row.unitPrice)}</td><td class="r">${row.quantity}</td>
      <td class="r">${yen(row.sales)}</td><td class="r">${yen(row.refundUnit)}</td><td class="r">${yen(row.seiinAmount)}</td>
      <td class="r">${yen(row.mirokuUnit)}</td><td class="r">${yen(row.mirokuAmount)}</td>
    </tr>`).join("");

  return pdfDocument(`
    h1 { font-size: 18pt; margin-bottom: 6pt; }
    p.lead { font-size: 10pt; margin: 0 0 12pt; }
    th, td { font-size: 10pt; padding: 8pt 5pt; border-bottom: 1px solid #d7dfef; height: 38pt; vertical-align: middle; }
    th { background: #f3e6f2; font-weight: 700; text-align: left; }
    th:not(:first-child) { text-align: right; }
    tr.total td { background: #f3e6f2; font-weight: 700; }
  `, `<h1>帳票: 前夜祭・当日</h1>
  <p class="lead">還付.ods の「前夜祭・当日」シート相当です。</p>
  <table>
    <colgroup>${widths.map((width) => `<col style="width:${width}%">`).join("")}</colgroup>
    <thead><tr>${REPORT_HEADERS.map((header) => `<th>${header}</th>`).join("")}</tr></thead>
    <tbody>${body}
      <tr class="total">
        <td>合計</td><td class="r">-</td><td class="r">-</td><td class="r">${yen(totals.sales)}</td>
        <td class="r">-</td><td class="r">${yen(totals.seiinAmount)}</td><td class="r">-</td><td class="r">${yen(totals.mirokuAmount)}</td>
      </tr>
    </tbody>
  </table>`);
}

function pdfNumber(value: number | null): string {
  return value == null ? "" : String(value);
}

/** 代理・在庫 (Rails generate_proxy_inventory_pdf) */
export function proxyInventoryPdfHtml(view: ProxyInventoryView): string {
  const body = view.rows.map((row) => `<tr>
      <td>${escapeHtml(row.label)}</td><td class="r">${pdfNumber(row.unitPrice)}</td><td class="r">${pdfNumber(row.quantity)}</td>
      <td class="r">${pdfNumber(row.sales)}</td><td class="r">${pdfNumber(row.refundUnit)}</td><td class="r">${pdfNumber(row.seiinAmount)}</td>
      <td class="r">${pdfNumber(row.mirokuUnit)}</td><td class="r">${pdfNumber(row.mirokuAmount)}</td>
    </tr>`).join("");

  const summary = [
    ["② 代理奉納合計", view.proxyTotals, "※聖院分<br>として<br>入金", "弥勒寺分"],
    ["①前日・当日売上合計", view.preEventTotals, "聖院分", "弥勒寺分"],
    ["地護摩供売上総合計（①＋②）", view.grandTotals, "聖院還付<br>合計", "弥勒寺分<br>合計"],
  ] as const;
  const summaryRows = summary.map(([label, totals, seiinNote, mirokuNote]) => `<tr class="sum">
      <td></td><td>${label}</td><td></td><td class="r">${yen(totals.sales)}</td>
      <td class="c">${seiinNote}</td><td class="r">${yen(totals.seiinAmount)}</td>
      <td class="c">${mirokuNote}</td><td class="r">${yen(totals.mirokuAmount)}</td>
    </tr>`).join("");

  const inventory = view.inventoryRows.map((row) => `<tr>
      <td>${escapeHtml(row.label)}</td>
      <td class="r">${row.stockSlash ? "／" : pdfNumber(row.stock_count)}</td>
      <td class="r">${pdfNumber(row.order_total)}</td>
      <td class="r">${pdfNumber(row.proxy_quantity)}</td>
      <td class="r">${pdfNumber(row.pre_event_quantity)}</td>
      <td class="r">${pdfNumber(row.remaining_count)}</td>
    </tr>`).join("");

  return pdfDocument(`
    h1 { font-size: 14pt; margin-bottom: 4pt; }
    p { margin: 0; }
    .small { font-size: 8.5pt; margin-bottom: 6pt; }
    .note { font-size: 7.5pt; margin: 8pt 0; }
    h2 { font-size: 10pt; font-weight: 700; margin: 0 0 4pt; }
    th, td { font-size: 8.2pt; padding: 4pt 3pt; border: 0.5pt solid #444; vertical-align: middle; overflow-wrap: anywhere; }
    thead th { background: #f3e6f2; font-weight: 700; text-align: left; }
    tr.sum td { background: #f3e6f2; font-weight: 700; }
    .contact { font-size: 9pt; text-align: right; margin-top: 8pt; }
  `, `<h1>聖明王院 ${escapeHtml(view.eventName)}八大明王護摩供 売上表</h1>
  <p class="small">代理奉納分は表②に記入（※各伝道会からの代理奉納報告書も一緒に提出をお願いします）</p>
  <h2>表② 代理奉納（地方代理＝護摩センター振込分）</h2>
  <table>
    <colgroup><col style="width:19%"><col style="width:13%"><col style="width:9%"><col style="width:12%"><col style="width:11%"><col style="width:12%"><col style="width:11%"><col style="width:13%"></colgroup>
    <thead><tr>${REPORT_HEADERS.map((header) => `<th>${header}</th>`).join("")}</tr></thead>
    <tbody>${body}${summaryRows}</tbody>
  </table>
  <p class="note">${escapeHtml(PROXY_REFUND_NOTE)}</p>
  <h2>道具数チェック</h2>
  <table>
    <thead><tr><th>道具名</th><th>在庫数</th><th>注文数(合計)</th><th>代理奉納数(合計)</th><th>前日・当日売上数</th><th>残数</th></tr></thead>
    <tbody>${inventory}</tbody>
  </table>
  <p class="contact">報告担当者：${REPORT_CONTACT.name}　連絡先：${REPORT_CONTACT.phone}</p>`);
}

/** 各種代理奉納 (Rails generate_dedication_counts_pdf)。左右2列を A4 1ページに収める */
export function dedicationCountsPdfHtml(title: string, left: DedicationRow[], right: DedicationRow[]): string {
  const rowCount = Math.max(left.length, right.length) + 1;
  const table = (rows: DedicationRow[]) => {
    const body = rows.map((row) => {
      if (row.isBlank) return `<tr><td>&nbsp;</td><td></td><td></td><td></td></tr>`;
      return `<tr class="${row.isTotal ? "total" : ""}">
        <td>${escapeHtml(row.name)}</td>
        <td class="r">${fullWidthDigits(row.paidCount)}</td>
        <td class="r">${fullWidthDigits(row.unpaidCount)}</td>
        <td class="r">${fullWidthDigits(row.totalCount)} 本</td>
      </tr>`;
    }).join("");
    return `<table>
      <colgroup><col style="width:32%"><col style="width:22%"><col style="width:22%"><col style="width:24%"></colgroup>
      <thead><tr><th>伝道会</th><th class="r">入金済み</th><th class="r">未入金</th><th class="r">合計本数</th></tr></thead>
      <tbody>${body}</tbody>
    </table>`;
  };

  // A4 (297mm) - 余白 4mm - 見出し約 12mm を行数で割る
  const rowHeightMm = ((297 - 4 - 14) / rowCount).toFixed(2);
  return pdfDocument(`
    h1 { font-size: 18pt; margin-bottom: 5pt; }
    .columns { display: flex; gap: 48pt; }
    .columns > table { flex: 1; }
    th, td { font-size: 11.2pt; padding: 0 1.8pt; height: ${rowHeightMm}mm; border-bottom: 1px solid #d7dfef; vertical-align: middle; white-space: nowrap; overflow: hidden; text-overflow: clip; }
    td:first-child { font-size: 9.5pt; }
    th { background: #f3e6f2; font-weight: 700; text-align: left; }
    tr.total td { font-size: 11.6pt; font-weight: 700; }
  `, `<h1>帳票: ${escapeHtml(title)}</h1>
  <div class="columns">${table(left)}${table(right)}</div>`);
}

