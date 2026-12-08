import { Hono } from "hono";
import type { Context, MiddlewareHandler } from "hono";
import { deleteCookie, getCookie, getSignedCookie, setCookie, setSignedCookie } from "hono/cookie";
import { findCurrentEvent } from "./domain/events";
import { nowIso } from "./lib/format";
import type { Flash, HonoEnv } from "./types";
import { renderSignIn } from "./views/sessions";

const SESSION_COOKIE = "dedications_session";
const STATE_COOKIE = "dedications_oidc_state";
const FLASH_COOKIE = "dedications_flash";
const SESSION_TTL_SECONDS = 12 * 60 * 60;
const DEFAULT_ADMIN_GROUPS = ["dedications-admin", "myouou-admins"];

type SessionPayload = { uid: number; exp: number };

type UserRow = {
  id: number;
  email: string;
  name: string;
  is_admin: number;
  authentik_subject: string | null;
};

class AuthentikError extends Error {}

function sessionSecret(c: Context<HonoEnv>): string | null {
  return c.env.SESSION_SECRET?.trim() || null;
}

function authentikConfigured(c: Context<HonoEnv>): boolean {
  return !!(c.env.AUTHENTIK_CLIENT_ID?.trim() && c.env.AUTHENTIK_CLIENT_SECRET?.trim() && sessionSecret(c));
}

function authentikEndpoint(c: Context<HonoEnv>, path: string): string {
  const base = (c.env.AUTHENTIK_URL?.trim() || "https://auth.showway.biz").replace(/\/+$/, "");
  return `${base}/application/o/${path}/`;
}

function redirectUri(c: Context<HonoEnv>): string {
  return `${new URL(c.req.url).origin}/auth/callback`;
}

function secureCookies(c: Context<HonoEnv>): boolean {
  return new URL(c.req.url).protocol === "https:";
}

export function setFlash(c: Context<HonoEnv>, flash: Flash): void {
  setCookie(c, FLASH_COOKIE, JSON.stringify(flash), {
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
    secure: secureCookies(c),
    maxAge: 60,
  });
}

export function redirectWith(
  c: Context<HonoEnv>,
  location: string,
  type: Flash["type"],
  message: string,
): Response {
  setFlash(c, { type, message });
  return c.redirect(location, 303);
}

/** 前のリクエストで積んだ flash を1回だけ取り出す */
export const loadFlash: MiddlewareHandler<HonoEnv> = async (c, next) => {
  const raw = getCookie(c, FLASH_COOKIE);
  let flash: Flash | null = null;
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as Partial<Flash>;
      if ((parsed.type === "notice" || parsed.type === "alert") && typeof parsed.message === "string") {
        flash = { type: parsed.type, message: parsed.message };
      }
    } catch {
      // 壊れた Cookie は捨てる
    }
    deleteCookie(c, FLASH_COOKIE, { path: "/" });
  }
  c.set("flash", flash);
  await next();
};

