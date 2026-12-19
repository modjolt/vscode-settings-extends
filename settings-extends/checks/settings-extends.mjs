// Starts the built VS Code's own web server with a throwaway profile and opens it in headless Chrome on a
// folder. Settings come from real files, as a person writes them: the user settings this server reads
// (data/Machine/settings.json) and the folder's .vscode/settings.json. What the window then shows is read
// back: its title, the status bar, the Explorer. The workbench is the same code as in the desktop app.
//
//   node settings-extends.mjs stock   settings without "extends" apply as before, and folder settings still
//                                     override user settings  (guard)
//   node settings-extends.mjs user    "extends" in the user settings: the other file applies, the user's own
//                                     settings override it, and a change to the other file applies live  (proof)
//   node settings-extends.mjs folder  "extends" in .vscode/settings.json with a path outside the folder, a chain
//                                     of two files that extend each other, and "[language]" blocks merged  (proof)
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";

const mode = process.argv[2];
if (!["stock", "user", "folder"].includes(mode)) {
  console.error("usage: node settings-extends.mjs stock|user|folder");
  process.exit(2);
}
const app = process.cwd();
const main = path.join(app, "out/server-main.js");
if (!fs.existsSync(main)) {
  console.error("no built VS Code in " + app + " (run the build first)");
  process.exit(2);
}
const browser = [
  process.env.CHROME,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
].find((c) => c && fs.existsSync(c));
if (!browser) {
  console.error("no Chrome/Chromium found; set CHROME");
  process.exit(2);
}

// inside the app's own ignored build folder: a short path, which the server needs for its sockets
fs.mkdirSync(path.join(app, ".build"), { recursive: true });
const dir = fs.mkdtempSync(path.join(app, ".build", "se-"));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), "se-chrome-"));
const settings = path.join(dir, "data/data/Machine/settings.json");
// the folder and the shared settings beside it: in the temporary folder, outside the app
const root = fs.mkdtempSync(path.join(os.tmpdir(), "se-ws-"));
const work = path.join(root, "work");
fs.mkdirSync(path.dirname(settings), { recursive: true });
fs.mkdirSync(work);
fs.writeFileSync(path.join(work, "a.txt"), "hello\n");
fs.writeFileSync(path.join(work, "hidden.txt"), "not shown when excluded\n");
const machine = path.dirname(settings);
const json = (file, value) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value, null, 2)); };
const base = {
  "workbench.startupEditor": "none", "telemetry.telemetryLevel": "off", "extensions.autoCheckUpdates": false,
  "workbench.secondarySideBar.defaultVisibility": "hidden", "chat.disableAIFeatures": true, "git.enabled": false,
};
if (mode === "user") {
  json(path.join(machine, "base.json"), { "window.title": "from-base ${activeEditorShort}", "workbench.statusBar.visible": false });
  json(settings, { ...base, "extends": "./base.json", "workbench.statusBar.visible": true });
} else if (mode === "folder") {
  json(settings, { ...base, "window.title": "settings-extends-check ${activeEditorShort}" });
  const shared = path.join(root, "shared");
  json(path.join(shared, "team.json"), { "extends": ["./company.json"], "files.exclude": { "**/hidden.txt": true }, "editor.detectIndentation": false, "[plaintext]": { "editor.tabSize": 7 } });
  // extends team.json back: a loop must not hang or fail
  json(path.join(shared, "company.json"), { "extends": "./team.json", "[plaintext]": { "editor.tabSize": 3 } });
  json(path.join(work, ".vscode/settings.json"), { "extends": "../../shared/team.json", "[plaintext]": { "editor.insertSpaces": false } });
} else {
  json(settings, { ...base, "window.title": "settings-extends-check ${activeEditorShort}", "editor.detectIndentation": false, "editor.tabSize": 5 });
  json(path.join(work, ".vscode/settings.json"), { "files.exclude": { "**/hidden.txt": true }, "[plaintext]": { "editor.tabSize": 6, "editor.insertSpaces": false } });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let log = "";
const start = (command, args, env = {}) => {
  const child = spawn(command, args, { cwd: app, env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] });
  child.stdout.on("data", (d) => (log += d));
  child.stderr.on("data", (d) => (log += d));
  return child;
};
const server = start(process.execPath, [main, "--host", "127.0.0.1", "--port", "0", "--without-connection-token", "--accept-server-license-terms",
  "--server-data-dir", path.join(dir, "data"), "--telemetry-level", "off"], { NODE_ENV: "development", VSCODE_DEV: "1" });
// --no-sandbox: a browser cannot start its own sandbox inside the operating-system sandbox this check runs in
const chrome = start(browser, ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-crash-reporter", "--disable-breakpad",
  "--no-first-run", "--no-default-browser-check", "--disable-extensions", "--disable-background-networking", "--disable-sync",
  "--window-size=1280,800", "--user-data-dir=" + profile, "--remote-debugging-port=0", "about:blank"]);
