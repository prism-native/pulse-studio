import { createNotesScreen } from "./screens/notes";
import { createTelemetryScreen } from "./screens/telemetry";
import { createToolboxScreen } from "./screens/toolbox";
import { palette } from "./theme";

const { box, text, tabs, badge, mount } = prism.ui;

const statusText = prism.signal("Ready — Prism Pulse Studio running on direct wgpu GPU pipeline");
const osTheme = prism.signal(prism.theme.current());
const appVersion = prism.app.version();
let pinnedOnTop = false;
let checkingForUpdates = false;

function notify(message: string): void {
  statusText.set(message);
  console.info(`[Pulse Studio] ${message}`);
}

prism.theme.onChange((next) => {
  osTheme.set(next);
  notify(`OS theme switched to ${next}`);
});

const telemetryView = createTelemetryScreen(notify);
const notesScreen = createNotesScreen(notify);
const toolboxView = createToolboxScreen(notify);

const views: Record<string, PrismElement> = {
  telemetry: telemetryView,
  notes: notesScreen.view,
  toolbox: toolboxView,
};

function switchTab(tabId: string): void {
  for (const [key, view] of Object.entries(views)) {
    view.setVisible(key === tabId);
  }
  navTabs.setActive(tabId);
}

async function checkForUpdates(): Promise<void> {
  if (checkingForUpdates) return;
  checkingForUpdates = true;
  try {
    const update = await prism.updater.check(
      "https://github.com/prism-native/pulse-studio/releases/latest/download/manifest.json"
    );
    if (!update.available) {
      prism.dialog.alert(
        "You're up to date",
        `Pulse Studio ${update.currentVersion} is the latest version.`
      );
      return;
    }

    const installNow = prism.dialog.confirm(
      "Update available",
      `Pulse Studio ${update.latestVersion} is available. Download and install it now?`
    );
    if (!installNow) return;
    if (!update.url || !update.sha256) {
      throw new Error("The update manifest is missing the download URL or checksum.");
    }

    const stagedPath = prism.updater.stage(update.url, update.sha256);
    if (!prism.updater.relaunch(stagedPath)) {
      throw new Error("Prism could not start the update installer.");
    }
  } catch (error) {
    prism.dialog.alert(
      "Update check failed",
      error instanceof Error ? error.message : String(error)
    );
  } finally {
    checkingForUpdates = false;
  }
}

const navTabs = tabs({
  items: [
    { id: "telemetry", label: "Live GPU Telemetry" },
    { id: "notes", label: "SQLite Markdown Vault" },
    { id: "toolbox", label: "Crypto & Network Toolbox" },
  ],
  activeId: "telemetry",
  onChange: (id) => switchTab(id),
});

// Keyboard shortcuts
prism.app.onShortcut("Ctrl+1", () => switchTab("telemetry"));
prism.app.onShortcut("Ctrl+2", () => switchTab("notes"));
prism.app.onShortcut("Ctrl+3", () => switchTab("toolbox"));
prism.app.onShortcut("Ctrl+N", () => {
  switchTab("notes");
  notesScreen.createNewNote();
});

// Native OS Menu & System Tray handlers
prism.app.onMenu((id) => {
  switch (id) {
    case "tab.telemetry":
      switchTab("telemetry");
      break;
    case "tab.notes":
      switchTab("notes");
      break;
    case "tab.toolbox":
      switchTab("toolbox");
      break;
    case "notes.new":
      switchTab("notes");
      notesScreen.createNewNote();
      break;
    case "notes.export":
      notesScreen.exportVaultSnapshot();
      break;
    case "audio.ping":
      prism.audio.beep();
      notify("Triggered native OS audio alert");
      break;
    case "win.center":
      prism.window.center();
      notify("Centered window on active monitor");
      break;
    case "win.pin":
      pinnedOnTop = !pinnedOnTop;
      prism.window.setAlwaysOnTop(pinnedOnTop);
      notify(pinnedOnTop ? "Pinned window Always on Top" : "Unpinned Always on Top");
      break;
    case "win.tray":
      prism.tray.create({
        tooltip: "Prism Pulse Studio",
        items: [
          { id: "tray.show", label: "Focus Pulse Studio" },
          { id: "sep", label: "---" },
          { id: "app.quit", label: "Quit" },
        ],
      });
      notify("Enabled native OS system tray icon");
      break;
    case "app.check-updates":
      void checkForUpdates();
      break;
    case "app.about":
      prism.dialog.alert("About Pulse Studio", `Prism Pulse Studio\nVersion ${appVersion}`);
      break;
    case "tray.show":
      prism.window.show();
      prism.window.focus();
      break;
    case "app.quit":
      prism.app.quit();
      break;
  }
});

mount(
  box(
    {
      width: "100%",
      height: "100%",
      padding: 20,
      gap: 14,
      backgroundColor: palette.bg,
      flexDirection: "column",
      justifyContent: "space-between",
    },
    [
      // Top App Bar
      box({ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, [
        box({ flexDirection: "row", alignItems: "center", gap: 12 }, [
          text("Prism Pulse Studio", { fontSize: 22, height: 30, color: palette.ink }),
          badge(`v${appVersion}`, {
            backgroundColor: palette.surfaceAlt,
            color: palette.cyan,
            height: 24,
            paddingX: 9,
            fontSize: 11,
          }),
          badge("ZERO WEBVIEW • WGPU", {
            backgroundColor: "#1e3a8a",
            color: "#93c5fd",
            height: 24,
            paddingX: 10,
            fontSize: 11,
          }),
        ]),
        box({ flexDirection: "row", alignItems: "center", gap: 12 }, [
          badge(() => `Theme: ${osTheme()}`, {
            backgroundColor: palette.surfaceAlt,
            color: palette.muted,
            height: 26,
            paddingX: 10,
          }),
          navTabs,
        ]),
      ]),

      // Active Screen Body
      box({ flexGrow: 1, flexDirection: "column" }, [
        telemetryView,
        notesScreen.view,
        toolboxView,
      ]),

      // Footer Status Bar
      box(
        {
          height: 32,
          paddingX: 14,
          backgroundColor: palette.surface,
          borderColor: palette.border,
          borderWidth: 1,
          borderRadius: 8,
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        },
        [
          text(statusText, { fontSize: 12, height: 18, color: palette.cyan }),
          text("Ctrl+1/2/3 Switch Tabs   •   Ctrl+N New SQLite Note", {
            fontSize: 11,
            height: 16,
            color: palette.faint,
          }),
        ]
      ),
    ]
  )
);
