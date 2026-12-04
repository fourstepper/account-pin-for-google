#!/usr/bin/env node
// Renders 1280x800 store screenshots from the real HTML/JS/CSS in this repo
// using playwright-core and a minimal chrome.* stub with fake data. Runs only
// in CI (or a throwaway container), never on the host.
//
// Usage: PLAYWRIGHT_DIR=/tmp/pw node .github/scripts/screenshots.mjs <out-dir>

import http from "node:http";
import { mkdir, readFile, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

const outDir = process.argv[2];
if (!outDir) {
  console.error("Usage: node .github/scripts/screenshots.mjs <out-dir>");
  process.exit(1);
}

const repoRoot = path.resolve(import.meta.dirname, "../..");
const playwrightDir = process.env.PLAYWRIGHT_DIR;
const require = createRequire(playwrightDir ? path.join(playwrightDir, "package.json") : import.meta.url);
const { chromium } = require("playwright-core");

const ACTIVE_TAB_URL = "https://mail.google.com/mail/u/0/#inbox";

// Fake accounts and settings matching store/listing.md. Never use real addresses.
const now = Date.now();
const MOCK_STATE = {
  local: {
    accounts: [
      { email: "personal@example.com", index: 0, signedOut: false },
      { email: "work@example.com", index: 1, signedOut: false },
    ],
    accountsReadAt: now,
    accountsCheckedAt: now,
    accountsError: null,
    accountsStale: false,
    rulesError: null,
  },
  sync: {
    settings: {
      defaultEmail: "personal@example.com",
      overrides: {
        calendar: "work@example.com",
        cloudConsole: "work@example.com",
        analytics: "work@example.com",
        gemini: "work@example.com",
        search: "off",
      },
    },
  },
  activeTab: { id: 1, url: ACTIVE_TAB_URL },
};

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
};

// Typography polish applied only during screenshot capture so Linux headless
// Chromium renders crisp Inter + JetBrains Mono instead of DejaVu/Liberation.
const FONT_OVERRIDE_CSS = `
  html, body { background: #fff; }
  body, button {
    font-family: "Inter", system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  input[type="text"], select, code, .result, ul, pre {
    font-family: "JetBrains Mono", ui-monospace, monospace;
  }
`;

