import type { ExtensionAPI, ThemeColor } from "@earendil-works/pi-coding-agent";

/**
 * Footer status: compacted-context indicator (pi-vcc-mini addition).
 *
 * Shown only once the session has been compacted at least once:
 *
 *   🔄 2
 *
 * in the theme's attention color. The number is the session-wide
 * compaction count, so it grows as the session compacts again.
 *
 * The count is read from the session branch, not kept in memory: the
 * branch carries one `compaction` entry per completed compaction of this
 * session, so the number is correct for resumed sessions (`pi -c`) even
 * though the host process restarted, and it covers compactions done by
 * pi-vcc and by pi core alike.
 *
 * Footer placement: pi sorts extension statuses by key (localeCompare),
 * so the key "y-vcc" sits just before pi-proxy-mini's "z-proxy" block
 * (and after "a-pwsh" / "pps-tps").
 */

export const STATUS_KEY = "y-vcc";

/**
 * U+1F504, RGI_Emoji, East-Asian-wide: pi's own width test measures it as
 * 2 cells, matching the terminal — no FE0F presentation selector needed.
 */
export const STATUS_ICON = "\u{1F504}";

/** Number of compaction entries in a session branch. */
export const countCompactions = (branchEntries: readonly unknown[]): number =>
  branchEntries.filter((e) => (e as { type?: unknown })?.type === "compaction").length;

/** Minimal structural ctx type (keeps the renderer decoupled and testable). */
interface StatusCtx {
  /** Absent on older hosts; only an explicit false means "no UI". */
  hasUI?: boolean;
  ui?: {
    setStatus: (key: string, text: string | undefined) => void;
    theme?: {
      fg: (color: ThemeColor, text: string) => string;
    };
  };
}

/** Plain status text; the attention color is applied by the renderer. */
export const compactionStatusText = (count: number): string => `${STATUS_ICON} ${count}`;

/**
 * Set (or clear, when count is 0) the compaction status. All failures are
 * swallowed: a UI write must never break a compaction.
 */
export const renderCompactionStatus = (ctx: StatusCtx | undefined, count: number): void => {
  if (!ctx?.ui || ctx.hasUI === false) return;
  try {
    if (count <= 0) {
      ctx.ui.setStatus(STATUS_KEY, undefined);
      return;
    }
    const text = compactionStatusText(count);
    ctx.ui.setStatus(STATUS_KEY, ctx.ui.theme?.fg ? ctx.ui.theme.fg("warning", text) : text);
  } catch {}
};

/**
 * The current branch, defensively: a missing sessionManager (older host)
 * or a throwing getBranch degrades to "no compactions seen", not a crash.
 */
const branchOf = (ctx: unknown): readonly unknown[] => {
  const getBranch = (
    ctx as { sessionManager?: { getBranch?: (this: unknown) => unknown[] } } | undefined
  )?.sessionManager?.getBranch;
  if (typeof getBranch !== "function") return [];
  try {
    return getBranch.call((ctx as { sessionManager: object }).sessionManager) ?? [];
  } catch {
    return [];
  }
};

/**
 * Register the status bar. Two refresh points are sufficient because the
 * value is derived from the branch, not accumulated:
 *  - session_start: a resumed session may already carry compactions;
 *  - session_compact: every successful compaction (success is the only
 *    event that appends a compaction entry, failures need no refresh).
 */
export const registerStatusBar = (pi: ExtensionAPI): void => {
  const update = (ctx: unknown): void => renderCompactionStatus(ctx as StatusCtx, countCompactions(branchOf(ctx)));
  pi.on("session_start", (_event, ctx) => update(ctx));
  pi.on("session_compact", (_event, ctx) => update(ctx));
};
