// open_tab.cjs <url>  (CDP_PORT, default 19222)
// Opens <url> WITHOUT piling up tabs (2026-12-05):
//   1. a tab already on the same site (www. ignored) -> bring it to the front; navigate only if the URL differs
//   2. else a blank / new-tab page -> reuse it
//   3. else open one new tab
// Prints: reused|blank|new <tabId> <url>
const WebSocket = globalThis.WebSocket || require("ws");
const PORT = process.env.CDP_PORT || 19222, BASE = "http://127.0.0.1:" + PORT;
const want = process.argv[2]; if (!want) { console.error("usage: open_tab.cjs <url>"); process.exit(2); }
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return ""; } };
const norm = u => u.replace(/[?#].*$/, "").replace(/\/+$/, "");
const blank = u => /^(about:blank|chrome:\/\/new-?tab|chrome-search:\/\/local-ntp)/.test(u);
const get = async p => (await fetch(BASE + p, { signal: AbortSignal.timeout(8000) })).json();
function nav(t, url) { return new Promise((res, rej) => {
  const ws = new WebSocket(t.webSocketDebuggerUrl); const to = setTimeout(() => rej(new Error("navigate timed out")), 15000);
  ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: "Page.navigate", params: { url } }));
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id === 1) { clearTimeout(to); ws.close(); m.error ? rej(new Error(m.error.message)) : res(); } };
  ws.onerror = () => { clearTimeout(to); rej(new Error("tab socket would not open")); }; }); }
(async () => {
  const pages = (await get("/json")).filter(t => t.type === "page");
  let t = pages.find(p => host(p.url) && host(p.url) === host(want)), how = "reused";
  if (!t) { t = pages.find(p => blank(p.url)); how = "blank"; }
  if (!t) { t = await (await fetch(BASE + "/json/new?" + want, { method: "PUT" })).json(); console.log("new", t.id, want); return; }
  await fetch(BASE + "/json/activate/" + t.id);
  if (norm(t.url) !== norm(want)) await nav(t, want);
  console.log(how, t.id, want);
})().catch(e => { console.error("open_tab: " + e.message); process.exit(1); });
