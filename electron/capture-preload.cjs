const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("captureAPI", {
  onCaptureRequest: (cb) => {
    ipcRenderer.removeAllListeners("capture-request");
    ipcRenderer.on("capture-request", (_e, payload) => cb(payload));
  },
  sendCaptureResult: (payload) => ipcRenderer.send("capture-result", payload),
});
