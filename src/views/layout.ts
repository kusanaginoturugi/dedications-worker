import { escapeAttr, escapeHtml } from "../lib/format";
import type { CurrentEvent, CurrentUser, Flash } from "../types";

export type LayoutContext = {
  currentUser: CurrentUser | null;
  currentEvent: CurrentEvent | null;
  flash: Flash | null;
};

const APP_TITLE = "八大明王護摩供代理奉納";

function menu(user: CurrentUser): string {
  const admin = user.isAdmin
    ? `<section>
        <h3>管理</h3>
        <a href="/users">ユーザー一覧</a>
        <a href="/users/new">ユーザー追加</a>
        <a href="/fellowships">伝道会管理</a>
      </section>`
    : "";

  return `<nav class="header-nav">
    <div class="menu-tree" data-menu-tree>
      <button type="button" class="secondary-link" data-menu-toggle aria-expanded="false" aria-controls="header-menu-panel">メニュー</button>
      <div class="menu-tree-panel" id="header-menu-panel" hidden>
        <section>
          <h3>申込</h3>
          <a href="/orders/new">FAX申込入力</a>
          <a href="/orders">申込一覧</a>
        </section>
        <section>
          <h3>集計</h3>
          <a href="/orders/processing_status">処理状況</a>
          <a href="/orders/personal_summary">個別集計</a>
        </section>
        <section>
          <h3>帳票</h3>
          <a href="/reports/pre_event">前夜祭・当日</a>
          <a href="/reports/proxy_inventory">代理・在庫</a>
          <a href="/reports/dedication_counts/wish_fulfillment_staff">八大明王如意棒</a>
          <a href="/reports/dedication_counts/sankai_ryuge_pillar">三會龍華之御柱</a>
          <a href="/reports/dedication_counts/sanki_reiboku">三期滅劫之霊木</a>
        </section>
        ${admin}
      </div>
    </div>
    <form method="post" action="/session/destroy" class="button_to">
      <button type="submit" class="ghost-button">サインアウト</button>
    </form>
  </nav>`;
}

export function layout(title: string | null, body: string, ctx: LayoutContext): string {
  const flash = ctx.flash
    ? `<p class="flash ${escapeAttr(ctx.flash.type)}">${escapeHtml(ctx.flash.message)}</p>`
    : "";

  return `<!DOCTYPE html>
<html lang="ja">
  <head>
    <title>${escapeHtml(title || APP_TITLE)}</title>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="mobile-web-app-capable" content="yes">
    <link rel="icon" href="/icon.png" type="image/png">
    <link rel="icon" href="/icon.svg" type="image/svg+xml">
    <link rel="apple-touch-icon" href="/icon.png">
    <link rel="stylesheet" href="/assets/app.css">
    <script src="/assets/app.js" defer></script>
  </head>
  <body>
    <div class="app-shell">
      <header class="app-header">
        <div>
          <p class="eyebrow">${escapeHtml(ctx.currentEvent?.name ?? "")}</p>
          <h1>${APP_TITLE}</h1>
        </div>
        ${ctx.currentUser ? menu(ctx.currentUser) : ""}
      </header>
      ${flash}
      <main>
        ${body}
      </main>
    </div>
  </body>
</html>`;
}
