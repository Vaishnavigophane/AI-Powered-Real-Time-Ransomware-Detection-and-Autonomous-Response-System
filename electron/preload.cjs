const { contextBridge } = require("electron");

// Expose a minimal, safe bridge here as the app grows —
// e.g. contextBridge.exposeInMainWorld("sentra", { getVersion: () => "2.4.1" });
contextBridge.exposeInMainWorld("sentra", {
  version: "2.4.1",
});
