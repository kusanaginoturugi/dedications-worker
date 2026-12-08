import { Hono } from "hono";
import type { Context } from "hono";
import { redirectWith, requireAdmin } from "../auth";
import type { FellowshipRow } from "../domain/fellowships";
import { searchFellowships, syncFellowshipsFromMasters } from "../domain/fellowships";
import { nowIso, parseInteger } from "../lib/format";
import { all, formParams, nested } from "../lib/params";
import type { HonoEnv } from "../types";
import type { UserFormValues, UserRow } from "../views/admin";
import { renderFellowships, renderUserForm, renderUsers } from "../views/admin";
import { layout } from "../views/layout";

export const admin = new Hono<HonoEnv>();

function page(c: Context<HonoEnv>, title: string, body: string, status: 200 | 422 = 200) {
  return c.html(layout(title, body, {
    currentUser: c.get("currentUser"),
    currentEvent: c.get("currentEvent"),
    flash: c.get("flash"),
  }), status);
}

function wantsJson(c: Context<HonoEnv>): boolean {
  return c.req.query("format") === "json" || (c.req.header("accept") ?? "").includes("application/json");
}

// ---- 伝道会 ----

admin.get("/fellowships", async (c) => {
  if (wantsJson(c)) {
    return c.json(await searchFellowships(c.env.DB, c.req.query("query") ?? ""));
  }
  const { results } = await c.env.DB.prepare(
    "SELECT id, code, old_code, name, enabled FROM fellowships ORDER BY code",
  ).all<FellowshipRow>();
  return page(c, "伝道会管理", renderFellowships(results, c.get("currentUser").isAdmin));
});

admin.post("/fellowships/sync", requireAdmin, async (c) => {
  try {
    const result = await syncFellowshipsFromMasters(c.env.DB, c.env.MASTERS_URL);
    return redirectWith(c, "/fellowships", "notice", `マスタから ${result.count} 件を同期しました。`);
  } catch (error) {
    console.error("Fellowship sync failed", error);
    const message = error instanceof Error ? error.message : String(error);
    return redirectWith(c, "/fellowships", "alert", `マスタ同期に失敗しました: ${message}`);
  }
});

admin.post("/fellowships/bulk_update_enabled", requireAdmin, async (c) => {
  const params = await formParams(c.req.raw);
  const enabledIds = new Set(
    all(params, "enabled[]").map(parseInteger).filter((id): id is number => id != null),
  );
  const { results } = await c.env.DB.prepare("SELECT id, enabled FROM fellowships").all<{ id: number; enabled: number }>();
  const now = nowIso();
  const statements = results
    .filter((row) => (row.enabled === 1) !== enabledIds.has(row.id))
    .map((row) => c.env.DB.prepare("UPDATE fellowships SET enabled = ?, updated_at = ? WHERE id = ?")
      .bind(enabledIds.has(row.id) ? 1 : 0, now, row.id));
  if (statements.length > 0) await c.env.DB.batch(statements);
  return redirectWith(c, "/fellowships", "notice", "対象伝道会を更新しました。");
});

// ---- ユーザー (管理者のみ) ----

admin.use("/users", requireAdmin);
admin.use("/users/*", requireAdmin);

admin.get("/users", async (c) => {
  const { results } = await c.env.DB.prepare(
    "SELECT id, email, name, is_admin FROM users ORDER BY name, email",
  ).all<UserRow>();
  return page(c, "ユーザー一覧", renderUsers(results));
});

admin.get("/users/new", (c) => {
  return page(c, "ユーザー追加", renderUserForm({ id: null, name: "", email: "", isAdmin: false }, []));
});

admin.post("/users", async (c) => {
  const values = await readUser(c, null);
  const errors = await validateUser(c.env.DB, values);
  if (errors.length > 0) return page(c, "ユーザー追加", renderUserForm(values, errors), 422);

  const now = nowIso();
  await c.env.DB.prepare(
    "INSERT INTO users (email, name, is_admin, created_at, updated_at) VALUES (?, ?, ?, ?, ?)",
  ).bind(values.email, values.name, values.isAdmin ? 1 : 0, now, now).run();
  return redirectWith(c, "/users", "notice", "ユーザーを作成しました。");
});

admin.get("/users/:id{[0-9]+}/edit", async (c) => {
  const user = await findUser(c.env.DB, Number(c.req.param("id")));
  if (!user) return c.notFound();
  return page(c, "ユーザー編集", renderUserForm({
    id: user.id, name: user.name, email: user.email, isAdmin: user.is_admin === 1,
  }, []));
});

admin.post("/users/:id{[0-9]+}", async (c) => {
  const user = await findUser(c.env.DB, Number(c.req.param("id")));
  if (!user) return c.notFound();
  const values = await readUser(c, user.id);
  const errors = await validateUser(c.env.DB, values);
  if (errors.length > 0) return page(c, "ユーザー編集", renderUserForm(values, errors), 422);

  await c.env.DB.prepare("UPDATE users SET email = ?, name = ?, is_admin = ?, updated_at = ? WHERE id = ?")
    .bind(values.email, values.name, values.isAdmin ? 1 : 0, nowIso(), user.id).run();
  return redirectWith(c, "/users", "notice", "ユーザーを更新しました。");
});

function findUser(db: D1Database, id: number) {
  return db.prepare("SELECT id, email, name, is_admin FROM users WHERE id = ? LIMIT 1").bind(id).first<UserRow>();
}

async function readUser(c: Context<HonoEnv>, id: number | null): Promise<UserFormValues> {
  const params = await formParams(c.req.raw);
  const user = nested(params, "user");
  // チェックボックスは hidden の "0" と一緒に送られるので、"1" が1つでもあれば管理者
  const adminValues = params.filter(([key]) => key === "user[is_admin]").map(([, value]) => value);
  return {
    id,
    name: (user.get("name") ?? "").trim(),
    email: (user.get("email") ?? "").trim().toLowerCase(),
    isAdmin: adminValues.includes("1"),
  };
}

async function validateUser(db: D1Database, values: UserFormValues): Promise<string[]> {
  const errors: string[] = [];
  if (!values.name) errors.push("名前を入力してください");
  if (!values.email) {
    errors.push("メールアドレスを入力してください");
  } else {
    const taken = await db.prepare("SELECT id FROM users WHERE email = ? AND (? IS NULL OR id != ?) LIMIT 1")
      .bind(values.email, values.id, values.id).first();
    if (taken) errors.push("メールアドレスはすでに存在します");
  }
  return errors;
}
