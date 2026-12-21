# opencode/live

**opencode in a GitHub Codespace, with a live web console served from GitHub Pages.**

- **Console (GitHub Pages):** https://tomtom-cmd-alt.github.io/opencode-live/
- **Live terminal (ttyd):** `https://<codespace-name>-7681.app.github.dev/`
- **Files (filebrowser):** `https://<codespace-name>-8080.app.github.dev/`
- **Status + ping:** `https://<codespace-name>-8081.app.github.dev/status.json`

The Pages site embeds the terminal and the file manager and adds a status
panel with codespace start/stop controls:

| Tab | What you get |
| --- | --- |
| **Terminal** | A real bash session in the browser (ttyd + xterm.js) — live output, full typing, `opencode` runs right in it |
| **Files** | filebrowser over `/` — browse, view, edit, upload and download every file in the Codespace |
| **Server & Docs** | Liveness, tool versions, opencode quickstart, start/stop controls, security and troubleshooting notes |

## How it fits together

```
┌─ GitHub Pages (static site) ─┐        ┌─ GitHub Codespace (this repo) ─┐
│  index.html / app.js          │        │  ttyd         :7681  terminal  │
│  ├─ Terminal tab ─────────────┼──iframe┼▶ filebrowser  :8080  files     │
│  ├─ Files tab ────────────────┼──iframe┼▶ status server :8081  status    │
│  └─ status / start / stop ───┼─HTTPS──┼▶ api.github.com    Codespaces   │
└───────────────────────────────┘        │  opencode (AI agent, on PATH)  │
                                         └────────────────────────────────┘
```

- `.devcontainer/devcontainer.json` — ubuntu-24.04 + sshd feature,
  forwards ports 7681/8080/8081.
- `.devcontainer/setup.sh` (post-create + post-start) installs **opencode**,
  **ttyd** and **filebrowser**, starts the services, and chains a boot hook
  into `/usr/local/share/ssh-init.sh` (run by the Codespace infra at every
  container boot) so services also return after every stop → start cycle.
- `.devcontainer/status_server.py` serves `/status.json` (versions) and
  `/ping.png` (liveness) with CORS for the Pages site.
- `.github/workflows/ports-public.yml` — Codespaces resets port visibility
  to private on every restart; this watchdog re-publishes the ports while
  the codespace runs (every 10 min, or instantly via the console's wake
  flow). It reads the `CODESPACE_PAT` repo secret.
- `docs/` is the Pages source (deployed from the `main` branch, `/docs`).

## First run

1. Open the console URL above.
2. Go to the **Terminal** tab and run `opencode auth login` to connect a
   model provider, then `opencode` to launch the agent.
3. Optional: in **⚙ Settings** paste a personal access token with the
   **Codespaces** permission to enable the start/stop buttons and exact
   state. The token is kept in your browser's `localStorage` and sent only
   to `api.github.com`.

## Codespace lifecycle

- The Codespace **sleeps after ~30 min idle** — the console will show
  *offline*. Wake it with the start button (needs token), or at
  <https://github.com/codespaces>.
- On wake, a boot hook inside the container restarts ttyd / filebrowser /
  status automatically, and the `ports-public` workflow re-publishes the
  public port URLs (instantly when the console wakes it, or within 10
  minutes on its own schedule).
- If the ports ever get stuck private:

  ```bash
  gh codespace ports visibility 7681:public 8080:public 8081:public -c <codespace-name>
  ```

- If you delete and recreate the Codespace, its random name changes —
  update **⚙ Settings** (per browser) or `docs/config.js` (for everyone) with
  the new name and id, and the `CODESPACE` name in
  `.github/workflows/ports-public.yml`.

## Security notes

- The three forwarded ports are **public** (unguessable random subdomains) so
  the Pages site can embed them without GitHub auth. Anyone who has a URL
  can use the terminal and the file manager. Lock down from the editor's
  Ports panel or with `gh codespace ports visibility … -c <name>` if you
  want, at the cost of the embeds requiring a GitHub login.
- No secrets are stored in this repository.

## Repo layout

```
.devcontainer/devcontainer.json   image + sshd feature, ports, lifecycle
.devcontainer/setup.sh            install + services + boot hook (idempotent)
.devcontainer/status_server.py    CORS status + ping server on :8081
.github/workflows/ports-public.yml port-visibility watchdog
docs/                             GitHub Pages site (index.html, app.js, style.css, config.js)
ping.png                          1×1 liveness probe served on :8081
README.md
```
