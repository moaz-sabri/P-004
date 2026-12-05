// Foundation services for the classic modules: dark mode, toasts and the service worker (offline + install).
import { createTheme } from "../foundation/theme.js";
import { registerPwa } from "../foundation/pwa.js";
import { toast } from "../foundation/ui/components.js";

// The theme choice is part of the synced settings (StudioStore), so it is not stored here.
const theme = createTheme();
theme.apply();

globalThis.StudioPlatform = {
    theme,
    toast,
    pwa: registerPwa({ url: "/sw.js", onUpdate: apply => apply() })
};