// Framed 800x500 CSS page rendered at 1.6x HiDPI (= exact 1280x800 px),
// avoiding CSS transform scaling so text and borders stay vector-sharp.
const POPUP_FRAME_HTML = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        width: 800px;
        height: 500px;
        background: #eef0f8;
        font-family: "Inter", system-ui, sans-serif;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        -webkit-font-smoothing: antialiased;
      }
      .window {
        width: 728px;
        height: 444px;
        background: #fff;
        border: 1px solid #d5d9ea;
        border-radius: 10px;
        box-shadow: 0 14px 36px rgba(32, 41, 86, 0.14);
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .toolbar {
        height: 42px;
        background: #f6f7fc;
        border-bottom: 1px solid #e2e5f1;
        padding: 0 14px;
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .dots {
        display: flex;
        gap: 6px;
      }
      .dots span {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #cfd4e6;
      }
      .address {
        flex: 1;
        height: 26px;
        background: #fff;
        border: 1px solid #d7dbe8;
        border-radius: 999px;
        padding: 0 12px;
        display: flex;
        align-items: center;
        color: #394058;
        font: 11px "JetBrains Mono", ui-monospace, monospace;
      }
      .ext-btn {
        width: 28px;
        height: 28px;
        border-radius: 7px;
        background: #e3e6f7;
        border: 1px solid #b8c0e6;
        display: flex;
        align-items: center;
        justify-content: center;
      }
      .ext-btn img {
        width: 20px;
        height: 20px;
        display: block;
      }
      .content {
        position: relative;
        flex: 1;
        padding: 20px 24px;
        background: #fff;
      }
      .skeleton-row {
        display: flex;
        align-items: center;
        gap: 14px;
        padding: 12px 0;
        border-bottom: 1px solid #f0f2f7;
      }
      .skeleton-bar {
        height: 10px;
        border-radius: 5px;
        background: #edf0f7;
      }
      .popup-wrap {
        position: absolute;
        top: 8px;
        right: 14px;
        background: #fff;
        border: 1px solid #cfd4e6;
        border-radius: 8px;
        box-shadow: 0 10px 28px rgba(32, 41, 86, 0.2);
        overflow: hidden;
      }
      iframe {
        display: block;
        border: 0;
        background: #fff;
        width: 340px;
        height: 1px;
        overflow: hidden;
      }
    </style>
  </head>
  <body>
    <div class="window">
      <div class="toolbar">
        <div class="dots"><span></span><span></span><span></span></div>
        <div class="address">${ACTIVE_TAB_URL}</div>
        <div class="ext-btn"><img src="/icons/icon-128.png" alt="" /></div>
      </div>
      <div class="content">
        <div class="skeleton-row"><div class="skeleton-bar" style="width: 90px"></div><div class="skeleton-bar" style="width: 210px"></div></div>
        <div class="skeleton-row"><div class="skeleton-bar" style="width: 75px"></div><div class="skeleton-bar" style="width: 240px"></div></div>
        <div class="skeleton-row"><div class="skeleton-bar" style="width: 105px"></div><div class="skeleton-bar" style="width: 185px"></div></div>
        <div class="skeleton-row"><div class="skeleton-bar" style="width: 85px"></div><div class="skeleton-bar" style="width: 225px"></div></div>
        <div class="skeleton-row"><div class="skeleton-bar" style="width: 100px"></div><div class="skeleton-bar" style="width: 195px"></div></div>
        <div class="skeleton-row"><div class="skeleton-bar" style="width: 70px"></div><div class="skeleton-bar" style="width: 230px"></div></div>
        <div class="skeleton-row"><div class="skeleton-bar" style="width: 95px"></div><div class="skeleton-bar" style="width: 200px"></div></div>
        <div class="skeleton-row"><div class="skeleton-bar" style="width: 80px"></div><div class="skeleton-bar" style="width: 215px"></div></div>
        <div class="popup-wrap">
          <iframe id="popup" src="/popup.html" scrolling="no"></iframe>
        </div>
      </div>
    </div>
  </body>
</html>`;

// Framed 1024x640 CSS page rendered at 1.25x HiDPI (= exact 1280x800 px),
// showing the real /options.html at native 100% scale with zero zoom blur.
const OPTIONS_FRAME_HTML = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <style>
      * { box-sizing: border-box; }
      html, body {
        margin: 0;
        width: 1024px;
        height: 640px;
        background: #eef0f8;
        font-family: "Inter", system-ui, sans-serif;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        -webkit-font-smoothing: antialiased;
      }
      .window {
        width: 944px;
        height: 584px;
        background: #fff;
        border: 1px solid #d5d9ea;
        border-radius: 10px;
        box-shadow: 0 14px 36px rgba(32, 41, 86, 0.14);
        display: flex;
        flex-direction: column;
        overflow: hidden;
      }
      .toolbar {
        height: 40px;
        background: #f6f7fc;
        border-bottom: 1px solid #e2e5f1;
        padding: 0 14px;
        display: flex;
        align-items: center;
        gap: 10px;
      }
      .dots {
        display: flex;
        gap: 6px;
      }
      .dots span {
        width: 9px;
        height: 9px;
        border-radius: 50%;
        background: #cfd4e6;
      }
      .title {
        display: flex;
        align-items: center;
        gap: 8px;
        color: #2b3147;
        font-size: 12px;
        font-weight: 600;
      }
      .title img {
        width: 18px;
        height: 18px;
        display: block;
      }
      iframe {
        flex: 1;
        width: 100%;
        border: 0;
        background: #fff;
      }
    </style>
  </head>
  <body>
    <div class="window">
      <div class="toolbar">
        <div class="dots"><span></span><span></span><span></span></div>
        <div class="title"><img src="/icons/icon-128.png" alt="" />Account Pin for Google™ — Options</div>
      </div>
      <iframe id="options" src="/options.html"></iframe>
    </div>
  </body>
</html>`;

function startServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer(async (req, res) => {
      try {
        const { pathname } = new URL(req.url, "http://127.0.0.1");
        if (pathname === "/__popup_frame.html") {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(POPUP_FRAME_HTML);
          return;
        }
        if (pathname === "/__options_frame.html") {
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
          res.end(OPTIONS_FRAME_HTML);
          return;
        }
        const target = path.resolve(repoRoot, `.${pathname}`);
        if (target !== repoRoot && !target.startsWith(`${repoRoot}${path.sep}`)) {
          res.writeHead(403);
          res.end("Forbidden");
          return;
        }
        const data = await readFile(target);
        const type = MIME_TYPES[path.extname(target)] ?? "application/octet-stream";
        res.writeHead(200, { "Content-Type": type });
        res.end(data);
      } catch (err) {
        res.writeHead(err?.code === "ENOENT" ? 404 : 500);
        res.end(err?.code === "ENOENT" ? "Not found" : "Server error");
      }
    });
    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      resolve({ server, origin: `http://127.0.0.1:${port}` });
    });
  });
}

function installChromeStub(state) {
  const pick = (store, keys) => {
    if (keys == null) return structuredClone(store);
    if (typeof keys === "string") {
      return keys in store ? { [keys]: structuredClone(store[keys]) } : {};
    }
    if (Array.isArray(keys)) {
      const out = {};
      for (const k of keys) {
        if (k in store) out[k] = structuredClone(store[k]);
      }
      return out;
    }
    const out = {};
    for (const [k, fallback] of Object.entries(keys)) {
      out[k] = k in store ? structuredClone(store[k]) : fallback;
    }
    return out;
  };
  const area = (store) => ({
    async get(keys) {
      return pick(store, keys);
    },
    async set() {},
  });
  window.chrome = {
    storage: {
      local: area(state.local),
      sync: area(state.sync),
      onChanged: { addListener() {} },
    },
    tabs: {
      async query() {
        return [structuredClone(state.activeTab)];
      },
      async update() {},
    },
    runtime: {
      async sendMessage() {
        return {};
      },
      async openOptionsPage() {},
    },
  };
}

