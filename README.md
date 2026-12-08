# dedications-worker

FAX で届く護摩供申込書を入力・集計する `dedications` Rails アプリの
Cloudflare Workers 移植版。

公開 URL: https://dedications.kusanaginoturugi.workers.dev

## 方針

- App: Cloudflare Workers + Hono (Worker 名 `dedications`、workers.dev で公開)
- DB: Cloudflare D1
- PDF: Cloudflare Browser Run (`@cloudflare/puppeteer`) で HTML から生成 (別 Worker `dedications-report-renderer`、公開 URL なし)
- CSV: Rails 版と同じく Shift_JIS (Windows-31J)
- Auth: Authentik (OIDC)。Rails 版と同じ provider (`https://auth.showway.biz`) でサインインし、署名付き Cookie でセッションを持つ
  - callback では `sub` → メールアドレスの順で `users` を探し、なければ作る
  - `ADMIN_GROUPS` (既定 `dedications-admin,myouou-admins`) にいれば `is_admin` を立てる。サインインのたびに上書きする
  - secret: `AUTHENTIK_CLIENT_ID` / `AUTHENTIK_CLIENT_SECRET` / `SESSION_SECRET` (`wrangler secret put ...`)。`SESSION_SECRET` がないと全リクエストを 503 で拒否する
  - Authentik の provider に Redirect URI `https://dedications.kusanaginoturugi.workers.dev/auth/callback` を登録しておく

## 構成

- `src/index.ts`: Hono app の組み立て (CSP、CSRF、認証)
- `src/auth.ts`: OIDC サインイン、セッション、flash
- `src/routes/`: 申込 (`orders`)、帳票 (`reports`)、伝道会・ユーザー管理 (`admin`)
- `src/domain/`: Rails の model / controller の計算部分
- `src/views/`: HTML
- `public/`: CSS / JS / アイコン (Rails の `application.css` / `application.js` 由来)。認証なしで配信される
- `report-renderer/`: Browser Run で PDF を生成する Worker
- `migrations/`: D1 migration
- `docs/migration-plan.md`: 移植計画
- `docs/worklog.md`: 作業記録
- `docs/handoff.md`: 引き継ぎ

## 開発

```sh
npm install
cp .dev.vars.example .dev.vars   # DEV_SIGN_IN=1 にすると Authentik なしでサインインできる
npm run cf-typegen
npm run db:migrate:local
npm run db:seed:local
npm run typecheck
npm run dev
```

ローカルでは `http://localhost:8787/dev/sign_in?user_id=1` でサインインする。
`/dev/sign_in` は `DEV_SIGN_IN=1` かつ localhost からのときだけ有効。本番には `DEV_SIGN_IN` を設定しない。

PDF renderer は別 Worker として動かす。app と同時に動かすときは inspector のポートをずらす。

```sh
npx wrangler dev --config report-renderer/wrangler.jsonc --port 8788 --inspector-port 9330
```

## デプロイ

```sh
npm run deploy:report        # 先に renderer
npm run db:migrate:remote
npx wrangler secret put AUTHENTIK_CLIENT_ID
npx wrangler secret put AUTHENTIK_CLIENT_SECRET
npx wrangler secret put SESSION_SECRET
npm run deploy
```

## Rails SQLite から D1 へ移行

Rails 側の SQLite から D1 import 用 SQL を生成する。

```sh
scripts/export-rails-sqlite-to-d1-sql.sh \
  path/to/production.sqlite3 \
  /tmp/dedications-d1-import.sql
```

local D1 で確認する。

```sh
npm run db:import:local -- /tmp/dedications-d1-import.sql
```

本番 D1 に投入する。

```sh
npm run db:import:remote -- /tmp/dedications-d1-import.sql
```

生成 SQL は `users`, `fellowships`, `events`, `orders` と帳票の入力値
(`pre_event_quantities`, `proxy_inventory_quantities`, `inventory_check_quantities`) を削除してから再投入する。
Cloudflare D1 remote import で弾かれるため、生成 SQL には `BEGIN TRANSACTION` / `COMMIT` を含めない。
`users.password_digest` は移行しない。`users.authentik_subject` は移行する。
