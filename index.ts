import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { registerBeforeCompactHook } from "./src/hooks/before-compact";
import { registerCheckpointSystem } from "./src/hooks/checkpoint";
import { registerBeforeTreeHook } from "./src/hooks/before-tree";
import { registerPiVccCommand } from "./src/commands/pi-vcc";
import { registerVccRecallCommand } from "./src/commands/vcc-recall";
import { registerRecallTool } from "./src/tools/recall";
import { registerStatusBar } from "./src/hooks/status";

export default (pi: ExtensionAPI) => {
  registerStatusBar(pi);
  registerCheckpointSystem(pi);
  registerBeforeCompactHook(pi);
  registerBeforeTreeHook(pi);
  registerPiVccCommand(pi);
  registerVccRecallCommand(pi);
  registerRecallTool(pi);
};
