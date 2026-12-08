import { Hono } from "hono";
import { csrf } from "hono/csrf";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import { loadFlash, requireUser, sessions } from "./auth";
import { admin } from "./routes/admin";
import { orders } from "./routes/orders";
import { reports } from "./routes/reports";
import type { HonoEnv } from "./types";

const app = new Hono<HonoEnv>();

app.use("*", secureHeaders({
  contentSecurityPolicy: {
    defaultSrc: ["'self'"],
    // inline script は使わない (public/assets/app.js だけ)
    scriptSrc: ["'self'"],
    // 帳票 PDF 用 HTML 以外は app.css だが、style 属性が少し残るため
    styleSrc: ["'self'", "'unsafe-inline'"],
    imgSrc: ["'self'", "data:"],
    connectSrc: ["'self'"],
    objectSrc: ["'none'"],
    baseUri: ["'self'"],
    formAction: ["'self'"],
    frameAncestors: ["'none'"],
  },
  permissionsPolicy: {
    camera: [],
    microphone: [],
    geolocation: [],
    payment: [],
    usb: [],
  },
}));

app.get("/health", (c) => c.json({ ok: true, worker: "dedications" }));
app.get("/up", (c) => c.text("ok"));

// セッション Cookie で他サイトから POST されないよう、Origin を確認する
app.use("*", csrf());
app.use("*", loadFlash);

// サインイン前に通るルート
app.route("/", sessions);

app.use("*", requireUser);

app.get("/", (c) => c.redirect("/orders", 302));
app.route("/", orders);
app.route("/", reports);
app.route("/", admin);

app.notFound((c) => c.text("Not Found", 404));
app.onError((error, c) => {
  // csrf() などが投げる 403 はそのまま返す
  if (error instanceof HTTPException) return error.getResponse();
  console.error("Unhandled error", error);
  return c.text("Internal Server Error", 500);
});

export default app;
