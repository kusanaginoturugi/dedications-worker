export type Bindings = {
  DB: D1Database;
  REPORT_RENDERER: Fetcher;
  ASSETS: Fetcher;
  // Authentik (OIDC)。Rails 版の AuthentikClient と同じ provider を使う
  AUTHENTIK_URL?: string;
  AUTHENTIK_CLIENT_ID?: string;
  AUTHENTIK_CLIENT_SECRET?: string;
  // セッション Cookie の署名鍵
  SESSION_SECRET?: string;
  // カンマ区切り。サインインのたびに is_admin をこのグループで上書きする
  ADMIN_GROUPS?: string;
  MASTERS_URL?: string;
  // ローカル開発だけ。localhost からのときに限り /dev/sign_in を有効にする
  DEV_SIGN_IN?: string;
};

export type AppVariables = {
  currentUser: CurrentUser;
  currentEvent: CurrentEvent | null;
  flash: Flash | null;
};

export type CurrentUser = {
  id: number;
  email: string;
  name: string;
  isAdmin: boolean;
};

export type CurrentEvent = {
  id: number;
  name: string | null;
};

export type Flash = {
  type: "notice" | "alert";
  message: string;
};

export type HonoEnv = {
  Bindings: Bindings;
  Variables: AppVariables;
};
