# 作業記録

## 2026-06-21

- `dedications-worker` の初期構成を作成。
- Hono 本体 Worker `dedications-app` を追加。
- D1 初期 migration `migrations/0001_initial.sql` を追加。
- authentik ヘッダ前提の `requireUser` / `requireAdmin` middleware を追加。
- `orders` 一覧の最小表示を追加。
- `proxy_inventory` 帳票の HTML と PDF 呼び出し口を追加。
- Browser Run PDF 用 Worker `dedications-report-renderer` を追加。
- 移植計画、作業記録、引き継ぎを docs に保存。
- `npm install` を実行。`sharp` の native build 対応で `node-addon-api` と `node-gyp` を devDependency に追加。
- `npm run typecheck` が通ることを確認。
- D1 `dedications` を Cloudflare に作成し、`wrangler.jsonc` に `database_id` を反映。
- 初期 migration を local / remote D1 に適用。
- 開発用 seed `seeds/dev.sql` を追加し、local D1 に投入。
- `wrangler types` を実行。生成された runtime types を使う形に更新。
- local dev server で `GET /orders` を確認。auth ヘッダありは `200`、なしは `401`。
- local dev server で `GET /reports/proxy_inventory` を確認。
- `orders` の最小 CRUD を実装。
- local dev server で `GET /orders/new`, `POST /orders`, `GET /orders/:id/edit`, `POST /orders/:id`, `POST /orders/:id/delete` を確認。
- `page_number + form_type` 重複 validation が `422` を返すことを確認。
- `fellowships` の JSON 検索と HTML 管理画面を実装。
- `POST /fellowships/enabled` で enabled の一括更新を実装。
- local dev server で `GET /fellowships?format=json&query=10`, `GET /fellowships`, `POST /fellowships/enabled` を確認。
- PDF renderer Worker と app Worker を local 起動し、`REPORT_RENDERER` service binding が `[connected]` になることを確認。
- local PDF 生成は Browser Run の Chrome 再ダウンロードで長時間進まなかったため中断。
- app 側の PDF renderer 呼び出しに 30 秒 timeout を追加。
- `MASTERS_URL` を Worker vars に追加。
- `POST /fellowships/sync` を実装。osystem-masters の `/api/fellowships` から `id/code/old_code/name` を upsert し、`enabled` は触らない。
- local dev server で `POST /fellowships/sync` を確認。94 件同期、`updated_at: 2026-06-09 07:23:03`。
- dev seed を master ID 前提に修正し、同期後でも sample order が正しい fellowship を参照するようにした。
- Rails SQLite から D1 import SQL を生成する `scripts/export-rails-sqlite-to-d1-sql.sh` を追加。
- `/tmp` に Rails SQLite 互換 fixture DB を作成し、export SQL 生成と local D1 import を確認。
- import 検証後、`npm run db:seed:local` で local D1 を開発 seed 状態に戻した。
- `/home/onoue/src/osystem/dedications/storage/production.sqlite3` の実データで D1 import SQL を生成。
- 実データを local D1 に import し、件数一致を確認: users 2, fellowships 93, events 0, orders 251。
- local D1 で orders の user/fellowship 参照切れが 0 件であることを確認。
- local app で本番データの `GET /orders` と `GET /reports/proxy_inventory` が 200 を返すことを確認。
- D1 remote import が `BEGIN TRANSACTION` を受け付けないため、生成 SQL から `BEGIN TRANSACTION` / `COMMIT` を削除。
- `/tmp/dedications-production-d1-import.sql` を remote D1 に import。
- remote D1 の件数一致を確認: users 2, fellowships 93, events 0, orders 251。
- remote D1 で orders の user/fellowship 参照切れが 0 件であることを確認。

## 2026-10-24 セキュリティ点検

