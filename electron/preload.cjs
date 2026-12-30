const { contextBridge, ipcRenderer } = require("electron");

// ⛔ Prevent Electron from showing "Internal Server Error" dialogs
window.addEventListener("unhandledrejection", (event) => {
  event.preventDefault();
  console.error("Unhandled promise rejection:", event.reason);
});

window.addEventListener("error", (event) => {
  event.preventDefault();
  console.error("Renderer error:", event.error || event.message);
});


contextBridge.exposeInMainWorld("electronAPI", {
  /* ================= STATE SYNC ================= */
  setWorkLogId: (id) =>
    ipcRenderer.send("set-worklog-id", id),

  setTaskRunning: (running) =>
    ipcRenderer.send("task-running", running),

  popupResponse: (payload) =>
    ipcRenderer.send("popup-response", payload),

  /* ================= FORCE STOP ================= */
  onForceStopTasks: (cb) => {
    ipcRenderer.removeAllListeners("force-stop-tasks");
    ipcRenderer.on("force-stop-tasks", (_event, ...args) => cb(...args));
  },

  removeForceStopTasks: () => {
    ipcRenderer.removeAllListeners("force-stop-tasks");
  },

  /* ================= BREAK ================= */
  onGoOnBreak: (cb) => {
    ipcRenderer.removeAllListeners("go-on-break");
    ipcRenderer.on("go-on-break", (_event, ...args) => cb(...args));
  },

  removeGoOnBreak: () => {
    ipcRenderer.removeAllListeners("go-on-break");
  },

  breakEnded: () =>
    ipcRenderer.send("break-ended"),

  /* ================= RESUME TASK ================= */
  onResumeTasks: (cb) => {
    ipcRenderer.removeAllListeners("resume-tasks");
    ipcRenderer.on("resume-tasks", (_event, ...args) => cb(...args));
  },

  removeResumeTasks: () => {
    ipcRenderer.removeAllListeners("resume-tasks");
  },

  /* ================= ACTIVITY SNAPSHOTS ================= */
  onSnapshotReady: (cb) => {
    ipcRenderer.removeAllListeners("snapshot-ready");
    ipcRenderer.on("snapshot-ready", (_event, payload) => cb(payload));
  },

  removeSnapshotReady: () => {
    ipcRenderer.removeAllListeners("snapshot-ready");
  },

  /* ================= AUTO UPDATE ================= */

  onUpdaterStatus: (cb) => {
    const handler = (_, payload) => cb(payload);
    ipcRenderer.on("updater-status", handler);
    return handler; // return reference
  },

  removeUpdaterStatus: (handler) => {
    ipcRenderer.removeListener("updater-status", handler);
  },


  getUpdateReady: () =>
    ipcRenderer.invoke("get-update-ready"),

  checkForUpdates: () =>
    ipcRenderer.send("check-for-updates"),

  downloadUpdate: () =>
    ipcRenderer.send("download-update"),

  installUpdate: () =>
    ipcRenderer.send("install-update"),


});
