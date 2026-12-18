import pg from "pg";
import { type Browser, chromium } from "playwright";
import type { Flow } from "./config.js";
import { redact } from "./redact.js";

export type Sample = {
  status: "ok" | "empty" | "timeout" | "http-error" | "error";
  detail?: string;
  readyMs: number | null;
  /** When React committed the hydrated ready element: clicks work from here. Null when the page has no React. */
  interactiveMs: number | null;
  ttfbMs: number | null;
  sqlQueries: number | null;
  sqlTop: Array<{ calls: number; query: string }>;
  requests: string[];
  errors: string[];
};

export type Target = { port: number; dbName?: string };

/**
 * "Ready" is when the selector appears. "Interactive" is the first React commit after which the ready element
 * belongs to a hydrated tree. React reports commits to a DevTools hook, also in production builds, so we install
 * a minimal one. It must exist before React loads, hence the init script.
 */
const READY_SCRIPT = (selector: string, empty: string) => `
  window.__prwitnessReady = null;
  window.__prwitnessEmpty = false;
  window.__prwitnessInteractive = null;
  window.__prwitnessReact = false;
  // A match inside a loading region (aria-busy="true", the usual skeleton marker) is not real content yet.
  const visible = (sel) => [...document.querySelectorAll(sel)].find((el) => !el.closest('[aria-busy="true"]')) ?? null;
  const check = () => visible(${JSON.stringify(selector)});
  const emptyState = () => visible(${JSON.stringify(empty)});
  const hydrated = (el) => !!el && Object.keys(el).some((k) => k.startsWith("__reactFiber$"));
  new MutationObserver((_, obs) => {
    if (window.__prwitnessReady === null && check()) { window.__prwitnessReady = performance.now(); obs.disconnect(); }
    else if (window.__prwitnessReady === null && emptyState()) { window.__prwitnessEmpty = true; obs.disconnect(); }
  }).observe(document, { childList: true, subtree: true, attributes: true });
  if (!window.__REACT_DEVTOOLS_GLOBAL_HOOK__) {
    window.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
      renderers: new Map(), supportsFiber: true, isDisabled: false,
      inject(renderer) { window.__prwitnessReact = true; const id = this.renderers.size + 1; this.renderers.set(id, renderer); return id; },
      onCommitFiberRoot() {
        if (window.__prwitnessInteractive !== null) return;
        const el = check();
        if (!hydrated(el)) return;
        const now = performance.now();
        // A client-rendered ready element is committed before the MutationObserver callback runs.
        if (window.__prwitnessReady === null) window.__prwitnessReady = now;
        window.__prwitnessInteractive = now;
      },
      onCommitFiberUnmount() {}, onPostCommitFiberRoot() {}, onScheduleFiberRoot() {}, checkDCE() {},
    };
  }
`;

type PageState = {
  __prwitnessReady: number | null;
  __prwitnessEmpty: boolean;
  __prwitnessInteractive: number | null;
  __prwitnessReact: boolean;
};

/** Replace build hashes, ids and query strings so the same request matches across builds. */
export function normalizeRequest(method: string, url: string): string {
  const u = new URL(url);
  let path = u.pathname
    .replace(/^\/_next\/static\/.+/, "/_next/static/*")
    .replace(/\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?=\/|$)/gi, "/:uuid")
    .replace(/\/[0-9a-f]{24,}(?=\/|$)/gi, "/:hash");
  if (u.search) path += "?…";
  return `${method} ${path}`;
}

export class Measurer {
  private browser!: Browser;
  private admin: pg.Client | null = null;
  sqlUnavailable: string | null = null;
  browserVersion = "not started";
  postgresVersion: string | null = null;

  constructor(private adminUrl?: string) {}

  async open(): Promise<void> {
    try {
      this.browser = await chromium.launch();
      this.browserVersion = `chromium ${this.browser.version()}`;
    } catch (e) {
      throw new Error(`could not start Chromium. Run: npx playwright install chromium\n${(e as Error).message.split("\n")[0]}`);
    }
    if (!this.adminUrl) {
      this.sqlUnavailable = "no database configured";
      return;
    }
    this.admin = new pg.Client({ connectionString: this.adminUrl });
    await this.admin.connect();
    const { rows } = await this.admin.query<{ server_version: string }>("show server_version");
    this.postgresVersion = rows[0]?.server_version ?? null;
    try {
      await this.admin.query("create extension if not exists pg_stat_statements");
      await this.admin.query("select 1 from pg_stat_statements limit 1");
    } catch {
      this.sqlUnavailable = "pg_stat_statements is not loaded (add shared_preload_libraries = 'pg_stat_statements')";
    }
  }

