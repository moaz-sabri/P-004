/* global I18n */
/**
 * Utilities & Helper Functions (100% Local, Offline Compatible)
 */
(function (global) {
  "use strict";

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    var map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    };
    return String(str).replace(/[&<>"']/g, function (c) { return map[c]; });
  }

  function generateId() {
    if (typeof crypto !== "undefined" && crypto.randomUUID) {
      return crypto.randomUUID().slice(0, 8);
    }
    return Math.random().toString(36).substring(2, 10);
  }

  function getTodayIso() {
    var now = new Date();
    var tzOffset = now.getTimezoneOffset() * 60000;
    return new Date(now.getTime() - tzOffset).toISOString().slice(0, 10);
  }

  function addDaysIso(days, baseDate) {
    var d = typeof baseDate === "string" ? new Date(baseDate + "T00:00:00") : (baseDate ? new Date(baseDate) : new Date());
    d.setDate(d.getDate() + days);
    var tzOffset = d.getTimezoneOffset() * 60000;
    return new Date(d.getTime() - tzOffset).toISOString().slice(0, 10);
  }

  function daysDifference(dateStr, baseToday) {
    if (!dateStr) return 0;
    var todayStr = baseToday || getTodayIso();
    var d1 = new Date(dateStr + "T00:00:00");
    var d2 = new Date(todayStr + "T00:00:00");
    return Math.round((d1 - d2) / 86400000);
  }

  function formatDateArabic(dateStr) {
    if (!dateStr) return "";
    try {
      var d = new Date(dateStr + "T00:00:00");
      return d.toLocaleDateString(I18n.locale, {
        weekday: "long",
        day: "numeric",
        month: "long"
      });
    } catch (e) {
      return dateStr;
    }
  }

  function getRelativeDateHeading(dateStr, today) {
    var diff = daysDifference(dateStr, today || getTodayIso());
    if (diff === 0) return I18n.t("utils.001");
    if (diff === 1) return I18n.t("utils.002");
    if (diff === -1) return I18n.t("utils.003");
    return formatDateArabic(dateStr);
  }

  function debounce(fn, delay) {
    var timer;
    delay = delay || 200;
    return function () {
      var context = this;
      var args = arguments;
      clearTimeout(timer);
      timer = setTimeout(function () {
        fn.apply(context, args);
      }, delay);
    };
  }

  function downloadJsonFile(filename, data) {
    var jsonStr = typeof data === "string" ? data : JSON.stringify(data, null, 2);
    var blob = new Blob([jsonStr], { type: "application/json;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function hexToRgba(hex, alpha) {
    if (!hex || typeof hex !== "string") return "";
    var cleanHex = hex.replace("#", "").trim();
    if (cleanHex.length === 3) {
      cleanHex = cleanHex.split("").map(function (c) { return c + c; }).join("");
    }
    if (cleanHex.length !== 6) return "";
    var num = parseInt(cleanHex, 16);
    if (isNaN(num)) return "";
    var r = (num >> 16) & 255;
    var g = (num >> 8) & 255;
    var b = num & 255;
    var a = alpha !== undefined ? alpha : 1;
    return "rgba(" + r + ", " + g + ", " + b + ", " + a + ")";
  }

  function csrfToken() {
    var match = document.cookie.match(/(?:^|; )p004_csrf=([^;]*)/);
    return match ? decodeURIComponent(match[1]) : "";
  }

  /**
   * Calls the API: api("/api/sync", { body: {...} }) → POST JSON. Resolves with the "data" of
   * { ok: true, data }; rejects with an Error carrying .code and .status for { ok: false, error }.
   * Adds the session (cookie + Bearer token when known) and the CSRF header.
   */
  function api(url, options) {
    options = options || {};
    var auth = global.StudioAuth;
    var headers = { "Accept": "application/json" };
    if (auth && auth.getToken && auth.getToken()) headers.Authorization = "Bearer " + auth.getToken();
    var init = { method: options.method || (options.body !== undefined ? "POST" : "GET"), credentials: "include", cache: "no-store", headers: headers };
    if (options.body !== undefined) {
      headers["Content-Type"] = "application/json";
      init.body = JSON.stringify(options.body);
    }
    if (init.method !== "GET") headers["X-CSRF-Token"] = csrfToken();
    return fetch(url, init).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (json) {
        if (json && json.ok === true) return json.data;
        var error = (json && json.error) || {};
        var err = new Error(error.message || (I18n.t("utils.004") + " " + res.status + ")"));
        err.code = error.code || "http_" + res.status;
        err.status = res.status;
        throw err;
      });
    }, function () {
      var err = new Error(I18n.t("utils.005"));
      err.code = "offline";
      err.status = 0;
      throw err;
    });
  }

  global.StudioUtils = {
    escapeHtml: escapeHtml,
    generateId: generateId,
    getTodayIso: getTodayIso,
    addDaysIso: addDaysIso,
    daysDifference: daysDifference,
    formatDateArabic: formatDateArabic,
    getRelativeDateHeading: getRelativeDateHeading,
    debounce: debounce,
    downloadJsonFile: downloadJsonFile,
    hexToRgba: hexToRgba,
    api: api,
    csrfToken: csrfToken
  };
})(window);
