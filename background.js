const d = {
  gridColumns: 0,
  shortsColumns: 0,
  playlistOrder: [],
  collapsedPlaylists: {}
}, s = "ytc_settings", a = "ytc_pending_reload_tab_id", l = 0.8, c = /* @__PURE__ */ new Set();
async function r(t, o) {
  if (!(!o || !o.includes("youtube.com")) && !c.has(t))
    try {
      const e = await chrome.tabs.getZoom(t);
      Math.abs(e - 1) < 0.01 && await chrome.tabs.setZoom(t, l), c.add(t);
    } catch {
    }
}
async function n() {
  try {
    const t = await chrome.tabs.query({ url: "*://*.youtube.com/*" });
    for (const o of t)
      o.id !== void 0 && await r(o.id, o.url);
  } catch {
  }
}
async function u() {
  try {
    const o = (await chrome.storage.local.get(a))[a];
    typeof o == "number" && (await chrome.storage.local.remove(a), await chrome.tabs.reload(o));
  } catch {
  }
}
u();
n();
chrome.runtime.onInstalled.addListener(async () => {
  (await chrome.storage.local.get(s))[s] || await chrome.storage.local.set({ [s]: d }), await n();
});
chrome.tabs.onUpdated.addListener((t, o, e) => {
  var i;
  (o.status === "loading" || o.status === "complete") && ((i = e.url) != null && i.includes("youtube.com")) && r(t, e.url);
});
chrome.tabs.onRemoved.addListener((t) => {
  c.delete(t);
});
chrome.action.onClicked.addListener(async (t) => {
  try {
    t.id !== void 0 && t.url && t.url.includes("youtube.com") && await chrome.storage.local.set({ [a]: t.id });
  } catch {
  }
  chrome.runtime.reload();
});
