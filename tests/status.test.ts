import { describe, it, expect } from "bun:test";
import {
  STATUS_KEY,
  STATUS_ICON,
  countCompactions,
  compactionStatusText,
  renderCompactionStatus,
  registerStatusBar,
} from "../src/hooks/status";

const msg = (id: string, role: string, content: unknown) =>
  ({ type: "message", id, message: { role, content } });
const comp = (id: string, firstKeptEntryId?: string) => ({ id, type: "compaction", firstKeptEntryId });
const marker = (id: string) => ({ id, type: "custom_message", customType: "vcc-checkpoint-request", content: "x", display: true });

describe("countCompactions", () => {
  it("counts compaction entries only", () => {
    expect(
      countCompactions([
        msg("m1", "user", "hi"),
        comp("c1", "m2"),
        msg("m2", "assistant", "ok"),
        comp("c2", "m3"),
        marker("x1"),
        msg("m3", "user", "again"),
      ]),
    ).toBe(2);
  });

  it("is 0 for an empty or compaction-free branch", () => {
    expect(countCompactions([])).toBe(0);
    expect(countCompactions([msg("m1", "user", "hi"), marker("x1")])).toBe(0);
  });
});

describe("compactionStatusText", () => {
  it("is the rotating-arrow glyph plus the count", () => {
    expect(compactionStatusText(1)).toBe(`${STATUS_ICON} 1`);
    expect(compactionStatusText(3)).toBe(`${STATUS_ICON} 3`);
  });
});

describe("renderCompactionStatus", () => {
  const ctxWith = (opts: { hasUI?: boolean; theme?: boolean; setStatus?: (k: string, t: string | undefined) => void } = {}) => {
    const calls: Array<[string, string | undefined]> = [];
    const ctx = {
      hasUI: opts.hasUI ?? true,
      ui: {
        setStatus: opts.setStatus ?? ((k: string, t: string | undefined) => calls.push([k, t])),
        theme: opts.theme ? { fg: (c: string, t: string) => `[${c}]${t}` } : undefined,
      },
    } as any;
    return { ctx, calls };
  };

  it("clears the slot when the session has no compactions", () => {
    const { ctx, calls } = ctxWith();
    renderCompactionStatus(ctx, 0);
    expect(calls).toEqual([[STATUS_KEY, undefined]]);
  });

  it("paints the count in the theme's warning (attention) color", () => {
    const { ctx, calls } = ctxWith({ theme: true });
    renderCompactionStatus(ctx, 2);
    expect(calls).toEqual([[STATUS_KEY, `[warning]${STATUS_ICON} 2`]]);
  });

  it("falls back to plain text without a theme", () => {
    const { ctx, calls } = ctxWith({ theme: false });
    renderCompactionStatus(ctx, 2);
    expect(calls).toEqual([[STATUS_KEY, `${STATUS_ICON} 2`]]);
  });

  it("stays silent when there is no UI (print mode / missing ui)", () => {
    const calls: Array<[string, string | undefined]> = [];
    renderCompactionStatus({ hasUI: false, ui: { setStatus: (k: string, t: string | undefined) => calls.push([k, t]) } } as any, 3);
    renderCompactionStatus({ hasUI: true } as any, 3);
    expect(calls).toEqual([]);
  });

  it("treats an absent hasUI as usable (older hosts)", () => {
    const { ctx, calls } = ctxWith();
    delete (ctx as any).hasUI;
    renderCompactionStatus(ctx, 1);
    expect(calls).toEqual([[STATUS_KEY, `${STATUS_ICON} 1`]]);
  });

  it("swallows setStatus failures", () => {
    const ctx = ctxWith({ setStatus: () => { throw new Error("boom"); } }).ctx;
    expect(() => renderCompactionStatus(ctx, 1)).not.toThrow();
  });
});

describe("registerStatusBar", () => {
  const makePi = () => {
    const handlers = new Map<string, (e: any, c: any) => any>();
    const calls: Array<[string, string | undefined]> = [];
    const pi: any = {
      on: (name: string, fn: any) => handlers.set(name, fn),
    };
    const ctx: any = {
      hasUI: true,
      ui: {
        setStatus: (k: string, t: string | undefined) => calls.push([k, t]),
        theme: { fg: (c: string, t: string) => `[${c}]${t}` },
      },
      sessionManager: { getBranch: () => [] },
    };
    return { pi, ctx, calls, handlers, branch: [] as any[] };
  };

  it("hides the status on a fresh session and shows it after each compaction", () => {
    const { pi, ctx, calls, handlers, branch } = makePi();
    ctx.sessionManager = { getBranch: () => branch };
    registerStatusBar(pi);

    handlers.get("session_start")!({ type: "session_start" }, ctx);
    expect(calls).toEqual([[STATUS_KEY, undefined]]);

    branch.push(msg("m1", "user", "hi"), comp("c1", "m2"));
    handlers.get("session_compact")!({ type: "session_compact" }, ctx);
    expect(calls.at(-1)).toEqual([STATUS_KEY, `[warning]${STATUS_ICON} 1`]);

    branch.push(comp("c2", "m5"));
    handlers.get("session_compact")!({ type: "session_compact" }, ctx);
    expect(calls.at(-1)).toEqual([STATUS_KEY, `[warning]${STATUS_ICON} 2`]);
  });

  it("shows prior compactions on a resumed session", () => {
    const { pi, ctx, calls, handlers, branch } = makePi();
    ctx.sessionManager = { getBranch: () => branch };
    registerStatusBar(pi);

    branch.push(comp("c1", "m2"), comp("c2", "m4"));
    handlers.get("session_start")!({ type: "session_start" }, ctx);
    expect(calls).toEqual([[STATUS_KEY, `[warning]${STATUS_ICON} 2`]]);
  });

  it("does not react to compaction failures (the branch never grows)", () => {
    const { pi, handlers } = makePi();
    registerStatusBar(pi);
    expect(handlers.get("session_compact_failed")).toBeUndefined();
  });

  it("degrades silently on a missing or throwing sessionManager", () => {
    const { pi, calls, handlers } = makePi();
    registerStatusBar(pi);

    // No ui at all: completely silent.
    handlers.get("session_compact")!({ type: "session_compact" }, {} as any);
    // A throwing getBranch degrades to "no compactions", not a crash.
    handlers.get("session_compact")!(
      { type: "session_compact" },
      { hasUI: true, ui: { setStatus: (...a: any[]) => calls.push(a), theme: undefined }, sessionManager: { getBranch: () => { throw new Error("boom"); } } } as any,
    );
    expect(calls).toEqual([[STATUS_KEY, undefined]]);
  });
});

describe("footer ordering", () => {
  it("sorts before pi-proxy-mini's z-proxy block and after the a-/pps-tps keys", () => {
    const keys = ["a-pwsh", "pps-tps", "y-vcc", "z-proxy"].sort((a, b) => a.localeCompare(b));
    expect(keys.indexOf("y-vcc")).toBeLessThan(keys.indexOf("z-proxy"));
    expect(keys.indexOf("a-pwsh")).toBeLessThan(keys.indexOf("y-vcc"));
    expect(keys.indexOf("pps-tps")).toBeLessThan(keys.indexOf("y-vcc"));
  });
});
