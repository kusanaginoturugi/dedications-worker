import type { Flash } from "../types";
import { layout } from "./layout";

export function renderSignIn(params: { flash: Flash | null; configured: boolean }): string {
  const action = params.configured
    ? `<a href="/auth/authentik" class="primary-button">Authentikでサインイン</a>`
    : `<p class="section-lead">Authentik の設定 (AUTHENTIK_CLIENT_ID / AUTHENTIK_CLIENT_SECRET) がまだありません。</p>`;

  return layout("サインイン", `<section class="card narrow-card">
    <h2>サインイン</h2>
    <p class="section-lead">申込入力はサインイン済みユーザーのみ利用できます。</p>
    ${action}
  </section>`, { currentUser: null, currentEvent: null, flash: params.flash });
}
