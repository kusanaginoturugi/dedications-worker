# 引き継ぎ

## 現在地

Rails 版の機能は一通り移植済みで、2026-12-08 に https://dedications.kusanaginoturugi.workers.dev へデプロイした (詳細は `docs/worklog.md`)。
D1 には同日取得した Rails 本番 SQLite を投入済み。
旧ホスト名 `dedications.showway.biz` は `showway.biz` ゾーンの Redirect Rule で workers.dev へ 302 で飛ばしている (Worker 側の設定ではない)。

## 主要ファイル

- `wrangler.jsonc`: app Worker 設定 (Worker 名 `dedications`、workers.dev 公開、`public/` を assets として配信)
- `report-renderer/wrangler.jsonc`: PDF renderer Worker 設定 (公開 URL なし)
- `migrations/0001_initial.sql`, `migrations/0002_reports_and_authentik.sql`: D1 schema
- `src/auth.ts`: Authentik OIDC、セッション、flash
- `src/routes/{orders,reports,admin}.ts`: 画面と CSV / PDF
- `src/domain/`: Rails の `Order` / `Fellowship` / `ReportsController` の計算
- `scripts/export-rails-sqlite-to-d1-sql.sh`: Rails SQLite → D1 import SQL

## 残っている作業

1. 本番でサインイン → 申込入力・CSV・PDF を確認する
2. 切り替え後、Rails 版への入力を止める (並行で入力すると D1 とずれる。Rails 側で入力があったら export → import をやり直す)
3. 動作確認後、旧 Worker `dedications-app` を削除する

## 注意

- 現行 Rails repo `/home/onoue/src/osystem/dedications` は参照だけ。
- `public/` は認証なしで配信される。CSS / JS / アイコン以外を置かない。
- `DEV_SIGN_IN` は local 専用。本番の vars / secret に入れない (入れても localhost 以外では無効)。
- renderer Worker は D1 を持たない。app から HTML を受け取って PDF にするだけ。
- local で app と renderer を同時に動かすときは renderer に `--inspector-port 9330` を付ける (既定ポートがぶつかる)。
- `seeds/dev.sql` は master ID 前提。`npm run db:seed:local` は全 fellowship を一度 disabled にして、サンプル2件だけ enabled に戻す。
- D1 remote import 用 SQL には `BEGIN TRANSACTION` / `COMMIT` を含めない。
- `users.password_digest` は移行しない前提。
- 管理者権限は Authentik のグループで決まる。ユーザー編集画面で `is_admin` を変えても次のサインインで上書きされる。
