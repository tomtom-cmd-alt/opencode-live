/*
 * opencode/live — site configuration
 * Generated during provisioning. The values below are defaults; anything
 * saved in Settings (localStorage) overrides them at runtime.
 */
window.OPENCODE_LIVE = {
  owner: "tomtom-cmd-alt",
  repo: "opencode-live",

  // Codespace identity — filled in after provisioning (or set in Settings).
  codespaceName: "",
  codespaceId: "",

  // The VS Code web editor URL for the codespace (informational link).
  editorUrl: "",

  machine: "standardLinux32gb (4 vCPU / 16 GB)",

  ports: {
    terminal: 7681, // ttyd
    files: 8080,    // filebrowser
    status: 8081    // status + ping
  }
};
