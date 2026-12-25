/* Simple access-code gate for a static site (same pattern as leemgs/life-plan, leemgs/weekend-farm).
 * NOT a security boundary: digests are public and the check runs client-side.
 *
 * - Reads SHA-256 hex digests from ../config/access.json (relative to this script).
 * - Compares against the SHA-256 of the access code typed by the visitor.
 * - Remembers the matched digest in localStorage under one shared key so every
 *   project hosted on leemgs.github.io (same origin) stays unlocked after a
 *   single code entry, even after the browser is closed and reopened. If the
 *   digest is removed from access.json, the stored grant is invalid automatically.
 */
(function () {
  var KEY = "github-projects-access";          // legacy per-tab key (kept in sync)
  var SHARED_KEY = "leemgs_pages_access_v1";   // shared across leemgs.github.io pages (localStorage)
  var script = document.currentScript;
  var base = script && script.src ? script.src.replace(/[^\/]*$/, "") : "./assets/";
  var configUrl = new URL("../config/access.json", base).href;
  var verifiedDigests = null;

  function readShared() {
    try { var v = localStorage.getItem(SHARED_KEY); if (v) return String(v).toLowerCase(); } catch (e) {}
    try { var s = sessionStorage.getItem(SHARED_KEY); if (s) return String(s).toLowerCase(); } catch (e) {}
    return "";
  }

  function writeShared(digest) {
    var d = String(digest || "").toLowerCase();
    try { localStorage.setItem(SHARED_KEY, d); } catch (e) {}
    try { sessionStorage.setItem(SHARED_KEY, d); } catch (e) {}
  }

  function allowed() {
    var saved = readShared();
    return !!verifiedDigests && !!saved && verifiedDigests.indexOf(saved) !== -1;
  }

  function sha256Hex(text) {
    if (!(window.crypto && crypto.subtle)) {
      return Promise.reject(new Error("이 브라우저/주소(HTTPS 필요)에서는 확인할 수 없습니다."));
    }
    return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)).then(function (buf) {
      return Array.from(new Uint8Array(buf)).map(function (b) {
        return b.toString(16).padStart(2, "0");
      }).join("");
    });
  }

  /* Match the site's own EN/KO language choice (localStorage key used by the pages). */
  function lang() {
    var saved = null;
    try { saved = localStorage.getItem("projects-language"); } catch (e) {}
    if (saved === "ko" || saved === "en") return saved;
    var nav = (navigator.language || navigator.userLanguage || "").toLowerCase();
    return nav.indexOf("ko") === 0 ? "ko" : "en";
  }

  var TEXT = {
    ko: {
      eyebrow: "GITHUB PROJECTS",
      title: "초대받은 분을 위한 공간",
      lead: "접속 코드를 입력해 주세요.",
      placeholder: "접속 코드",
      label: "접속 코드",
      button: "입장",
      wrong: "접속 코드가 올바르지 않습니다.",
      empty: "접속 코드를 입력해 주세요.",
      http: "이 브라우저/주소(HTTPS 필요)에서는 확인할 수 없습니다.",
      config: "설정 파일을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.",
      note: "정적 사이트의 간단한 접근 제한이며, 민감정보 보호 수단이 아닙니다."
    },
    en: {
      eyebrow: "GITHUB PROJECTS",
      title: "Invited guests only",
      lead: "Please enter the access code.",
      placeholder: "Access code",
      label: "Access code",
      button: "Enter",
      wrong: "That access code is not correct.",
      empty: "Please enter the access code.",
      http: "This code check needs HTTPS (or a browser with Web Crypto).",
      config: "Could not load the access settings. Please try again shortly.",
      note: "A simple gate for a static site — not a means of protecting sensitive information."
    }
  };

  function injectStyle() {
    if (document.getElementById("gp-gate-style")) return;
    var style = document.createElement("style");
    style.id = "gp-gate-style";
    style.textContent = [
      "html.gp-locked body>*:not(#gate){display:none!important}",
      "html.gp-locked,html.gp-locked body{overflow:hidden!important}",
      "#gate{position:fixed;inset:0;z-index:99999;display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto;",
      "font-family:var(--font, 'Pretendard Variable', Pretendard, -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Noto Sans KR', sans-serif);",
      "color:var(--ink, #17243a);",
      "background:radial-gradient(1100px 520px at 85% -10%, rgba(37,99,201,.16), transparent 65%),",
      "radial-gradient(800px 420px at -5% 0%, rgba(224,122,47,.12), transparent 60%),",
      "var(--bg, #f4f7fb);}",
      "#gate .gp-card{position:relative;width:min(420px,100%);margin:auto;padding:34px 30px 24px;text-align:center;",
      "background:var(--paper, #ffffff);color:var(--ink, #17243a);",
      "border:1px solid var(--line, #dce4ef);border-radius:var(--radius, 16px);",
      "box-shadow:var(--shadow-lg, 0 18px 44px rgba(16,39,76,.16));}",
      "#gate .gp-mark{width:52px;height:52px;margin:0 auto 14px;display:grid;place-items:center;border-radius:14px;",
      "background:var(--brand-strong, #16335c);}",
      "#gate .gp-mark img{width:30px;height:30px;filter:invert(1);display:block;}",
      "#gate .gp-eyebrow{display:block;margin-bottom:8px;font-size:10px;font-weight:800;letter-spacing:.18em;color:var(--brand, #2563c9);}",
      "#gate h1{margin:0 0 8px;font-size:1.3rem;line-height:1.4;letter-spacing:-.01em;word-break:keep-all;}",
      "#gate .gp-lead{margin:0 0 20px;font-size:.92rem;line-height:1.65;color:var(--muted, #526277);word-break:keep-all;}",
      "#gate form{display:flex;flex-direction:column;gap:10px;}",
      "#gate input{width:100%;padding:12px 14px;border:1px solid var(--line, #dce4ef);border-radius:10px;",
      "background:var(--bg, #f4f7fb);color:var(--ink, #17243a);font:inherit;font-size:1rem;letter-spacing:.03em;}",
      "#gate input:focus{outline:0;border-color:var(--brand, #2563c9);background:var(--paper, #fff);",
      "box-shadow:0 0 0 4px rgba(37,99,201,.16);}",
      "#gate button{width:100%;padding:12px;border:0;border-radius:10px;background:var(--brand, #2563c9);",
      "color:#fff;font:inherit;font-size:.98rem;font-weight:700;cursor:pointer;transition:background .15s ease;}",
      "#gate button:hover{background:var(--brand-strong, #16335c);}",
      "#gate button:disabled{opacity:.6;cursor:progress;}",
      "#gate .gp-msg{min-height:1.5em;margin:10px 0 0;font-size:.85rem;font-weight:600;color:var(--danger, #c0392b);}",
      "#gate .gp-note{margin:6px 0 0;padding-top:12px;border-top:1px dashed var(--line, #dce4ef);",
      "font-size:.72rem;line-height:1.6;color:var(--muted, #526277);opacity:.8;word-break:keep-all;}",
      "@media (max-width:480px){#gate .gp-card{padding:28px 20px 20px;}#gate h1{font-size:1.18rem;}}"
    ].join("");
    document.head.appendChild(style);
  }

  function buildGate() {
    if (document.getElementById("gate")) return;
    var t = TEXT[lang()];
    var d = document.createElement("div");
    d.id = "gate";
    d.setAttribute("role", "dialog");
    d.setAttribute("aria-modal", "true");
    d.setAttribute("aria-labelledby", "gate-title");
    d.innerHTML =
      '<div class="gp-card">' +
      '<div class="gp-mark" aria-hidden="true"><img src="./assets/github-mark.svg" alt=""></div>' +
      '<span class="gp-eyebrow">' + t.eyebrow + '</span>' +
      '<h1 id="gate-title">' + t.title + '</h1>' +
      '<p class="gp-lead">' + t.lead + '</p>' +
      '<form autocomplete="off">' +
      '<input type="password" name="code" placeholder="' + t.placeholder + '" aria-label="' + t.label + '" required autofocus>' +
      '<button type="submit">' + t.button + '</button>' +
      '<p class="gp-msg" role="alert" aria-live="polite"></p>' +
      '</form>' +
      '<p class="gp-note">' + t.note + '</p>' +
      '</div>';
    document.body.appendChild(d);

    var form = d.querySelector("form");
    var msg = d.querySelector(".gp-msg");
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      msg.textContent = "";
      var value = form.code.value.trim();
      if (!value) { msg.textContent = t.empty; return; }
      unlock(value).then(function (ok) {
        if (!ok) { msg.textContent = t.wrong; try { form.code.select(); } catch (err) {} }
      }).catch(function (err) {
        msg.textContent = (err && err.message) ? err.message : t.config;
      });
    });
    try { form.code.focus(); } catch (e) {}
  }

  var digestsPromise = null;

  function loadDigests() {
    if (digestsPromise) return digestsPromise;
    digestsPromise = fetch(configUrl, { cache: "no-store" }).then(function (res) {
      if (!res.ok) throw new Error("config " + res.status);
      return res.json();
    }).then(function (cfg) {
      return (cfg.digests || []).map(function (d) {
        return String(d || "").toLowerCase();
      }).filter(Boolean);
    }).catch(function (err) {
      digestsPromise = null; /* allow a retry on the next unlock attempt */
      throw err;
    });
    return digestsPromise;
  }

  function unlock(code) {
    var t = TEXT[lang()];
    if (!(window.crypto && crypto.subtle)) {
      return Promise.resolve(false).then(function () { throw new Error(t.http); });
    }
    return loadDigests().then(function (list) {
      return sha256Hex(String(code).trim()).then(function (digest) {
        var ok = list.indexOf(digest) !== -1;
        if (ok) {
          writeShared(digest);
          try { sessionStorage.setItem(KEY, "1"); } catch (e) {}
          document.documentElement.classList.remove("gp-locked");
          var g = document.getElementById("gate");
          if (g) g.remove();
        }
        return ok;
      });
    }, function () {
      throw new Error(t.config);
    });
  }

  function showLock() {
    injectStyle();
    document.documentElement.classList.add("gp-locked");
    if (document.body) buildGate();
    else document.addEventListener("DOMContentLoaded", buildGate);
  }

  function initAuth() {
    showLock(); /* hide the page while the stored grant is checked against current digests */
    loadDigests().then(function (list) {
      verifiedDigests = list;
      if (!allowed()) return; /* keep locked and show the gate */
      document.documentElement.classList.remove("gp-locked");
      var g = document.getElementById("gate");
      if (g) g.remove();
    }).catch(function () { /* retried on unlock */ });
  }

  window.unlock = unlock;
  window.initAuth = initAuth;
  initAuth();
})();
