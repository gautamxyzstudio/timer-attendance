const {
  app,
  BrowserWindow,
  ipcMain,
  powerMonitor,
  screen,
  desktopCapturer,
  systemPreferences,
  shell,
} = require("electron");

const path = require("path");
const { autoUpdater } = require("electron-updater");
const log = require("electron-log");

/* ================= LOGGER ================= */

autoUpdater.logger = log;
autoUpdater.logger.transports.file.level = "info";

// VERY IMPORTANT (tells updater where latest.yml exists)
autoUpdater.setFeedURL({
  provider: "github",
  owner: "gautamxyzstudio",
  repo: "timer-attendance",
});

autoUpdater.allowPrerelease = false;
autoUpdater.allowDowngrade = false;

// macOS only installs updates for apps signed with an Apple Developer ID.
// Ours is not signed, so Mac users get a notice with a download link instead.
const CAN_AUTO_INSTALL = process.platform !== "darwin";
autoUpdater.autoDownload = CAN_AUTO_INSTALL;
autoUpdater.autoInstallOnAppQuit = CAN_AUTO_INSTALL;

const RELEASES_URL =
  "https://github.com/gautamxyzstudio/timer-attendance/releases/latest";
const UPDATE_FIRST_CHECK = 5_000; // after the app opens
const UPDATE_CHECK_EVERY = 30 * 60_000; // 30 min

let UPDATE_READY = null; // { status, data } once an update can be installed
let UPDATE_INSTALLING = false;

function sendToRenderer(channel, data) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, data);
  }
}

function sendUpdaterStatus(status, data = null) {
  sendToRenderer("updater-status", { status, data });
}

/* ================= APP NAME ================= */

app.setName("Time Tracker");
if (process.platform === "win32") {
  app.setAppUserModelId("com.xyz.timetracker");
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

app.disableHardwareAcceleration();
const isDev = !app.isPackaged;

/* ================= STATE ================= */
let mainWindow = null;
let popupWindow = null;
let idleCounterWindow = null;

let TASK_RUNNING = false;
let POPUP_OPEN = false;

/* ================= IDLE CONFIG ================= */

const RANDOM_IDLE_MIN = 120;
const RANDOM_IDLE_MAX = 300;

const POPUP1_TIMEOUT = 60_000;
const POPUP_COOLDOWN = 15_000;

let LAST_POPUP_AT = 0;
let POPUP1_TIMER = null;
let RANDOM_IDLE_TRIGGER = null;
let LAST_IDLE = 0;

let BREAK_SINCE = 0; // when the tracker last put the person on a break
let LOCKED_ON_BREAK = false; // break started by a locked screen: show Join on unlock

/* ================= ACTIVITY SNAPSHOTS ================= */
// Every 2.5 min slot → one screenshot + webcam photo at a random moment
// inside that slot. Only while a task timer is running.

const SNAPSHOT_SLOT_MS = 150_000; // 2.5 min
const SNAPSHOT_MIN_OFFSET = 10_000; // not in the first 10s of a slot
const SNAPSHOT_MAX_OFFSET = 140_000; // not in the last 10s of a slot
const SNAPSHOT_MAX_WIDTH = 1920; // per screen

let captureWindow = null;
let captureReady = null;
let SNAPSHOT_BUSY = false;
let SNAPSHOT_TIMER = null;
let SNAPSHOT_SLOT_TIMER = null;
const pendingCaptures = new Map();

function ensureCaptureWindow() {
  if (captureWindow && !captureWindow.isDestroyed()) return captureReady;

  captureWindow = new BrowserWindow({
    show: false,
    width: 200,
    height: 200,
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, "capture-preload.cjs"),
      contextIsolation: true,
      backgroundThrottling: false,
    },
  });

  captureReady = new Promise((resolve) => {
    captureWindow.webContents.once("did-finish-load", resolve);
  });
  captureWindow.loadFile(path.join(__dirname, "capture.html"));

  captureWindow.on("closed", () => {
    captureWindow = null;
    captureReady = null;
  });

  return captureReady;
}

ipcMain.on("capture-result", (_e, payload) => {
  const done = pendingCaptures.get(payload?.id);
  if (done) {
    pendingCaptures.delete(payload.id);
    done(payload);
  }
});

async function grabScreens() {
  const displays = screen.getAllDisplays();
  let maxW = 0;
  let maxH = 0;
  for (const d of displays) {
    maxW = Math.max(maxW, Math.round(d.size.width * (d.scaleFactor || 1)));
    maxH = Math.max(maxH, Math.round(d.size.height * (d.scaleFactor || 1)));
  }
  const ratio = Math.min(1, SNAPSHOT_MAX_WIDTH / (maxW || SNAPSHOT_MAX_WIDTH));
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: {
      width: Math.round((maxW || 1920) * ratio),
      height: Math.round((maxH || 1080) * ratio),
    },
  });

  return sources
    .filter((s) => s.thumbnail && !s.thumbnail.isEmpty())
    .map(
      (s) =>
        "data:image/jpeg;base64," + s.thumbnail.toJPEG(70).toString("base64"),
    );
}