async function createContext(browser, origin, viewport, deviceScaleFactor, errors) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor,
    locale: "en-US",
    timezoneId: "UTC",
  });
  // Block any accidental external requests so screenshots stay fully offline.
  await context.route("**/*", (route) => {
    if (route.request().url().startsWith(`${origin}/`)) return route.continue();
    return route.abort();
  });
  await context.addInitScript(installChromeStub, MOCK_STATE);
  context.on("page", (page) => {
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(`console.error: ${msg.text()}`);
    });
    page.on("response", (res) => {
      if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`);
    });
  });
  return context;
}

async function injectFontOverride(docHandle, extraCss = "") {
  await docHandle.evaluate(
    ([css, extra]) => {
      const style = document.createElement("style");
      style.textContent = css + extra;
      document.head.appendChild(style);
      return document.fonts.ready;
    },
    [FONT_OVERRIDE_CSS, extraCss],
  );
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const { server, origin } = await startServer();
  const browser = await chromium.launch({ headless: true });
  const errors = [];

  try {
    // 1. Framed Gmail toolbar popup (800x500 @ 1.6x = 1280x800 px).
    const popupCtx = await createContext(browser, origin, { width: 800, height: 500 }, 1.6, errors);
    const popupPage = await popupCtx.newPage();
    await popupPage.goto(`${origin}/__popup_frame.html`, { waitUntil: "networkidle" });
    await popupPage.waitForFunction(() => {
      const doc = document.getElementById("popup")?.contentDocument;
      return (
        doc?.getElementById("tab-service")?.textContent === "Gmail" &&
        doc?.querySelectorAll("#accounts li").length === 2
      );
    });
    const popupFrame = popupPage.frames().find((f) => f.url().endsWith("/popup.html"));
    await injectFontOverride(popupFrame);
    await popupPage.evaluate(async () => {
      await document.fonts.ready;
      const iframe = document.getElementById("popup");
      const doc = iframe.contentDocument;
      const rect = doc.body.getBoundingClientRect();
      const cs = doc.defaultView.getComputedStyle(doc.body);
      const width = Math.ceil(rect.width + parseFloat(cs.marginLeft) + parseFloat(cs.marginRight));
      const height = Math.ceil(rect.height + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom));
      iframe.style.width = `${width}px`;
      iframe.style.height = `${height}px`;
    });
    const popupPath = path.join(outDir, "popup-1280x800.png");
    await popupPage.screenshot({ path: popupPath, type: "png" });
    await popupCtx.close();

    // 2 & 3. Framed options page at native 100% scale (1024x640 @ 1.25x = 1280x800 px):
    // top (default account + service rules) and bottom (overrides + signed-in accounts).
    const optionsCtx = await createContext(browser, origin, { width: 1024, height: 640 }, 1.25, errors);
    const optionsPage = await optionsCtx.newPage();
    await optionsPage.goto(`${origin}/__options_frame.html`, { waitUntil: "networkidle" });
    await optionsPage.waitForFunction(() => {
      const doc = document.getElementById("options")?.contentDocument;
      return (
        (doc?.querySelectorAll("#services tr").length ?? 0) > 0 &&
        doc?.querySelectorAll("#accounts li").length === 2
      );
    });
    const optionsFrame = optionsPage.frames().find((f) => f.url().endsWith("/options.html"));
    await injectFontOverride(
      optionsFrame,
      `
        body { margin: 18px 28px; }
        body::-webkit-scrollbar { width: 8px; }
        body::-webkit-scrollbar-thumb { background: #d5d9ea; border-radius: 4px; }
      `,
    );
    await optionsPage.evaluate(() => document.fonts.ready);

    const optionsTopPath = path.join(outDir, "options-1280x800.png");
    await optionsPage.screenshot({ path: optionsTopPath, type: "png" });

    await optionsFrame.evaluate(() => {
      window.scrollTo(0, document.documentElement.scrollHeight);
    });
    const optionsBottomPath = path.join(outDir, "options-accounts-1280x800.png");
    await optionsPage.screenshot({ path: optionsBottomPath, type: "png" });
    await optionsCtx.close();

    if (errors.length) {
      throw new Error(`Errors while rendering screenshots:\n${errors.join("\n")}`);
    }

    for (const file of [popupPath, optionsTopPath, optionsBottomPath]) {
      const info = await stat(file);
      if (info.size === 0) throw new Error(`Empty screenshot: ${file}`);
      console.log(`Wrote ${file} (${info.size} bytes)`);
    }
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

await main();
