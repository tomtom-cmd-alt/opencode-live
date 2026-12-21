/*
 * opencode/live — console logic
 * Tabs, lazy iframes, liveness ping, GitHub Codespace start/stop, settings.
 * No dependencies. Token (if provided) lives only in localStorage and is
 * sent only to api.github.com.
 */
(function () {
  "use strict";

  var CFG = window.OPENCODE_LIVE || {};

  /* ── localStorage helpers ─────────────────────────────────────────── */

  var LS = {
    key: function (k) { return "opencode-live:" + k; },
    get: function (k, d) {
      try { var v = localStorage.getItem(LS.key(k)); return v === null ? d : v; }
      catch (e) { return d; }
    },
    set: function (k, v) { try { localStorage.setItem(LS.key(k), v); } catch (e) {} },
    del: function (k) { try { localStorage.removeItem(LS.key(k)); } catch (e) {} }
  };

  function cfg() {
    return {
      owner: CFG.owner || "",
      repo: CFG.repo || "",
      name: LS.get("name", CFG.codespaceName || ""),
      id: LS.get("id", CFG.codespaceId || ""),
      editor: LS.get("editor", CFG.editorUrl || ""),
      token: LS.get("token", ""),
      ports: CFG.ports || { terminal: 7681, files: 8080, status: 8081 }
    };
  }

  function baseUrl(port) {
    var c = cfg();
    return "https://" + c.name + "-" + port + ".app.github.dev";
  }

  /* ── element shortcuts ────────────────────────────────────────────── */

  function $(id) { return document.getElementById(id); }
  var elPill = $("pill"), elPillText = $("pill-text"),
      elPill2 = $("pill2"), elPill2Text = $("pill2-text"),
      elDetail = $("status-detail");

  /* ── status pill ──────────────────────────────────────────────────── */

  function setPill(state, text) {
    [elPill, elPill2].forEach(function (p) {
      if (!p) return;
      p.className = "pill " + state;
    });
    elPillText.textContent = text;
    elPill2Text.textContent = text;
  }

  function pingImage(url, timeoutMs) {
    return new Promise(function (resolve) {
      var img = new Image();
      var done = false;
      var t = setTimeout(function () {
        if (done) return; done = true; resolve(false);
      }, timeoutMs || 7000);
      img.onload = function () { if (done) return; done = true; clearTimeout(t); resolve(true); };
      img.onerror = function () { if (done) return; done = true; clearTimeout(t); resolve(false); };
      img.src = url + "?t=" + Date.now();
    });
  }

  function fetchVersions() {
    if (!cfg().name) return;
    fetch(baseUrl(cfg().ports.status) + "/status.json", { cache: "no-store" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (s) {
        if (!s) return;
        ["opencode", "ttyd", "filebrowser"].forEach(function (k) {
          var node = document.querySelector('[data-ver="' + k + '"]');
          if (node) node.textContent = s[k] || "—";
        });
      })
      .catch(function () {});
  }

  function api(path, opts) {
    var c = cfg();
    var headers = {
      "Accept": "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28"
    };
    if (c.token) headers["Authorization"] = "Bearer " + c.token;
    return fetch("https://api.github.com" + path, Object.assign({ headers: headers }, opts || {}));
  }

  function apiState() {
    var c = cfg();
    if (!c.token || !c.id) return Promise.resolve(null);
    return api("/user/codespaces/" + c.id)
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function refreshStatus(reason) {
    var c = cfg();
    if (!c.name) {
      setPill("offline", "not configured");
      elDetail.textContent = "set the codespace name in settings";
      return;
    }
    setPill("checking", "checking…");
    return pingImage(baseUrl(c.ports.status) + "/ping.png", 7000).then(function (up) {
      return apiState().then(function (cs) {
        var text = up ? "online" : "offline";
        setPill(up ? "online" : "offline", text);
        var bits = [];
        if (cs) {
          bits.push("state: " + cs.state);
          if (cs.machine && cs.machine.display_name) bits.push(cs.machine.display_name);
        } else {
          bits.push(up ? "services reachable" : "asleep or unreachable");
        }
        elDetail.textContent = bits.join(" · ");
        if (up) fetchVersions();
        if (reason === "boot" || up) maybeHideEmbedNotes(up);
      });
    });
  }

  /* ── tabs + lazy iframes ─────────────────────────────────────────── */

  var loaded = { terminal: false, files: false };

  function ensureIframe(kind) {
    var c = cfg();
    var wrap = $(kind === "terminal" ? "terminal-wrap" : "files-wrap");
    var note = $(kind === "terminal" ? "terminal-loading" : "files-loading");
    if (!wrap || loaded[kind]) return;
    if (!c.name) {
      var warn = $(kind === "terminal" ? "terminal-setup" : "files-setup");
      if (warn) warn.hidden = false;
      if (note) note.hidden = true;
      return;
    }
    loaded[kind] = true;
    var f = document.createElement("iframe");
    f.title = kind === "terminal" ? "Live terminal (ttyd)" : "File manager (filebrowser)";
    f.setAttribute("allow", "clipboard-read; clipboard-write");
    f.src = baseUrl(kind === "terminal" ? c.ports.terminal : c.ports.files) + "/";
    f.addEventListener("load", function () { if (note) note.hidden = true; });
    wrap.appendChild(f);
  }

  function maybeHideEmbedNotes() { /* notes hide on iframe load; nothing extra */ }

  function activateTab(name) {
    document.querySelectorAll(".tab").forEach(function (t) {
      var on = t.dataset.tab === name;
      t.classList.toggle("active", on);
      t.setAttribute("aria-selected", on ? "true" : "false");
    });
    ["terminal", "files", "info"].forEach(function (n) {
      var p = $("panel-" + n);
      if (p) p.hidden = n !== name;
    });
    if (name === "terminal") ensureIframe("terminal");
    if (name === "files") ensureIframe("files");
    if (name === "info") refreshStatus();
  }

  document.querySelectorAll(".tab").forEach(function (t) {
    t.addEventListener("click", function () { activateTab(t.dataset.tab); });
  });

  /* ── wake / sleep ─────────────────────────────────────────────────── */

  function control(action, btn) {
    var c = cfg();
    if (!c.id) { toast("set the codespace id in settings first"); return; }
    if (!c.token) { toast("add a GitHub token in settings (Codespaces permission)"); return; }
    btn.disabled = true;
    api("/user/codespaces/" + c.id + "/" + action, { method: "POST" })
      .then(function (r) {
        if (r.ok || r.status === 202) {
          elDetail.textContent = action + " requested…";
          if (action === "start") dispatchWatchdog();
          pollUntilUp(action === "start" ? 90 : 20);
        } else {
          return r.json().then(function (e) {
            toast((e && e.message) || ("request failed (" + r.status + ")"));
          });
        }
      })
      .catch(function () { toast("network error"); })
      .then(function () { btn.disabled = false; });
  }

  /* After a wake, Codespaces resets port visibility to private; the
   * ports-public workflow (needs Actions permission on the token) or its
   * 10-minute schedule re-publishes the console ports. */
  function dispatchWatchdog() {
    var c = cfg();
    if (!c.token) return;
    api("/repos/" + c.owner + "/" + c.repo + "/actions/workflows/ports-public.yml/dispatches",
        { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"ref":"main"}' })
      .catch(function () {});
  }

  function pollUntilUp(maxSec) {
    var started = Date.now();
    (function loop() {
      refreshStatus();
      if (Date.now() - started > maxSec * 1000) return;
      setTimeout(loop, 6000);
    })();
  }

  $("btn-start").addEventListener("click", function () { control("start", this); });
  $("btn-stop").addEventListener("click", function () { control("stop", this); });

  /* tiny toast */
  function toast(msg) {
    var d = document.createElement("div");
    d.className = "toast";
    d.textContent = msg;
    document.body.appendChild(d);
    requestAnimationFrame(function () { d.classList.add("show"); });
    setTimeout(function () {
      d.classList.remove("show");
      setTimeout(function () { d.remove(); }, 300);
    }, 3400);
  }

  /* ── settings dialog ──────────────────────────────────────────────── */

  var dialog = $("settings");
  $("btn-settings").addEventListener("click", function () {
    $("in-name").value = cfg().name;
    $("in-id").value = cfg().id;
    $("in-token").value = cfg().token;
    dialog.showModal();
  });
  $("btn-cancel").addEventListener("click", function () { dialog.close(); });
  $("btn-save").addEventListener("click", function () {
    // Accept a bare name or a full forwarded-URL paste; keep just the name.
    var name = $("in-name").value.trim();
    var m = name.match(/https?:\/\/([a-z0-9-]+?)(-\d+)?\.app\.github\.dev/i);
    if (m) name = m[1];
    else if (/^[\w-]+-(7681|8080|8081)$/i.test(name)) name = name.replace(/-(7681|8080|8081)$/, "");
    LS.set("name", name);
    LS.set("id", $("in-id").value.trim());
    LS.set("token", $("in-token").value.trim());
    loaded = { terminal: false, files: false };
    document.querySelectorAll(".embed-wrap iframe").forEach(function (f) { f.remove(); });
    dialog.close();
    applyConfig();
    refreshStatus("boot");
    activateTab("terminal");
  });
  $("btn-reset").addEventListener("click", function () {
    ["name", "id", "token", "editor"].forEach(function (k) { LS.del(k); });
    loaded = { terminal: false, files: false };
    document.querySelectorAll(".embed-wrap iframe").forEach(function (f) { f.remove(); });
    dialog.close();
    applyConfig();
    refreshStatus("boot");
  });

  /* ── static links ──────────────────────────────────────────────────── */

  function applyConfig() {
    var c = cfg();
    $("terminal-open").href = c.name ? baseUrl(c.ports.terminal) + "/" : "#";
    $("files-open").href = c.name ? baseUrl(c.ports.files) + "/" : "#";
    $("btn-editor").href = c.editor || "https://github.com/codespaces";
    $("btn-repo").href = "https://github.com/" + c.owner + "/" + c.repo;
    $("footer-cs-name").textContent = c.name || "not configured";
    var auth = $("auth-note");
    if (auth) auth.style.display = c.token ? "none" : "block";
  }

  $("terminal-reload").addEventListener("click", function () {
    var f = document.querySelector("#terminal-wrap iframe");
    if (f) f.src = f.src;
    else ensureIframe("terminal");
  });
  $("files-reload").addEventListener("click", function () {
    var f = document.querySelector("#files-wrap iframe");
    if (f) f.src = f.src;
    else ensureIframe("files");
  });

  /* ── boot ──────────────────────────────────────────────────────────── */

  applyConfig();
  activateTab("terminal");
  refreshStatus("boot");
  setInterval(refreshStatus, 45000);
})();
