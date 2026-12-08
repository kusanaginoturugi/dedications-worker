import type { FellowshipRow } from "../domain/fellowships";
import { escapeAttr, escapeHtml } from "../lib/format";

export function renderFellowships(all: FellowshipRow[], isAdmin: boolean): string {
  const enabled = all.filter((row) => row.enabled === 1);
  const enabledRows = enabled.map((row) => `<tr>
      <td>${escapeHtml(row.code)}</td>
      <td>${escapeHtml(row.old_code ?? "")}</td>
      <td>${escapeHtml(row.name)}</td>
    </tr>`).join("");

  const checkboxes = all.map((row) => `<label class="fellowship-enabled-item">
      <input type="checkbox" name="enabled[]" id="enabled_${row.id}" value="${row.id}"${row.enabled === 1 ? " checked" : ""}>
      <span class="code-mono">${escapeHtml(row.code)}</span>
      <span>${escapeHtml(row.name)}</span>
    </label>`).join("");

  const sync = isAdmin
    ? `<details class="card masters-sync">
        <summary>マスタ連携 (普段は閉じておく)</summary>
        <div class="masters-sync-actions">
          <form method="post" action="/fellowships/sync" class="button_to">
            <button type="submit" class="primary-button" data-submits-with="同期中…">マスタ同期</button>
          </form>
          <p class="section-lead">osystem-masters から伝道会一覧を取得して、dedications の fellowships に反映する。enabled は触らない。</p>
        </div>
        <form method="post" action="/fellowships/bulk_update_enabled" class="masters-sync-form">
          <p class="section-lead">注文書で選択させたい伝道会にチェックを入れて「対象を保存」を押す。チェックを外しても master 側は変わらない。</p>
          <div class="fellowship-enabled-list">${checkboxes}</div>
          <input type="submit" value="対象を保存" class="primary-button" data-submits-with="保存中…">
        </form>
      </details>`
    : "";

  return `<div class="page-head">
    <h2>伝道会管理</h2>
    <p class="section-lead">注文書で選択できる伝道会を絞り込みます。マスタは osystem-masters が source of truth です。</p>
  </div>
  <div class="card">
    <h2>現在の対象 (enabled)</h2>
    <div class="table-wrap">
      <table>
        <thead><tr><th>code</th><th>old_code</th><th>name</th></tr></thead>
        <tbody>${enabledRows}</tbody>
      </table>
    </div>
  </div>
  ${sync}`;
}

export type UserRow = { id: number; email: string; name: string; is_admin: number };

export function renderUsers(users: UserRow[]): string {
  const rows = users.map((user) => {
    const displayName = user.name || user.email;
    return `<tr class="clickable-row" data-href="/users/${user.id}/edit" tabindex="0" role="link" aria-label="${escapeAttr(displayName)}を編集">
      <td data-label="名前">${escapeHtml(displayName)}</td>
      <td data-label="メールアドレス">${escapeHtml(user.email)}</td>
      <td data-label="権限">${user.is_admin ? "管理者" : "一般"}</td>
    </tr>`;
  }).join("");

  return `<section class="page-head">
    <div>
      <h2>ユーザー一覧</h2>
      <p class="section-lead">管理者のみユーザー情報を編集できます。</p>
    </div>
    <a href="/users/new" class="primary-link">ユーザー追加</a>
  </section>
  <section class="card">
    <div class="table-wrap">
      <table class="stack-on-mobile">
        <thead><tr><th>名前</th><th>メールアドレス</th><th>権限</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
  </section>`;
}

export type UserFormValues = { id: number | null; name: string; email: string; isAdmin: boolean };

export function renderUserForm(values: UserFormValues, errors: string[]): string {
  const persisted = values.id != null;
  const errorBox = errors.length > 0
    ? `<div class="error-box">
        <h3>入力内容を確認してください</h3>
        <ul>${errors.map((error) => `<li>${escapeHtml(error)}</li>`).join("")}</ul>
      </div>`
    : "";

  return `<section class="page-head">
    <div>
      <h2>${persisted ? "ユーザー編集" : "ユーザー追加"}</h2>
      <p class="section-lead">${persisted ? "ユーザー情報と管理者権限を更新します。" : "新しい利用者を登録します。"}</p>
    </div>
    <a href="/users" class="secondary-link">ユーザー一覧へ戻る</a>
  </section>
  <section class="card">
    <form method="post" action="${persisted ? `/users/${values.id}` : "/users"}" class="stack-form">
      ${errorBox}
      <div class="two-column-grid">
        <div class="field">
          <label for="user_name">名前</label>
          <input type="text" name="user[name]" id="user_name" value="${escapeAttr(values.name)}" required>
        </div>
        <div class="field">
          <label for="user_email">メールアドレス</label>
          <input type="email" name="user[email]" id="user_email" value="${escapeAttr(values.email)}" required>
        </div>
        <div class="field checkbox-field toggle-field full-width">
          <span class="field-label">権限</span>
          <label class="toggle-label">
            <input name="user[is_admin]" type="hidden" value="0">
            <input type="checkbox" value="1" name="user[is_admin]" id="user_is_admin"${values.isAdmin ? " checked" : ""}>
            <span>管理者</span>
          </label>
        </div>
        <p class="section-lead full-width">サインインは Authentik で行います。管理者権限は Authentik のグループ (myouou-admins / dedications-admin) でサインインのたびに上書きされます。</p>
      </div>
      <div class="form-actions">
        <input type="submit" value="${persisted ? "ユーザーを更新" : "ユーザーを作成"}" class="primary-button">
      </div>
    </form>
  </section>`;
}
