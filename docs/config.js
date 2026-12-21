/*
 * opencode/live — site configuration
 * Values below are defaults; anything saved in Settings (localStorage)
 * overrides them at runtime.
 */
window.OPENCODE_LIVE = {
  owner: "tomtom-cmd-alt",
  repo: "opencode-live",

  // Codespace identity (update in ⚙ Settings or here after recreating)
  codespaceName: "opencode-live-6v4wq5v54gwpc4grv",
  codespaceId: "55682218",

  // The VS Code web editor URL for the codespace
  editorUrl: "https://opencode-live-6v4wq5v54gwpc4grv.github.dev",

  machine: "4 vCPU · 16 GB RAM · 32 GB disk",

  ports: {
    terminal: 7681, // ttyd
    files: 8080,    // filebrowser
    status: 8081    // status + ping
  }
};