  async close(): Promise<void> {
    await this.browser?.close();
    await this.admin?.end();
  }

  async visit(flow: Flow, target: Target): Promise<Sample> {
    const dbOid = await this.dbOid(target.dbName);
    if (dbOid !== null) await this.admin!.query("select pg_stat_statements_reset(0, $1, 0)", [dbOid]);

    const context = await this.browser.newContext(); // fresh state = first direct visit
    await context.addInitScript(READY_SCRIPT(flow.ready, flow.empty));
    const page = await context.newPage();
    const requests: string[] = [];
    const errors: string[] = [];
    page.on("request", (r) => requests.push(normalizeRequest(r.method(), r.url())));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(redact(m.text()).slice(0, 300));
    });
    page.on("pageerror", (e) => errors.push(redact(String(e)).slice(0, 300)));

    const sample: Sample = {
      status: "ok",
      readyMs: null,
      interactiveMs: null,
      ttfbMs: null,
      sqlQueries: null,
      sqlTop: [],
      requests,
      errors,
    };
    try {
      const res = await page.goto(`http://127.0.0.1:${target.port}${flow.path}`, { waitUntil: "commit", timeout: 20_000 });
      if (res && res.status() >= 400) {
        sample.status = "http-error";
        sample.detail = `HTTP ${res.status()}`;
      }
      await page.waitForFunction(
        () => {
          const w = window as unknown as PageState;
          return w.__prwitnessReady !== null || w.__prwitnessEmpty;
        },
        null,
        { timeout: 20_000 },
      );
      if (await page.evaluate(() => (window as unknown as PageState).__prwitnessEmpty)) {
        if (sample.status === "ok") {
          sample.status = "empty";
          sample.detail = `empty state ${flow.empty} shown instead of content`;
        }
      } else {
        await page.waitForLoadState("load");
        // After load, React (if any) has registered with the hook. Hydration that never finishes is not a failed
        // visit, just an unknown interactive time.
        await page
          .waitForFunction(
            () => {
              const w = window as unknown as PageState;
              return !w.__prwitnessReact || w.__prwitnessInteractive !== null;
            },
            null,
            { timeout: 10_000 },
          )
          .catch(() => {});
        const timing = await page.evaluate(() => ({
          ready: (window as unknown as PageState).__prwitnessReady,
          interactive: (window as unknown as PageState).__prwitnessInteractive,
          ttfb: (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.responseStart ?? null,
        }));
        sample.readyMs = timing.ready;
        sample.interactiveMs = timing.interactive;
        sample.ttfbMs = timing.ttfb;
      }
    } catch (e) {
      const err = e as Error;
      if (sample.status === "ok") {
        sample.status = err.name === "TimeoutError" ? "timeout" : "error";
        sample.detail =
          err.name === "TimeoutError" ? `ready selector ${flow.ready} not found within 20s` : redact(err.message.split("\n")[0] ?? "");
      }
    } finally {
      await context.close();
    }

    if (dbOid !== null) {
      const { rows } = await this.admin!.query<{ query: string; calls: string }>(
        `select query, calls from pg_stat_statements
          where dbid = $1 and query not ilike '%pg_stat_statements%'
          order by calls desc`,
        [dbOid],
      );
      sample.sqlQueries = rows.reduce((sum, r) => sum + Number(r.calls), 0);
      sample.sqlTop = rows.slice(0, 25).map((r) => ({ calls: Number(r.calls), query: r.query.replace(/\s+/g, " ").trim().slice(0, 160) }));
    }
    return sample;
  }

  private oidCache = new Map<string, number>();
  private async dbOid(name?: string): Promise<number | null> {
    if (!name || !this.admin || this.sqlUnavailable) return null;
    const cached = this.oidCache.get(name);
    if (cached !== undefined) return cached;
    const { rows } = await this.admin.query<{ oid: number }>("select oid from pg_database where datname = $1", [name]);
    if (!rows[0]) return null;
    this.oidCache.set(name, rows[0].oid);
    return rows[0].oid;
  }
}