async function takeSnapshot() {
  if (!TASK_RUNNING || POPUP_OPEN || idleCounterWindow || SNAPSHOT_BUSY) return;
  if (!mainWindow || mainWindow.isDestroyed()) return;

  SNAPSHOT_BUSY = true;
  const capturedAt = new Date().toISOString();

  try {
    let screens = [];
    try {
      screens = await grabScreens();
    } catch (err) {
      log.warn("[snapshot] screen capture failed:", err?.message);
    }

    await ensureCaptureWindow();

    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const result = await new Promise((resolve) => {
      const timeout = setTimeout(() => {
        pendingCaptures.delete(id);
        resolve({ screenshot: screens[0] || null, webcam: null, webcamError: "timeout" });
      }, 20_000);
      pendingCaptures.set(id, (payload) => {
        clearTimeout(timeout);
        resolve(payload);
      });
      captureWindow.webContents.send("capture-request", { id, screens });
    });

    // task may have stopped while we were capturing
    if (!TASK_RUNNING) return;
    if (!result.screenshot && !result.webcam) return;

    sendToRenderer("snapshot-ready", {
      capturedAt,
      screenshot: result.screenshot,
      webcam: result.webcam,
      webcamError: result.webcamError || null,
    });
  } catch (err) {
    log.warn("[snapshot] failed:", err?.message);
  } finally {
    SNAPSHOT_BUSY = false;
  }
}

function startSnapshotSlot() {
  const offset =
    SNAPSHOT_MIN_OFFSET +
    Math.floor(Math.random() * (SNAPSHOT_MAX_OFFSET - SNAPSHOT_MIN_OFFSET));

  clearTimeout(SNAPSHOT_TIMER);
  SNAPSHOT_TIMER = setTimeout(takeSnapshot, offset);

  clearTimeout(SNAPSHOT_SLOT_TIMER);
  SNAPSHOT_SLOT_TIMER = setTimeout(startSnapshotSlot, SNAPSHOT_SLOT_MS);
}

function stopSnapshots() {
  clearTimeout(SNAPSHOT_TIMER);
  clearTimeout(SNAPSHOT_SLOT_TIMER);
  if (captureWindow && !captureWindow.isDestroyed()) captureWindow.destroy();
}

// 🔴 used only for restart / shutdown (non-breaking)
function stopTasksOnExit(reason) {
  if (!TASK_RUNNING) return;

  console.log("🛑 Stopping tasks due to:", reason);
  TASK_RUNNING = false;

  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send("force-stop-tasks");
    } catch {}
  }
}

/* ================= MAIN WINDOW ================= */

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 790,
    height: 530,
    resizable: false,
    maximizable: false,
    fullscreenable: false,
    autoHideMenuBar: true,
    title: "Time Tracker",
    icon: path.join(__dirname, "../assets/icons/icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
    },  
  });

  mainWindow.setMinimumSize(790, 530);
  mainWindow.setMaximumSize(790, 530);

  if (isDev) {
    mainWindow.loadURL("http://localhost:5178");
    mainWindow.webContents.openDevTools({ mode: "detach" });
  } else {
    mainWindow.loadFile(path.join(__dirname, "../dist/index.html"));
  }

  mainWindow.on("close", (e) => {
    if (!TASK_RUNNING) return;

    e.preventDefault();

    console.log("🛑 App closing → asking renderer to stop tasks");
    mainWindow.webContents.send("force-stop-tasks");

    setTimeout(() => {
      TASK_RUNNING = false;
      mainWindow.destroy();
      app.quit();
    }, 1200);
  });

  // hidden capture window must not keep the app alive
  mainWindow.on("closed", () => {
    stopSnapshots();
  });
}

/* ================= HELPERS ================= */

function centerWindow(win) {
  const cursor = screen.getCursorScreenPoint();
  const display = screen.getDisplayNearestPoint(cursor);
  const { x, y, width, height } = display.workArea;
  const bounds = win.getBounds();

  win.setPosition(
    Math.round(x + (width - bounds.width) / 2),
    Math.round(y + (height - bounds.height) / 2),
  );
}

function getRandomIdleTime() {
  return (
    Math.floor(Math.random() * (RANDOM_IDLE_MAX - RANDOM_IDLE_MIN + 1)) +
    RANDOM_IDLE_MIN
  );
}

/* ================= BREAK ================= */