const end = async (code) => {
  for (const child of [chrome, server]) { try { child.kill("SIGKILL"); } catch {} }
  await sleep(1500);
  for (const d of [dir, profile, root]) { try { fs.rmSync(d, { recursive: true, force: true, maxRetries: 5 }); } catch {} }
  process.exit(code);
};
const fail = (message) => { console.error("FAIL: " + message); return end(1); };
const until = async (what, seconds, f) => {
  for (let i = 0; i < seconds * 4; i++) { const v = await f().catch(() => null); if (v) return v; await sleep(250); }
  console.error(log.slice(-1500));
  await fail(what);
};

const web = await until("the VS Code server did not start", 60, async () => /Extension host agent listening on (\d+)/.exec(log)?.[1]);
const port = await until("the browser did not start", 60, async () => /DevTools listening on ws:\/\/[^:]+:(\d+)/.exec(log)?.[1]);
const page = await until("no browser page", 30, async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"));
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d.result ?? {}); waiting.delete(d.id); };
const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (expression) => (await send("Runtime.evaluate", { expression, returnByValue: true })).result?.value;
const file = "vscode-remote://127.0.0.1:" + web + path.join(work, "a.txt");
await send("Page.enable");
await send("Page.navigate", { url: `http://127.0.0.1:${web}/?folder=${encodeURIComponent(work)}&payload=${encodeURIComponent(JSON.stringify([["openFile", file]]))}` });
await send("DOM.enable");
await send("CSS.enable");
const box = (selector) => js(`(() => { const e = ${selector}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
const mouse = async (type, x, y, button = "left", clickCount = 1) => send("Input.dispatchMouseEvent", { type, x, y, button, buttons: type === "mouseReleased" ? 0 : (button === "middle" ? 4 : 1), clickCount });
const click = async (b, { button = "left", count = 1 } = {}) => {
  const x = b.x + b.w / 2, y = b.y + b.h / 2;
  await send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
  for (let c = 1; c <= count; c++) { await mouse("mousePressed", x, y, button, c); await mouse("mouseReleased", x, y, button, c); }
};

const title = () => js("document.title");
const statusItems = () => js(`[...document.querySelectorAll(".part.statusbar .statusbar-item")].map(e => e.textContent.trim()).filter(Boolean)`);
const statusVisible = () => js(`(() => { const s = document.querySelector(".part.statusbar"); if (!s) return false; const r = s.getBoundingClientRect(); return r.height > 0 && getComputedStyle(s).display !== "none"; })()`);
const explorer = () => js(`[...document.querySelectorAll(".explorer-folders-view .monaco-list-row .label-name")].map(e => e.textContent)`);
const tab = async () => (await statusItems()).find((t) => /^(Tab Size|Spaces):/.test(t));

if (mode === "user") {
  await until("the window title from base.json (extended by the user settings) did not apply", 60, async () => (await title())?.startsWith("from-base") && (await title()).includes("a.txt"));
  await sleep(1500);
  if (!(await statusVisible())) await fail("the user's own setting (status bar visible) should override base.json (status bar hidden)");
  json(path.join(machine, "base.json"), { "window.title": "base-edited ${activeEditorShort}", "workbench.statusBar.visible": false });
  await until("a change to base.json did not apply while the window was open", 30, async () => (await title())?.startsWith("base-edited"));
  console.log("OK: \"extends\": \"./base.json\" in the user settings applies base.json (the window title came from it), the user's own setting overrides it (status bar visible although base.json hides it), and editing base.json applies live");
  await end(0);
}

await until("the window did not get its settings", 60, async () => (await title())?.startsWith("settings-extends-check") && (await title()).includes("a.txt"));
await until("the Explorer did not list the folder", 30, async () => (await explorer()).includes("a.txt"));
await sleep(2000);
const files = await explorer();
const indent = await until("no indentation item in the status bar", 20, tab);
if (mode === "stock") {
  if (files.includes("hidden.txt")) await fail("files.exclude from the folder settings should hide hidden.txt: " + files);
  if (indent !== "Tab Size: 6") await fail("the folder's [plaintext] settings (tab size 6, tabs) should override the user's tab size 5, status bar: " + indent);
  console.log("OK: without \"extends\", user and folder settings apply as before: files.exclude in .vscode/settings.json hides hidden.txt, and its [plaintext] block (tab size 6, tabs) overrides the user's tab size 5");
  await end(0);
}
// mode folder
if (files.includes("hidden.txt")) await fail("files.exclude from ../../shared/team.json (extended by .vscode/settings.json) should hide hidden.txt, the Explorer shows: " + files);
if (indent !== "Tab Size: 7") await fail("expected \"Tab Size: 7\": tab size 7 from team.json's [plaintext] (overriding company.json's 3) and tabs from the folder's own [plaintext], the status bar shows: " + indent);
console.log("OK: \"extends\": \"../../shared/team.json\" in .vscode/settings.json applies a file outside the folder (its files.exclude hides hidden.txt); team.json extends company.json, which extends team.json back, without hanging; \"[plaintext]\" blocks merge key by key: tab size 7 from team.json over company.json's 3, and tabs from the folder's own block (status bar: Tab Size: 7)");
await end(0);