async function readSession(c: Context<HonoEnv>): Promise<SessionPayload | null> {
  const secret = sessionSecret(c);
  if (!secret) return null;
  const raw = await getSignedCookie(c, secret, SESSION_COOKIE);
  if (!raw) return null;
  try {
    const payload = JSON.parse(raw) as SessionPayload;
    if (!Number.isSafeInteger(payload.uid) || typeof payload.exp !== "number") return null;
    if (payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

async function startSession(c: Context<HonoEnv>, userId: number): Promise<void> {
  const payload: SessionPayload = { uid: userId, exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS };
  await setSignedCookie(c, SESSION_COOKIE, JSON.stringify(payload), sessionSecret(c)!, {
    path: "/",
    httpOnly: true,
    sameSite: "Lax",
    secure: secureCookies(c),
    maxAge: SESSION_TTL_SECONDS,
  });
}

/** current_user と current_event を解決する。未サインインならサインイン画面へ */
export const requireUser: MiddlewareHandler<HonoEnv> = async (c, next) => {
  if (!sessionSecret(c)) return c.text("Authentication is not configured", 503);

  const session = await readSession(c);
  const user = session
    ? await c.env.DB.prepare("SELECT id, email, name, is_admin FROM users WHERE id = ? LIMIT 1")
      .bind(session.uid)
      .first<Pick<UserRow, "id" | "email" | "name" | "is_admin">>()
    : null;

  if (!user) {
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return redirectWith(c, "/session/new", "alert", "サインインが必要です。");
  }

  c.set("currentUser", {
    id: user.id,
    email: user.email,
    name: user.name || user.email,
    isAdmin: user.is_admin === 1,
  });
  c.set("currentEvent", await findCurrentEvent(c.env.DB));
  await next();
};

export const requireAdmin: MiddlewareHandler<HonoEnv> = async (c, next) => {
  if (!c.get("currentUser").isAdmin) return redirectWith(c, "/orders", "alert", "管理者のみ利用できます。");
  await next();
};

/** Rails の SessionsController 相当 (サインイン前に通るルート) */
export const sessions = new Hono<HonoEnv>();

sessions.get("/session/new", async (c) => {
  if (await readSession(c)) return c.redirect("/orders", 303);
  return c.html(renderSignIn({ flash: c.get("flash"), configured: authentikConfigured(c) }));
});

sessions.post("/session/destroy", (c) => {
  deleteCookie(c, SESSION_COOKIE, { path: "/" });
  return redirectWith(c, "/session/new", "notice", "サインアウトしました。");
});

// ローカル開発用: Authentik なしでサインインする。DEV_SIGN_IN=1 かつ localhost のときだけ
sessions.get("/dev/sign_in", async (c) => {
  const { hostname } = new URL(c.req.url);
  const local = hostname === "localhost" || hostname === "127.0.0.1";
  if (c.env.DEV_SIGN_IN !== "1" || !local || !sessionSecret(c)) return c.notFound();
  const userId = Number(c.req.query("user_id"));
  const user = Number.isSafeInteger(userId)
    ? await c.env.DB.prepare("SELECT id FROM users WHERE id = ?").bind(userId).first<{ id: number }>()
    : null;
  if (!user) return c.text("user not found", 404);
  await startSession(c, user.id);
  return c.redirect("/orders", 303);
});

sessions.get("/auth/authentik", async (c) => {
  if (!authentikConfigured(c)) {
    return redirectWith(c, "/session/new", "alert", "Authentikサインインはまだ準備中です。");
  }

  const state = randomToken();
  await setSignedCookie(c, STATE_COOKIE, state, sessionSecret(c)!, {
    path: "/auth",
    httpOnly: true,
    sameSite: "Lax",
    secure: secureCookies(c),
    maxAge: 10 * 60,
  });

  const params = new URLSearchParams({
    client_id: c.env.AUTHENTIK_CLIENT_ID!.trim(),
    redirect_uri: redirectUri(c),
    response_type: "code",
    scope: "openid profile email",
    state,
  });
  return c.redirect(`${authentikEndpoint(c, "authorize")}?${params}`, 302);
});

sessions.get("/auth/callback", async (c) => {
  if (!authentikConfigured(c)) {
    return redirectWith(c, "/session/new", "alert", "Authentikサインインはまだ準備中です。");
  }

  const expectedState = await getSignedCookie(c, sessionSecret(c)!, STATE_COOKIE);
  deleteCookie(c, STATE_COOKIE, { path: "/auth" });
  const returnedState = c.req.query("state") ?? "";
  if (!expectedState || !returnedState || expectedState !== returnedState) {
    return redirectWith(c, "/session/new", "alert", "Authentikサインインの確認に失敗しました。もう一度お試しください。");
  }

  if (c.req.query("error")) {
    return redirectWith(c, "/session/new", "alert", "Authentikサインインを完了できませんでした。");
  }

  try {
    const accessToken = await exchangeCode(c, c.req.query("code") ?? "");
    const claims = await fetchUserinfo(c, accessToken);
    const userId = await upsertAuthentikUser(c, claims);
    await startSession(c, userId);
    return redirectWith(c, "/orders", "notice", "Authentikでサインインしました。");
  } catch (error) {
    if (error instanceof AuthentikError) {
      return redirectWith(c, "/session/new", "alert", error.message);
    }
    console.error("Authentik sign-in failed", error);
    return redirectWith(c, "/session/new", "alert", "Authentikへ接続できませんでした。");
  }
});

async function exchangeCode(c: Context<HonoEnv>, code: string): Promise<string> {
  const credentials = btoa(`${c.env.AUTHENTIK_CLIENT_ID!.trim()}:${c.env.AUTHENTIK_CLIENT_SECRET!.trim()}`);
  const response = await fetch(authentikEndpoint(c, "token"), {
    method: "POST",
    headers: {
      Authorization: `Basic ${credentials}`,
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: new URLSearchParams({ grant_type: "authorization_code", code, redirect_uri: redirectUri(c) }),
    signal: AbortSignal.timeout(10_000),
  });
  const body = await parseAuthentikResponse(response);
  if (typeof body.access_token !== "string" || !body.access_token) {
    throw new AuthentikError("Authentikからアクセストークンを受け取れませんでした");
  }
  return body.access_token;
}

async function fetchUserinfo(c: Context<HonoEnv>, accessToken: string): Promise<Record<string, unknown>> {
  const response = await fetch(authentikEndpoint(c, "userinfo"), {
    headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/json" },
    signal: AbortSignal.timeout(10_000),
  });
  return parseAuthentikResponse(response);
}

async function parseAuthentikResponse(response: Response): Promise<Record<string, unknown>> {
  let body: Record<string, unknown>;
  try {
    body = await response.json<Record<string, unknown>>();
  } catch {
    throw new AuthentikError("Authentikから正しい応答を受け取れませんでした");
  }
  if (response.ok) return body;
  const message = String(body.error_description || body.error || "不明なエラー");
  throw new AuthentikError(`Authentikの認証に失敗しました: ${message}`);
}

function adminGroups(c: Context<HonoEnv>): string[] {
  const configured = (c.env.ADMIN_GROUPS ?? "").split(",").map((group) => group.trim()).filter(Boolean);
  return configured.length > 0 ? configured : DEFAULT_ADMIN_GROUPS;
}

/** Rails の authentik_user_from: sub → email の順で既存ユーザーを探し、なければ作る */
async function upsertAuthentikUser(c: Context<HonoEnv>, claims: Record<string, unknown>): Promise<number> {
  const subject = String(claims.sub ?? "").trim();
  const email = String(claims.email ?? "").trim().toLowerCase();
  if (!subject || !email) throw new AuthentikError("Authentikから利用者情報を受け取れませんでした");

  const name = String(claims.name || claims.preferred_username || email).trim() || email;
  const groups = Array.isArray(claims.groups) ? claims.groups.map(String) : [];
  const isAdmin = groups.some((group) => adminGroups(c).includes(group)) ? 1 : 0;

  const db = c.env.DB;
  const bySubject = await db.prepare("SELECT id FROM users WHERE authentik_subject = ? LIMIT 1")
    .bind(subject).first<{ id: number }>();
  const byEmail = await db.prepare("SELECT id FROM users WHERE email = ? LIMIT 1")
    .bind(email).first<{ id: number }>();
  if (bySubject && byEmail && bySubject.id !== byEmail.id) {
    throw new AuthentikError("Authentikの利用者情報が既存の利用者と一致しません");
  }

  const now = nowIso();
  const existing = bySubject ?? byEmail;
  try {
    if (existing) {
      await db.prepare(
        `UPDATE users SET authentik_subject = ?, email = ?, name = ?, is_admin = ?, updated_at = ? WHERE id = ?`,
      ).bind(subject, email, name, isAdmin, now, existing.id).run();
      return existing.id;
    }
    const inserted = await db.prepare(
      `INSERT INTO users (email, name, is_admin, authentik_subject, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING id`,
    ).bind(email, name, isAdmin, subject, now, now).first<{ id: number }>();
    return inserted!.id;
  } catch (error) {
    console.error("Saving Authentik user failed", error);
    throw new AuthentikError("利用者情報を保存できませんでした");
  }
}

function randomToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}