// Not working → stop the timer and put the person on a break in the portal.
// Nothing is tracked again until they press Join.
function goOnBreak(reason) {
  if (!TASK_RUNNING) return false;
  console.log("☕ Break:", reason);
  TASK_RUNNING = false;
  BREAK_SINCE = Date.now();
  mainWindow?.webContents?.send("go-on-break", reason);
  return true;
}

// nobody answered popup 1
function onIdleTimeout() {
  const started = goOnBreak("idle");
  closePopup1(false);
  if (started) openIdleCounterPopup();
}

/* ================= POPUP 1 ================= */

function openIdleCheckPopup() {
  if (POPUP_OPEN) return;

  POPUP_OPEN = true;

  popupWindow = new BrowserWindow({
    width: 340,
    height: 280,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    icon: path.join(__dirname, "../assets/icons/icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
    },
  });

  popupWindow.loadFile(path.join(__dirname, "popup.html"));

  popupWindow.once("ready-to-show", () => {
    centerWindow(popupWindow);
    popupWindow.show();
  });

  POPUP1_TIMER = setTimeout(onIdleTimeout, POPUP1_TIMEOUT);

  popupWindow.on("closed", () => {
    clearTimeout(POPUP1_TIMER);
    POPUP1_TIMER = null;
    popupWindow = null;
    POPUP_OPEN = false;
    LAST_POPUP_AT = Date.now();
  });
}

function closePopup1(resetCooldown = true) {
  if (popupWindow && !popupWindow.isDestroyed()) {
    popupWindow.destroy();
  }

  clearTimeout(POPUP1_TIMER);
  POPUP1_TIMER = null;
  popupWindow = null;
  POPUP_OPEN = false;

  if (resetCooldown) LAST_POPUP_AT = Date.now();
}

/* ================= POPUP 2 ================= */

function openIdleCounterPopup() {
  if (idleCounterWindow) return;

  idleCounterWindow = new BrowserWindow({
    width: 340,
    height: 280,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    icon: path.join(__dirname, "../assets/icons/icon.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
    },
  });

  idleCounterWindow.loadFile(path.join(__dirname, "idle-check.html"), {
    query: { since: String(BREAK_SINCE || Date.now()) },
  });

  idleCounterWindow.once("ready-to-show", () => {
    centerWindow(idleCounterWindow);
    idleCounterWindow.show();
  });

  idleCounterWindow.on("closed", () => {
    idleCounterWindow = null;
    LAST_POPUP_AT = Date.now();
  });
}

/* ================= IPC ================= */

ipcMain.on("task-running", (_, running) => {
  TASK_RUNNING = Boolean(running);
});

ipcMain.on("popup-response", (_, payload) => {
  const { type, action } = payload;

  if (type === "idle-check") {
    if (!popupWindow || popupWindow.isDestroyed()) return;
    // the popup's own countdown can finish just before the timer above
    if (action === "timeout") {
      onIdleTimeout();
      return;
    }
    closePopup1();
    if (action === "not-working" && goOnBreak("not-working")) {
      openIdleCounterPopup();
    }
  }

  if (type === "idle-counter") {
    if (!idleCounterWindow || idleCounterWindow.isDestroyed()) return;
    const win = idleCounterWindow;
    idleCounterWindow = null;
    try {
      win.destroy();
    } catch {}

    if (action === "working") {
      // joins in the portal first; the timer only runs again if that worked
      mainWindow?.webContents?.send("resume-tasks");
    }
    LAST_POPUP_AT = Date.now();
  }
});

// joined from the tracker window or the portal → the popup isn't needed any more
ipcMain.on("break-ended", () => {
  LOCKED_ON_BREAK = false;
  if (idleCounterWindow && !idleCounterWindow.isDestroyed()) {
    idleCounterWindow.destroy();
  }
});

/* ================= AUTO UPDATE ================= */

ipcMain.on("check-for-updates", () => {
  // DEV MODE
  if (!app.isPackaged) {
    console.log("Dev mode — updater skipped");

    // send fake success so UI resets
    sendUpdaterStatus("uptodate", app.getVersion());
    return;
  }

  console.log("Manual update check triggered");
  checkForUpdates();
});

function checkForUpdates() {
  // already downloaded → just show the notice again
  if (UPDATE_READY) {
    sendUpdaterStatus(UPDATE_READY.status, UPDATE_READY.data);
    return;
  }
  // failures are reported through the "error" event below
  autoUpdater.checkForUpdates().catch(() => {});
}

function startUpdateChecks() {
  if (isDev) return;
  setTimeout(checkForUpdates, UPDATE_FIRST_CHECK);
  setInterval(() => {
    if (!UPDATE_READY) checkForUpdates();
  }, UPDATE_CHECK_EVERY);
}

