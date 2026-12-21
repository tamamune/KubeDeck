var be = Object.defineProperty;
var Se = (t, e, n) => e in t ? be(t, e, { enumerable: !0, configurable: !0, writable: !0, value: n }) : t[e] = n;
var X = (t, e, n) => Se(t, typeof e != "symbol" ? e + "" : e, n);
const p = {
  sortMode: "default",
  pinLiveFirst: !0,
  liveFilter: "all",
  subscriptionFilter: "all",
  hideWatched: !1,
  hideShortsShelf: !1,
  hideMixes: !1,
  hideMembersOnly: !1,
  mutedKeywords: [],
  mutedChannels: []
}, O = {
  folders: [],
  autoSyncWithYouTube: !0,
  removeUnsubscribedOnSync: !0,
  lastSyncedAt: null,
  presetVersion: 0
}, Q = {
  autoCollect: !0
}, R = {
  enabled: !0,
  channelKeys: [],
  keywords: [],
  seenVideoIds: []
}, m = {
  gridColumns: 0,
  shortsColumns: 0,
  playlistOrder: [],
  collapsedPlaylists: {},
  dummyThumbnails: !1,
  feedFilter: { ...p },
  collapsedSubscriptionDates: {},
  subscriptionFolders: { ...O, folders: [] },
  quickAddPlaylistEnabled: !0,
  quickAddPlaylistId: "",
  quickAddPlaylistTitle: "",
  showSubscriptionStatusLine: !0,
  tagCollection: { autoCollect: !0, hashtags: [], videoTags: [] },
  customNotifications: { ...R, channelKeys: [], keywords: [], seenVideoIds: [] },
  hideCreateButton: !1
}, ie = 1, N = "kubedeck-settings.json", Ae = "https://www.googleapis.com/auth/drive.appdata", A = {
  enabled: !1,
  autoSync: !0,
  customClientId: "",
  lastSyncedAt: null,
  localUpdatedAt: 0,
  remoteUpdatedAt: null,
  driveFileId: null,
  status: "unconfigured",
  lastError: null
}, Ee = /* @__PURE__ */ new Set([
  "default",
  "newest",
  "views_desc",
  "views_asc",
  "duration_asc",
  "duration_desc"
]), Ce = /* @__PURE__ */ new Set([
  "all",
  "only",
  "exclude"
]), Te = /* @__PURE__ */ new Set([
  "all",
  "subscribed",
  "unsubscribed"
]);
function $(t) {
  if (!Array.isArray(t)) return [];
  const e = /* @__PURE__ */ new Set(), n = [];
  for (const o of t) {
    if (typeof o != "string") continue;
    const s = o.trim();
    if (!s) continue;
    const i = s.toLowerCase();
    e.has(i) || (e.add(i), n.push(s));
  }
  return n;
}
function Ie(t) {
  var i;
  if (!t || typeof t != "object")
    return { ...O, folders: [] };
  const e = t, n = [], o = /* @__PURE__ */ new Set();
  if (Array.isArray(e.folders))
    for (const a of e.folders) {
      if (!a || typeof a != "object") continue;
      const r = a, c = typeof r.id == "string" && r.id.trim() ? r.id.trim() : "", u = typeof r.name == "string" && r.name.trim() ? r.name.trim() : "";
      if (!c || !u || o.has(c)) continue;
      o.add(c);
      const l = [], S = /* @__PURE__ */ new Set();
      if (Array.isArray(r.channelKeys))
        for (const E of r.channelKeys) {
          if (typeof E != "string") continue;
          const g = E.split("?")[0].replace(/\/$/, "").trim().toLowerCase();
          !g || S.has(g) || (S.add(g), l.push(g));
        }
      const T = typeof r.parentId == "string" && r.parentId.trim() ? r.parentId.trim() : null;
      n.push({
        id: c,
        name: u,
        parentId: T,
        channelKeys: l,
        collapsed: typeof r.collapsed == "boolean" ? r.collapsed : !1
      });
    }
  const s = new Map(n.map((a) => [a.id, a]));
  for (const a of n) {
    if (!a.parentId || a.parentId === a.id || !s.has(a.parentId)) {
      a.parentId = null;
      continue;
    }
    const r = /* @__PURE__ */ new Set([a.id]);
    let c = a.parentId;
    for (; c; ) {
      if (r.has(c)) {
        a.parentId = null;
        break;
      }
      r.add(c), c = ((i = s.get(c)) == null ? void 0 : i.parentId) ?? null;
    }
  }
  return {
    folders: n,
    autoSyncWithYouTube: typeof e.autoSyncWithYouTube == "boolean" ? e.autoSyncWithYouTube : O.autoSyncWithYouTube,
    removeUnsubscribedOnSync: typeof e.removeUnsubscribedOnSync == "boolean" ? e.removeUnsubscribedOnSync : O.removeUnsubscribedOnSync,
    lastSyncedAt: typeof e.lastSyncedAt == "number" ? e.lastSyncedAt : null,
    presetVersion: typeof e.presetVersion == "number" ? e.presetVersion : 0
  };
}
const ee = 500;
function te(t) {
  if (!Array.isArray(t)) return [];
  const e = /* @__PURE__ */ new Map();
  for (const o of t) {
    if (!o || typeof o != "object") continue;
    const s = o, i = typeof s.tag == "string" ? s.tag.trim() : "";
    if (!i) continue;
    const a = i.toLowerCase(), r = typeof s.count == "number" && Number.isFinite(s.count) && s.count > 0 ? Math.floor(s.count) : 1, c = typeof s.lastSeenAt == "number" && Number.isFinite(s.lastSeenAt) ? s.lastSeenAt : Date.now(), u = s.pinned === !0, l = e.get(a);
    l ? (l.count += r, l.lastSeenAt = Math.max(l.lastSeenAt, c), u && (l.pinned = !0)) : e.set(a, u ? { tag: i, count: r, lastSeenAt: c, pinned: !0 } : { tag: i, count: r, lastSeenAt: c });
  }
  const n = Array.from(e.values());
  return n.length <= ee ? n : (n.sort((o, s) => !!o.pinned != !!s.pinned ? o.pinned ? -1 : 1 : s.lastSeenAt - o.lastSeenAt), n.slice(0, ee));
}
function ve(t) {
  if (!t || typeof t != "object")
    return {
      autoCollect: Q.autoCollect,
      hashtags: [],
      videoTags: []
    };
  const e = t;
  return {
    autoCollect: typeof e.autoCollect == "boolean" ? e.autoCollect : Q.autoCollect,
    hashtags: te(e.hashtags),
    videoTags: te(e.videoTags)
  };
}
const ne = 200;
function _e(t) {
  if (!t || typeof t != "object")
    return {
      enabled: R.enabled,
      channelKeys: [],
      keywords: [],
      seenVideoIds: []
    };
  const e = t, n = [], o = /* @__PURE__ */ new Set();
  if (Array.isArray(e.channelKeys))
    for (const a of e.channelKeys) {
      if (typeof a != "string") continue;
      const r = a.split("?")[0].replace(/\/$/, "").trim().toLowerCase();
      !r || o.has(r) || (o.add(r), n.push(r));
    }
  const s = [], i = /* @__PURE__ */ new Set();
  if (Array.isArray(e.seenVideoIds))
    for (const a of e.seenVideoIds) {
      if (typeof a != "string") continue;
      const r = a.trim();
      !r || i.has(r) || (i.add(r), s.push(r));
    }
  return {
    enabled: typeof e.enabled == "boolean" ? e.enabled : R.enabled,
    channelKeys: n,
    keywords: $(e.keywords),
    seenVideoIds: s.length > ne ? s.slice(s.length - ne) : s
  };
}
function De(t) {
  if (!t || typeof t != "object")
    return {
      ...p,
      mutedKeywords: [],
      mutedChannels: []
    };
  const e = t, n = typeof e.sortMode == "string" && Ee.has(e.sortMode) ? e.sortMode : p.sortMode, o = typeof e.liveFilter == "string" && Ce.has(e.liveFilter) ? e.liveFilter : p.liveFilter, s = typeof e.subscriptionFilter == "string" && Te.has(e.subscriptionFilter) ? e.subscriptionFilter : p.subscriptionFilter;
  return {
    sortMode: n,
    pinLiveFirst: typeof e.pinLiveFirst == "boolean" ? e.pinLiveFirst : p.pinLiveFirst,
    liveFilter: o,
    subscriptionFilter: s,
    hideWatched: typeof e.hideWatched == "boolean" ? e.hideWatched : p.hideWatched,
    hideShortsShelf: typeof e.hideShortsShelf == "boolean" ? e.hideShortsShelf : p.hideShortsShelf,
    hideMixes: typeof e.hideMixes == "boolean" ? e.hideMixes : p.hideMixes,
    hideMembersOnly: typeof e.hideMembersOnly == "boolean" ? e.hideMembersOnly : p.hideMembersOnly,
    mutedKeywords: $(e.mutedKeywords),
    mutedChannels: $(e.mutedChannels)
  };
}
const w = "ytc_settings", L = "ytc_pending_reload_tab_id", v = "ytc_drive_sync_state", ke = /* @__PURE__ */ new Set([
  "idle",
  "syncing",
  "synced",
  "error",
  "unconfigured"
]);
function B() {
  var t;
  return typeof chrome < "u" && !!((t = chrome.storage) != null && t.local);
}
function P(t) {
  if (!t || typeof t != "object")
    return { ...m };
  const e = t, n = e.layout && typeof e.layout == "object" ? e.layout : void 0, o = typeof e.gridColumns == "number" ? e.gridColumns : typeof (n == null ? void 0 : n.gridColumns) == "number" ? n.gridColumns : m.gridColumns, s = typeof e.shortsColumns == "number" ? e.shortsColumns : typeof (n == null ? void 0 : n.shortsColumns) == "number" ? n.shortsColumns : m.shortsColumns, i = Array.isArray(e.playlistOrder) ? e.playlistOrder.filter((C) => typeof C == "string" && C.length > 0) : [...m.playlistOrder], a = {};
  if (e.collapsedPlaylists && typeof e.collapsedPlaylists == "object" && !Array.isArray(e.collapsedPlaylists))
    for (const [C, I] of Object.entries(e.collapsedPlaylists))
      typeof I == "boolean" && (a[C] = I);
  const r = typeof e.dummyThumbnails == "boolean" ? e.dummyThumbnails : m.dummyThumbnails, c = De(e.feedFilter), u = {};
  if (e.collapsedSubscriptionDates && typeof e.collapsedSubscriptionDates == "object" && !Array.isArray(e.collapsedSubscriptionDates)) {
    const C = Date.now() - 12096e5;
    for (const [I, J] of Object.entries(
      e.collapsedSubscriptionDates
    )) {
      if (typeof J != "boolean") continue;
      const F = I.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
      if (F) {
        const Z = new Date(Number(F[1]), Number(F[2]) - 1, Number(F[3])).getTime();
        if (Number.isFinite(Z) && Z < C)
          continue;
      }
      u[I] = J;
    }
  }
  const l = Ie(e.subscriptionFolders), S = typeof e.quickAddPlaylistEnabled == "boolean" ? e.quickAddPlaylistEnabled : m.quickAddPlaylistEnabled, T = typeof e.quickAddPlaylistId == "string" ? e.quickAddPlaylistId : m.quickAddPlaylistId, E = typeof e.quickAddPlaylistTitle == "string" ? e.quickAddPlaylistTitle : m.quickAddPlaylistTitle, g = typeof e.showSubscriptionStatusLine == "boolean" ? e.showSubscriptionStatusLine : m.showSubscriptionStatusLine, U = ve(e.tagCollection), ge = _e(e.customNotifications), we = typeof e.hideCreateButton == "boolean" ? e.hideCreateButton : m.hideCreateButton;
  return {
    gridColumns: o,
    shortsColumns: s,
    playlistOrder: i,
    collapsedPlaylists: a,
    dummyThumbnails: r,
    feedFilter: c,
    collapsedSubscriptionDates: u,
    subscriptionFolders: l,
    quickAddPlaylistEnabled: S,
    quickAddPlaylistId: T,
    quickAddPlaylistTitle: E,
    showSubscriptionStatusLine: g,
    tagCollection: U,
    customNotifications: ge,
    hideCreateButton: we
  };
}
async function ce() {
  if (B()) {
    const t = await chrome.storage.local.get(w);
    return P(t[w]);
  }
  try {
    const t = localStorage.getItem(w);
    return P(t ? JSON.parse(t) : void 0);
  } catch {
    return { ...m };
  }
}
function K(t) {
  if (!t || typeof t != "object")
    return { ...A };
  const e = t, n = typeof e.status == "string" && ke.has(e.status) ? e.status : A.status;
  return {
    enabled: typeof e.enabled == "boolean" ? e.enabled : A.enabled,
    autoSync: typeof e.autoSync == "boolean" ? e.autoSync : A.autoSync,
    customClientId: typeof e.customClientId == "string" ? e.customClientId : A.customClientId,
    lastSyncedAt: typeof e.lastSyncedAt == "number" ? e.lastSyncedAt : null,
    localUpdatedAt: typeof e.localUpdatedAt == "number" ? e.localUpdatedAt : A.localUpdatedAt,
    remoteUpdatedAt: typeof e.remoteUpdatedAt == "number" ? e.remoteUpdatedAt : null,
    driveFileId: typeof e.driveFileId == "string" ? e.driveFileId : null,
    status: n,
    lastError: typeof e.lastError == "string" ? e.lastError : null
  };
}
async function b() {
  if (B()) {
    const t = await chrome.storage.local.get(v);
    return K(t[v]);
  }
  try {
    const t = localStorage.getItem(v);
    return K(t ? JSON.parse(t) : void 0);
  } catch {
    return { ...A };
  }
}
async function Ue(t) {
  const e = K(t);
  if (B()) {
    await chrome.storage.local.set({ [v]: e });
    return;
  }
  localStorage.setItem(v, JSON.stringify(e)), window.dispatchEvent(new CustomEvent("ytc-drive-sync-state-updated", { detail: e }));
}
async function d(t) {
  const e = await b(), n = K({ ...e, ...t });
  return await Ue(n), n;
}
async function le(t, e) {
  const n = P(t);
  B() ? await chrome.storage.local.set({ [w]: n }) : (localStorage.setItem(w, JSON.stringify(n)), window.dispatchEvent(new CustomEvent("ytc-settings-updated", { detail: n }))), e != null && e.fromRemote || await d({
    localUpdatedAt: (e == null ? void 0 : e.updatedAt) ?? Date.now()
  });
}
const ue = "https://www.googleapis.com/drive/v3", oe = "https://www.googleapis.com/upload/drive/v3", Fe = "https://accounts.google.com/o/oauth2/v2/auth", M = "ytc_drive_web_token";
let _ = null;
class G extends Error {
  constructor() {
    super(
      "Google Drive 同期の OAuth 2.0 クライアント ID が未設定です。オプション画面でクライアント ID を入力するか、manifest.json に oauth2 を設定してください。"
    ), this.name = "DriveAuthUnconfiguredError";
  }
}
class de extends Error {
  constructor(n, o) {
    super(n);
    X(this, "status");
    this.name = "DriveApiError", this.status = o;
  }
}
function k() {
  var t;
  try {
    const n = (t = chrome.runtime.getManifest().oauth2) == null ? void 0 : t.client_id;
    return typeof n == "string" && n.trim().length > 0 && !n.includes("YOUR_CLIENT_ID");
  } catch {
    return !1;
  }
}
function fe() {
  try {
    return chrome.identity.getRedirectURL();
  } catch {
    return "";
  }
}
function Oe(t) {
  return new Promise((e, n) => {
    chrome.identity.getAuthToken({ interactive: t }, (o) => {
      if (chrome.runtime.lastError) {
        n(new Error(chrome.runtime.lastError.message ?? "認証トークンの取得に失敗しました"));
        return;
      }
      const s = typeof o == "string" ? o : o && typeof o == "object" && "token" in o ? o.token : void 0;
      if (!s) {
        n(new Error("Google アカウントの認証トークンを取得できませんでした。"));
        return;
      }
      e(s);
    });
  });
}
async function Ne(t) {
  const e = (n) => !!(n && typeof n.token == "string" && n.token.length > 0 && typeof n.expiresAt == "number" && n.clientId === t && n.expiresAt - 6e4 > Date.now());
  if (e(_))
    return _.token;
  try {
    const o = (await chrome.storage.local.get(M))[M];
    if (e(o))
      return _ = o, o.token;
  } catch {
  }
  return null;
}
async function Le(t) {
  _ = t;
  try {
    await chrome.storage.local.set({ [M]: t });
  } catch {
  }
}
async function se(t, e) {
  const n = fe(), o = new URLSearchParams({
    client_id: t,
    redirect_uri: n,
    response_type: "token",
    scope: Ae,
    include_granted_scopes: "true"
  });
  e || o.set("prompt", "none");
  const s = `${Fe}?${o.toString()}`, i = await new Promise((E, g) => {
    chrome.identity.launchWebAuthFlow({ url: s, interactive: e }, (U) => {
      if (chrome.runtime.lastError) {
        g(new Error(chrome.runtime.lastError.message ?? "Google 認証がキャンセルされました。"));
        return;
      }
      if (!U) {
        g(new Error("Google 認証から応答がありませんでした。"));
        return;
      }
      E(U);
    });
  }), a = i.indexOf("#"), r = a >= 0 ? i.slice(a + 1) : "", c = new URLSearchParams(r), u = c.get("error");
  if (u)
    throw new Error(`Google 認証エラー: ${u}`);
  const l = c.get("access_token");
  if (!l)
    throw new Error("認証応答にアクセストークンが含まれていませんでした。");
  const S = Number(c.get("expires_in") ?? "3600"), T = Number.isFinite(S) && S > 0 ? S : 3600;
  return await Le({
    token: l,
    expiresAt: Date.now() + T * 1e3,
    clientId: t
  }), l;
}
async function Pe(t, e) {
  const n = await Ne(t);
  if (n)
    return n;
  try {
    return await se(t, !1);
  } catch {
    if (!e)
      throw new Error(
        "アクセストークンの有効期限が切れています。「今すぐ同期」などから再認証してください。"
      );
  }
  return se(t, !0);
}
async function re(t, e) {
  if (k())
    return Oe(e);
  const n = t.trim();
  if (n.length > 0)
    return Pe(n, e);
  throw new G();
}
async function Y(t) {
  _ = null;
  try {
    await chrome.storage.local.remove(M);
  } catch {
  }
  k() && t && await new Promise((e) => {
    chrome.identity.removeCachedAuthToken({ token: t }, () => e());
  });
}
async function W(t, e, n) {
  const o = await re(t, e);
  try {
    return await n(o);
  } catch (s) {
    if (s instanceof de && s.status === 401) {
      await Y(o);
      const i = await re(t, e);
      return n(i);
    }
    throw s;
  }
}
async function j(t, e) {
  var o;
  let n = "";
  try {
    const s = await t.json();
    typeof ((o = s == null ? void 0 : s.error) == null ? void 0 : o.message) == "string" && (n = ` (${s.error.message})`);
  } catch {
  }
  return new de(
    `${e}に失敗しました [HTTP ${t.status}]${n}`,
    t.status
  );
}
async function q(t) {
  const e = `name='${N}' and trashed=false`, n = new URLSearchParams({
    spaces: "appDataFolder",
    q: e,
    fields: "files(id,name,modifiedTime)",
    pageSize: "5"
  }), o = await fetch(`${ue}/files?${n.toString()}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${t}`
    }
  });
  if (!o.ok)
    throw await j(o, "Google Drive 上の設定ファイル検索");
  const s = await o.json();
  return !Array.isArray(s.files) || s.files.length === 0 ? null : s.files[0];
}
async function me(t, e) {
  const n = await fetch(`${ue}/files/${encodeURIComponent(e)}?alt=media`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${t}`
    }
  });
  if (!n.ok)
    throw await j(n, "Google Drive からの設定読み込み");
  const o = await n.json();
  if (!o || typeof o != "object" || !o.settings)
    throw new Error("Google Drive 上の設定ファイル形式が不正です。");
  return {
    schemaVersion: typeof o.schemaVersion == "number" ? o.schemaVersion : ie,
    app: "KubeDeck",
    updatedAt: typeof o.updatedAt == "number" ? o.updatedAt : Date.now(),
    settings: P(o.settings)
  };
}
async function Ke(t, e, n) {
  const o = JSON.stringify(e, null, 2);
  if (n) {
    const u = await fetch(
      `${oe}/files/${encodeURIComponent(n)}?uploadType=media&fields=id,name,modifiedTime`,
      {
        method: "PATCH",
        headers: {
          Authorization: `Bearer ${t}`,
          "Content-Type": "application/json; charset=UTF-8"
        },
        body: o
      }
    );
    if (!u.ok)
      throw await j(u, "Google Drive への設定更新");
    const l = await u.json();
    return {
      id: l.id,
      name: N,
      modifiedTime: l.modifiedTime
    };
  }
  const s = `-------kubedeck-${Date.now()}`, i = {
    name: N,
    parents: ["appDataFolder"],
    mimeType: "application/json"
  }, a = [
    `--${s}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    JSON.stringify(i),
    `--${s}`,
    "Content-Type: application/json; charset=UTF-8",
    "",
    o,
    `--${s}--`
  ].join(`\r
`), r = await fetch(
    `${oe}/files?uploadType=multipart&fields=id,name,modifiedTime`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${t}`,
        "Content-Type": `multipart/related; boundary=${s}`
      },
      body: a
    }
  );
  if (!r.ok)
    throw await j(r, "Google Drive への設定新規保存");
  const c = await r.json();
  return {
    id: c.id,
    name: N,
    modifiedTime: c.modifiedTime
  };
}
const Me = 3e3;
let D = !1, y = !1, h = null, ae = !1;
function z(t) {
  return k() || t.customClientId.trim().length > 0;
}
async function f() {
  const [t, e] = await Promise.all([b(), ce()]), n = k();
  return {
    state: !n && t.customClientId.trim().length === 0 && t.status === "idle" ? { ...t, status: "unconfigured" } : t,
    settings: e,
    redirectUri: fe(),
    hasManifestOAuth: n
  };
}
function H(t) {
  return t instanceof Error && t.message ? t.message : "Google Drive との同期中に不明なエラーが発生しました。";
}
async function je(t) {
  const e = await b(), n = typeof t.customClientId == "string" ? t.customClientId.trim() : e.customClientId;
  n !== e.customClientId && await Y();
  const s = k() || n.length > 0, i = typeof t.enabled == "boolean" ? t.enabled : e.enabled, a = typeof t.autoSync == "boolean" ? t.autoSync : e.autoSync;
  return !(await d({
    enabled: i,
    autoSync: a,
    customClientId: n,
    status: s ? e.status === "unconfigured" ? "idle" : e.status : "unconfigured",
    lastError: s ? null : e.lastError
  })).enabled && h && (clearTimeout(h), h = null), {
    ok: !0,
    snapshot: await f(),
    message: "同期設定を更新しました。"
  };
}
async function V(t = !0) {
  if (y)
    return {
      ok: !1,
      snapshot: await f(),
      error: "別の同期処理を実行中です。少し待ってから再度お試しください。"
    };
  y = !0;
  const e = await b();
  try {
    await d({ status: "syncing", lastError: null });
    const n = await ce(), o = Date.now(), s = {
      schemaVersion: ie,
      app: "KubeDeck",
      updatedAt: e.localUpdatedAt > 0 ? e.localUpdatedAt : o,
      settings: n
    }, i = await W(e.customClientId, t, async (a) => {
      const r = e.driveFileId ? { id: e.driveFileId, name: "" } : await q(a);
      return Ke(a, s, (r == null ? void 0 : r.id) ?? null);
    });
    return await d({
      status: "synced",
      driveFileId: i.id,
      lastSyncedAt: Date.now(),
      remoteUpdatedAt: s.updatedAt,
      localUpdatedAt: s.updatedAt,
      lastError: null
    }), {
      ok: !0,
      snapshot: await f(),
      message: "現在の KubeDeck 設定を Google Drive に保存しました。"
    };
  } catch (n) {
    const o = H(n);
    return await d({
      status: n instanceof G ? "unconfigured" : "error",
      lastError: o
    }), {
      ok: !1,
      snapshot: await f(),
      error: o
    };
  } finally {
    y = !1;
  }
}
async function Ve(t = !0) {
  if (y)
    return {
      ok: !1,
      snapshot: await f(),
      error: "別の同期処理を実行中です。少し待ってから再度お試しください。"
    };
  y = !0;
  const e = await b();
  try {
    await d({ status: "syncing", lastError: null });
    const n = await W(e.customClientId, t, async (o) => {
      const s = await q(o);
      if (!s) return null;
      const i = await me(o, s.id);
      return { fileId: s.id, envelope: i };
    });
    if (!n)
      return await d({
        status: "idle",
        driveFileId: null,
        lastError: null
      }), {
        ok: !0,
        snapshot: await f(),
        message: "Google Drive 上に保存済みの設定ファイルはまだ見つかりませんでした。"
      };
    D = !0;
    try {
      await le(n.envelope.settings, { fromRemote: !0 });
    } finally {
      setTimeout(() => {
        D = !1;
      }, 200);
    }
    return await d({
      status: "synced",
      driveFileId: n.fileId,
      lastSyncedAt: Date.now(),
      remoteUpdatedAt: n.envelope.updatedAt,
      localUpdatedAt: n.envelope.updatedAt,
      lastError: null
    }), {
      ok: !0,
      snapshot: await f(),
      message: "Google Drive から KubeDeck 設定を復元しました。"
    };
  } catch (n) {
    const o = H(n);
    return await d({
      status: n instanceof G ? "unconfigured" : "error",
      lastError: o
    }), {
      ok: !1,
      snapshot: await f(),
      error: o
    };
  } finally {
    y = !1;
  }
}
async function ye(t = !0) {
  if (y)
    return {
      ok: !1,
      snapshot: await f(),
      error: "別の同期処理を実行中です。少し待ってから再度お試しください。"
    };
  y = !0;
  const e = await b();
  try {
    await d({ status: "syncing", lastError: null });
    const n = await W(e.customClientId, t, async (i) => {
      const a = await q(i);
      if (!a) return null;
      const r = await me(i, a.id);
      return { fileId: a.id, envelope: r };
    });
    if (!n)
      return y = !1, V(t);
    const o = n.envelope.updatedAt, s = e.localUpdatedAt;
    if (o > s) {
      D = !0;
      try {
        await le(n.envelope.settings, { fromRemote: !0 });
      } finally {
        setTimeout(() => {
          D = !1;
        }, 200);
      }
      return await d({
        status: "synced",
        driveFileId: n.fileId,
        lastSyncedAt: Date.now(),
        remoteUpdatedAt: o,
        localUpdatedAt: o,
        lastError: null
      }), {
        ok: !0,
        snapshot: await f(),
        message: "Google Drive の新しい設定をこの端末に反映しました。"
      };
    }
    return s > o ? (y = !1, V(t)) : (await d({
      status: "synced",
      driveFileId: n.fileId,
      lastSyncedAt: Date.now(),
      remoteUpdatedAt: o,
      lastError: null
    }), {
      ok: !0,
      snapshot: await f(),
      message: "Google Drive とこの端末の設定はすでに最新です。"
    });
  } catch (n) {
    const o = H(n);
    return await d({
      status: n instanceof G ? "unconfigured" : "error",
      lastError: o
    }), {
      ok: !1,
      snapshot: await f(),
      error: o
    };
  } finally {
    y = !1;
  }
}
async function Be() {
  h && (clearTimeout(h), h = null);
  const t = await b();
  await Y();
  const e = z(t);
  return await d({
    enabled: !1,
    driveFileId: null,
    status: e ? "idle" : "unconfigured",
    lastError: null
  }), {
    ok: !0,
    snapshot: await f(),
    message: "Google Drive 連携を解除しました。"
  };
}
function Ge() {
  h && clearTimeout(h), h = setTimeout(() => {
    h = null, (async () => {
      const t = await b();
      !t.enabled || !t.autoSync || !z(t) || await V(!1);
    })();
  }, Me);
}
function Re() {
  ae || (ae = !0, chrome.storage.onChanged.addListener((t, e) => {
    e !== "local" || !t[w] || D || Ge();
  }), (async () => {
    const t = await b();
    t.enabled && z(t) && await ye(!1);
  })());
}
const $e = 0.8, x = /* @__PURE__ */ new Set();
async function pe(t, e) {
  if (!(!e || !e.includes("youtube.com")) && !x.has(t))
    try {
      const n = await chrome.tabs.getZoom(t);
      Math.abs(n - 1) < 0.01 && await chrome.tabs.setZoom(t, $e), x.add(t);
    } catch {
    }
}
async function he() {
  try {
    const t = await chrome.tabs.query({ url: "*://*.youtube.com/*" });
    for (const e of t)
      e.id !== void 0 && await pe(e.id, e.url);
  } catch {
  }
}
async function xe() {
  try {
    const e = (await chrome.storage.local.get(L))[L];
    typeof e == "number" && (await chrome.storage.local.remove(L), await chrome.tabs.reload(e));
  } catch {
  }
}
xe();
he();
Re();
async function Ye(t) {
  switch (t.type) {
    case "KUBEDECK_SYNC_GET_STATUS":
      return { ok: !0, snapshot: await f() };
    case "KUBEDECK_SYNC_UPDATE_CONFIG":
      return je(t.patch);
    case "KUBEDECK_SYNC_NOW":
      return ye(t.interactive ?? !0);
    case "KUBEDECK_SYNC_PUSH":
      return V(t.interactive ?? !0);
    case "KUBEDECK_SYNC_PULL":
      return Ve(t.interactive ?? !0);
    case "KUBEDECK_SYNC_SIGN_OUT":
      return Be();
    case "KUBEDECK_OPEN_OPTIONS":
      return await chrome.runtime.openOptionsPage(), { ok: !0 };
  }
}
chrome.runtime.onMessage.addListener((t, e, n) => {
  if (!t || typeof t != "object" || !("type" in t))
    return !1;
  const o = t.type;
  return typeof o != "string" || !o.startsWith("KUBEDECK_") ? !1 : (Ye(t).then((s) => n(s)).catch((s) => {
    n({
      ok: !1,
      error: s instanceof Error ? s.message : "同期メッセージの処理に失敗しました。"
    });
  }), !0);
});
chrome.runtime.onInstalled.addListener(async () => {
  (await chrome.storage.local.get(w))[w] || await chrome.storage.local.set({ [w]: m }), await he();
});
chrome.tabs.onUpdated.addListener((t, e, n) => {
  var o;
  (e.status === "loading" || e.status === "complete") && ((o = n.url) != null && o.includes("youtube.com")) && pe(t, n.url);
});
chrome.tabs.onRemoved.addListener((t) => {
  x.delete(t);
});
chrome.action.onClicked.addListener(async (t) => {
  try {
    t.id !== void 0 && t.url && t.url.includes("youtube.com") && await chrome.storage.local.set({ [L]: t.id });
  } catch {
  }
  chrome.runtime.reload();
});
