/**
 * I18n — translations for Arabic, English and German.
 * Language order: saved choice → browser language (ar/de) → English.
 * Static markup is translated through data-i18n attributes; JS uses I18n.t(key).
 */
(function (global) {
  "use strict";

  var STORAGE_KEY = "daftar.lang";
  var SUPPORTED = ["ar", "en", "de"];
  var FALLBACK = "en";
  var META = {
    ar: { name: "العربية", dir: "rtl", locale: "ar-EG" },
    en: { name: "English", dir: "ltr", locale: "en-GB" },
    de: { name: "Deutsch", dir: "ltr", locale: "de-DE" }
  };
  // Injected at build time by webpack (DefinePlugin); tests may preset global.DAFTAR_LOCALES.
  var LOCALES = typeof __DAFTAR_LOCALES__ !== "undefined" ? __DAFTAR_LOCALES__ : (global.DAFTAR_LOCALES || {});
  var ATTRS = ["placeholder", "title", "aria-label", "alt", "content", "label"];

  function storage() {
    try { return global.localStorage || null; } catch (e) { return null; }
  }

  function detect() {
    var store = storage();
    var saved = store && store.getItem(STORAGE_KEY);
    if (saved && SUPPORTED.indexOf(saved) !== -1) return saved;
    var nav = global.navigator || {};
    var list = nav.languages && nav.languages.length ? nav.languages : [nav.language || ""];
    for (var i = 0; i < list.length; i++) {
      var code = String(list[i] || "").toLowerCase().slice(0, 2);
      if (code === "ar" || code === "de") return code;
      if (code === "en") return "en";
    }
    return FALLBACK;
  }

  var lang = detect();

  function t(key, params) {
    var dict = LOCALES[lang] || {};
    var text = Object.prototype.hasOwnProperty.call(dict, key) ? dict[key]
      : (LOCALES[FALLBACK] && Object.prototype.hasOwnProperty.call(LOCALES[FALLBACK], key) ? LOCALES[FALLBACK][key] : key);
    if (params) {
      text = text.replace(/\{(\w+)\}/g, function (m, name) {
        return Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : m;
      });
    }
    return text;
  }

  // The server reads this cookie to answer in the same language (errors, reminders).
  function syncCookie() {
    try { global.document.cookie = "daftar_lang=" + lang + "; path=/; max-age=31536000; SameSite=Lax"; } catch (e) {}
  }

  function applyDocument() {
    var doc = global.document;
    if (!doc || !doc.documentElement) return;
    doc.documentElement.setAttribute("lang", lang);
    doc.documentElement.setAttribute("dir", META[lang].dir);
  }

  function apply(root) {
    var doc = global.document;
    if (!doc || !doc.querySelectorAll) return;
    root = root || doc;
    applyDocument();
    root.querySelectorAll("[data-i18n]").forEach(function (el) {
      el.textContent = t(el.getAttribute("data-i18n"));
    });
    ATTRS.forEach(function (attr) {
      root.querySelectorAll("[data-i18n-" + attr + "]").forEach(function (el) {
        el.setAttribute(attr, t(el.getAttribute("data-i18n-" + attr)));
      });
    });
    var body = doc.body;
    if (root === doc && body && body.getAttribute("data-i18n-doc-title")) {
      doc.title = t(body.getAttribute("data-i18n-doc-title")) + " | " + t("pwa.003");
    }
    doc.querySelectorAll("[data-lang-select]").forEach(function (sel) { sel.value = lang; });
  }

  function setLang(next) {
    if (SUPPORTED.indexOf(next) === -1 || next === lang) return;
    var store = storage();
    if (store) store.setItem(STORAGE_KEY, next);
    // Reload so every view, cached label and date format switches together (instant from the offline cache).
    if (global.location) global.location.reload();
  }

  function bindSelectors() {
    var doc = global.document;
    if (!doc || !doc.querySelectorAll) return;
    doc.querySelectorAll("[data-lang-select]").forEach(function (sel) {
      if (!sel.options.length) {
        SUPPORTED.forEach(function (code) {
          var opt = doc.createElement("option");
          opt.value = code;
          opt.textContent = META[code].name;
          sel.appendChild(opt);
        });
      }
      sel.value = lang;
      sel.addEventListener("change", function () { setLang(sel.value); });
    });
  }

  // Shows the stored label unless it is still one of the built-in default names (any language).
  function defaultLabel(key, stored) {
    var all = SUPPORTED.map(function (code) { return LOCALES[code] && LOCALES[code][key]; });
    if (!stored || all.indexOf(stored) !== -1) return t(key);
    return stored;
  }

  global.I18n = {
    t: t,
    apply: apply,
    setLang: setLang,
    defaultLabel: defaultLabel,
    get lang() { return lang; },
    get locale() { return META[lang].locale; },
    get dir() { return META[lang].dir; },
    supported: SUPPORTED.slice()
  };

  applyDocument();
  syncCookie();
  if (global.document && global.document.addEventListener) {
    var run = function () { apply(); bindSelectors(); };
    if (global.document.readyState === "loading") global.document.addEventListener("DOMContentLoaded", run);
    else run();
  }
})(typeof window !== "undefined" ? window : globalThis);