ipcMain.handle("get-update-ready", () => UPDATE_READY);

ipcMain.on("download-update", () => {
  autoUpdater.downloadUpdate();
});

ipcMain.on("install-update", () => {
  if (isDev || !UPDATE_READY || UPDATE_INSTALLING) return;

  if (!CAN_AUTO_INSTALL) {
    shell.openExternal(RELEASES_URL);
    return;
  }

  UPDATE_INSTALLING = true;

  // Stop a running timer first and give it time to save to the server
  const wasRunning = TASK_RUNNING;
  if (wasRunning) {
    TASK_RUNNING = false;
    sendToRenderer("force-stop-tasks");
  }

  setTimeout(
    () => {
      UPDATE_INSTALLING = false;
      TASK_RUNNING = false;
      autoUpdater.quitAndInstall(true, true); // silent, then reopen the app
    },
    wasRunning ? 2500 : 0,
  );
});

/* ================= AUTO UPDATER EVENTS ================= */

autoUpdater.on("checking-for-update", () => {
  console.log("checking update");
  sendUpdaterStatus("checking");
});

autoUpdater.on("update-available", (info) => {
  console.log("update available:", info.version);
  if (!CAN_AUTO_INSTALL) {
    UPDATE_READY = { status: "manual", data: info.version };
    sendUpdaterStatus("manual", info.version);
    return;
  }
  sendUpdaterStatus("available", info.version);
});

autoUpdater.on("update-not-available", () => {
  console.log("no update");
  sendUpdaterStatus("uptodate", app.getVersion());
});

autoUpdater.on("download-progress", (progress) => {
  console.log("downloading:", progress.percent);
  sendUpdaterStatus("downloading", Math.round(progress.percent));
});

autoUpdater.on("update-downloaded", (info) => {
  console.log("update downloaded");
  UPDATE_READY = { status: "downloaded", data: info.version };
  sendUpdaterStatus("downloaded", info.version);
});

autoUpdater.on("error", (err) => {
  console.log("updater error:", err);
  sendUpdaterStatus("error", err?.message);
});

/* ================= IDLE MONITOR ================= */

app.whenReady().then(() => {
  createMainWindow();
  startUpdateChecks();

  // 📸 macOS: ask camera permission once (screen permission is asked by the OS on first capture)
  if (process.platform === "darwin") {
    try {
      systemPreferences.askForMediaAccess("camera").catch(() => {});
    } catch {}
  }

  // 📸 random screenshot + webcam every 2.5 min (only while a task is running)
  startSnapshotSlot();

  // 🔒 LOCK → break straight away, Join popup once the screen is unlocked
  powerMonitor.on("lock-screen", () => {
    if (!goOnBreak("locked")) return;
    LOCKED_ON_BREAK = true;
    closePopup1(false);
  });

  powerMonitor.on("unlock-screen", () => {
    if (!LOCKED_ON_BREAK) return;
    LOCKED_ON_BREAK = false;
    openIdleCounterPopup();
  });

  // 💤 SLEEP → Popup-1 → Popup-2
  powerMonitor.on("suspend", () => {
    if (!TASK_RUNNING) return;
    openIdleCheckPopup();
  });

  setInterval(() => {
    const idle = powerMonitor.getSystemIdleTime();

    // 🌑 Screen off / Screensaver → Popup-1 → Popup-2
    if (idle - LAST_IDLE > 30 && TASK_RUNNING && !POPUP_OPEN) {
      openIdleCheckPopup();
      LAST_IDLE = idle;
      return;
    }

    LAST_IDLE = idle;

    // user active
    if (idle < 2) {
      RANDOM_IDLE_TRIGGER = null;
      return;
    }

    // random idle (2–5 min)
    if (!RANDOM_IDLE_TRIGGER && idle >= RANDOM_IDLE_MIN) {
      RANDOM_IDLE_TRIGGER = getRandomIdleTime();
    }

    if (
      RANDOM_IDLE_TRIGGER &&
      idle >= RANDOM_IDLE_TRIGGER &&
      TASK_RUNNING &&
      !POPUP_OPEN &&
      Date.now() - LAST_POPUP_AT > POPUP_COOLDOWN
    ) {
      openIdleCheckPopup();
      RANDOM_IDLE_TRIGGER = null;
    }
  }, 5000);
});

// 🔁 Windows restart / shutdown / logout
app.on("session-end", () => {
  stopTasksOnExit("windows-session-end");
});

app.on("before-quit", () => {
  stopSnapshots();
  stopTasksOnExit("before-quit");
});

process.on("SIGTERM", () => {
  stopTasksOnExit("sigterm");
});

process.on("SIGINT", () => {
  stopTasksOnExit("sigint");
});

/* ================= EXIT ================= */

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