[www の共通手順](https://github.com/kusanaginoturugi/www/blob/main/docs/security-runbook.md) に沿って点検した。どちらの Worker も Cloudflare には未デプロイ (`wrangler deployments list` が `Worker does not exist`、workers.dev は 404) なので、外部から悪用された可能性はない。

- 認証: `requireUser` が `x-authentik-email` / `x-authentik-groups` をそのまま信用していた。Worker の URL に直接リクエストすれば、ヘッダを付けるだけで任意の利用者・管理者になれる。前段のプロキシが送る `x-auth-proxy-secret` が secret `AUTH_PROXY_SECRET` と一致したときだけヘッダを信用するようにした。secret が未設定なら 503 で拒否する。Cloudflare Access にする場合は、この確認を `Cf-Access-Jwt-Assertion` の JWT 検証に置き換える。
- 公開 URL: 両 Worker に `workers_dev: false` / `preview_urls: false` を設定。renderer は service binding からだけ呼ばれる。公開されると誰でも任意の HTML を Browser Run で PDF にできてしまう。
- CSRF: 前段のプロキシのセッション Cookie で他サイトから POST されるのを防ぐため、`hono/csrf` で Origin を確認する。
- ヘッダ: `hono/secure-headers` で CSP (`script-src 'none'`、`style-src` は layout の `<style>` のため `'unsafe-inline'`)、`Permissions-Policy` などを付ける。
- HTML 出力は `escapeHtml` / `escapeAttr` でエスケープ済み。fellowships の同期先は vars の固定 URL。
- npm audit (更新前): 16 件 (critical 1、high 14、moderate 1)。hono 4.12.26 → 4.13.13、@cloudflare/puppeteer 1.1.0 → 1.4.0、wrangler 4.103.0 → 4.152.0、`npm audit fix` で 10 件。
  - 残り (production): basic-ftp と extract-zip (high)。@cloudflare/puppeteer → @puppeteer/browsers の依存で、Node でブラウザを取得するときだけ使う。`wrangler deploy --dry-run` のバンドル (source map) に含まれないことを確認した。extract-zip は修正版がなく、basic-ftp の修正版は get-uri 6 の範囲外。CI はこの2つの advisory だけ除外し、バンドルに入っていないことも確認する。@cloudflare/puppeteer が @puppeteer/browsers の依存を外すか、修正版が範囲に入ったら除外をやめる。
  - 残り (dev): wrangler → miniflare → undici 7.29.1 (修正は 7.30.1)。ローカル開発だけで使う。wrangler の更新で解消する。
- GitHub: CI (typecheck、両 Worker の dry-run build、npm audit、週次実行)、CodeQL (actions / javascript-typescript)、Dependency Review、Dependabot (npm / github-actions、週次) を追加。Dependabot alerts を有効化。
- 検証: `wrangler dev` で、ヘッダだけ → 401、secret 違い → 401、secret 一致 → 200、secret 未設定 → 503、他オリジンからの POST → 403、同一オリジンの POST → 通過、レスポンスに CSP 等が付くことを確認。

## 2026-12-08 ws の advisory 対応

- CI の npm audit が ws 8.21.0 の [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) (high、pong 応答の上限なしによるメモリ枯渇) で失敗した。ws は @cloudflare/puppeteer と wrangler → miniflare の依存。
- `npm audit fix` で lockfile を更新: ws 8.21.0 → 8.23.1、hono 4.13.13 → 4.13.24 (moderate 5 件を解消)、wrangler 4.152.0 → 4.171.1。package.json は変更なし。
- 検証: typecheck、両 Worker の dry-run build、CI と同じ audit 判定 (除外以外の high 以上 0 件)、除外依存がバンドルに入っていないことを確認。
- 残り: basic-ftp と extract-zip の除外は継続。@cloudflare/puppeteer 2.0.1 は @puppeteer/browsers に依存しなくなったので、2 系へ上げれば除外をやめられる (破壊的変更なので別途対応)。

## 2026-12-08 @cloudflare/puppeteer 2 への更新

- @cloudflare/puppeteer 1.4.0 → 2.0.1。2 系は @puppeteer/browsers に依存しないので、basic-ftp と extract-zip が依存から消えた。`npm audit --omit=dev` は 0 件。
- CI の audit から basic-ftp / extract-zip の除外と、除外依存がバンドルに入っていないかの確認ステップを削除した。
- 2 系の型は runtime の `BrowserRun` 型を使うため、README の指示どおり `npm run cf-typegen` で `worker-configuration.d.ts` を再生成した (workerd 1.20260617.1 → 1.20261203.1)。renderer の `BROWSER: Fetcher` は 2 系の `BrowserWorker` 型を満たすのでコードは変更なし。
- 検証: typecheck、両 Worker の dry-run build、renderer を `wrangler dev` で起動して `POST /render/pdf` が 200 で日本語入りの PDF を返すことを確認。
- 残り (dev): node-gyp → tar (high)、glob / minimatch (moderate)。直すには node-gyp 13 への破壊的更新が要る。CI の audit は `--omit=dev` なので失敗しない。

## 2026-12-08 Rails 版との差分を埋めて公開準備

Rails 版 (`../dedications`、HEAD `1b7a68a`) と突き合わせたところ、Worker 版は 2026-06-21 の骨組みのままで、申込 CRUD の最小版・伝道会・代理在庫帳票の集計だけだった。足りなかったものを移植した。

- 認証: 前段プロキシのヘッダ (`x-authentik-*` + `AUTH_PROXY_SECRET`) をやめ、Rails 版と同じ Authentik OIDC (`/auth/authentik` → `/auth/callback`) にした。セッションは `SESSION_SECRET` で署名した Cookie (12 時間)。flash も Cookie。
- 公開: Worker 名を `dedications-app` → `dedications` にし、`workers_dev: true` で https://dedications.kusanaginoturugi.workers.dev に出す。preview URL は無効のまま。renderer は非公開のまま。
- D1: `0002_reports_and_authentik.sql` で `users.authentik_subject` と帳票入力値の3テーブル (`pre_event_quantities` / `proxy_inventory_quantities` / `inventory_check_quantities`) を追加。
- 申込: 詳細画面、種類タブ・合計カード・並べ替え・番号/通し番号の抜け表示つき一覧、個別集計、処理状況、伝道会のコード/名称検索入力、更新時に空欄の項目を残す処理、Rails と同じ検証。
- 帳票: 前夜祭・当日 (入力・保存)、代理・在庫 (手入力の奉納数と道具数チェックの保存)、各種代理奉納 (合計 / 種類別)。それぞれ HTML / CSV (Shift_JIS) / PDF。
- 管理: ユーザー一覧・追加・編集 (パスワード欄は Authentik なので無し)、伝道会の同期・対象更新は flash 付きで一覧に戻る形にした。
- 画面: Rails の `application.css` と `application.js`、各 view の `<style>` / `<script>` を `public/assets/` に集約。CSP は `script-src 'self'` (inline script なし)。
- Shift_JIS は依存を足さず、ランタイムの `TextDecoder("shift_jis")` から逆引き表を作って変換する (workerd で動作確認済み)。
- PDF の余白: Puppeteer は `pt` を受け付けないので、Prawn の pt 指定を mm に換算して渡す。

Rails と意図的に変えたところ:

- 代理・在庫の CSV / PDF ボタンは、保存前の入力値を GET で送る。Rails はこの `quantities[]` を前夜祭の奉納数として読んでしまい、①前日・当日の合計が狂う。Worker では代理奉納の手入力欄と道具数チェックにだけ当て、前夜祭は保存済みの値を使う。
- 日付 (今日の既定値、入力日) は JST。Rails は `config.time_zone` 未設定で UTC だった。
- 検証メッセージは日本語。Rails は rails-i18n が無いので数値系のメッセージが英語混じりだった。
- 伝道会検索候補の描画は `textContent` で行う (Rails は `innerHTML` に名称を埋めていた)。

検証 (local、`wrangler dev`):

- 全画面 200、未サインインは `/session/new` へ 303、他オリジンからの POST は 403。
- 申込の登録 (伝道会コード入力からの解決)、ページ番号重複・通し番号重複の 422、空欄更新で値が残ること、flash 表示。
- 前夜祭・代理在庫の保存 (範囲外 index・負数・不正 field を無視)、3種の CSV を CP932 として読めること、3種の PDF が A4 1 ページで出ること。
- Rails development DB から export → local D1 import で件数一致 (users 2 / fellowships 94 / events 1 / orders 2 / inventory_check 21)。

## 2026-12-08 本番デプロイ

- `dedications-report-renderer` をデプロイ、remote D1 に `0002` を適用。
- secret `SESSION_SECRET` (乱数) / `AUTHENTIK_CLIENT_ID` / `AUTHENTIK_CLIENT_SECRET` (Rails 本番と同じ値) を登録。
- Authentik `dedications-oidc` に Redirect URI `https://dedications.kusanaginoturugi.workers.dev/auth/callback` を追加 (管理画面で手作業)。
- Rails 本番 SQLite を `.backup` で取得 (orders の最終更新 2026-08-13) → export → remote D1 に import。件数一致: users 3 / fellowships 93 / events 1 / orders 257 / pre_event 16 / proxy_inventory 6 / inventory_check 27。
- `dedications` をデプロイ。https://dedications.kusanaginoturugi.workers.dev
- 外からの確認: `/health` 200、未サインインの `/orders` は `/session/new` へ 303、`/assets/app.css` 200、`/dev/sign_in` 404、`/auth/authentik` は workers.dev の callback で Authentik へ 302、他オリジンの POST は 403。
- 旧名 `dedications-app` の Worker は Cloudflare に存在しない (設定上の名前だけで、一度もデプロイされていなかった)。

## 2026-12-08 旧ホスト名のリダイレクト

- `dedications.showway.biz` (Rails 版) へのアクセスを、`showway.biz` ゾーンの Redirect Rule (シングルリダイレクト、管理画面で作成) で workers.dev へ 302 で飛ばす。
  - 条件 `(http.host eq "dedications.showway.biz")`、飛ばし先 `concat("https://dedications.kusanaginoturugi.workers.dev", http.request.uri.path)`、クエリ文字列は保持。
  - 管理画面に「プロキシされていない可能性」と警告が出たが、Tunnel 経由でプロキシされており問題なく効いた。
- Worker の route で飛ばす案は、wrangler の API トークンに `showway.biz` の Workers Routes 編集権限がなく失敗したので取りやめた (コードは元に戻した)。
- 確認: `/`, `/orders?tab=x`, `/reports/pre_event` がパスとクエリを保ったまま workers.dev へ 302。
- これで Rails 版にはこのホスト名で入れなくなった。

## 2026-12-08 Rails 版の停止

- 本番 (workers.dev) で Authentik サインインを確認。
- 停止前に Rails 本番 DB と import 済みスナップショットを比べ、orders 件数・各テーブルの最終更新が一致することを確認。
- showway-t4g のコンテナで `dedications.service` を `systemctl disable --now` (inactive / disabled)。
- Rails repo の GitHub Actions (CI ワークフロー) は main への push で `systemctl restart dedications.service` するので、`gh workflow disable CI` で無効化した。
- Rails repo の `.github/dependabot.yml` を削除し、開いていた Dependabot の PR 6 本 (#35, #36, #40, #51, #68, #69) をブランチごと閉じた。
