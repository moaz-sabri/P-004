/* global I18n */
/**
 * Studio Planner - Auth Gate View (sign in through TAM, or continue on this device)
 * Prevents using the site online/on web without an account.
 * When authenticated, claims and associates local offline data to the registered user.
 */
(function (global) {
  "use strict";


  function AuthGateView() {
    this.container = null;
  }

  AuthGateView.prototype.init = function () {
    this.container = document.getElementById("authGateContainer");
    if (!this.container) {
      this.container = document.createElement("div");
      this.container.id = "authGateContainer";
      var mainNav = document.querySelector(".app-nav");
      var appContainer = document.querySelector(".app-container");
      if (mainNav && mainNav.parentNode) {
        mainNav.parentNode.insertBefore(this.container, mainNav);
      } else if (appContainer) {
        appContainer.appendChild(this.container);
      }
    }
    this.checkGate();
  };

  // Set when the user chose to work without an account on this device.
  var GUEST_KEY = "p004.guest";

  /** On the web the app asks for an account first, unless the user chose to stay local. */
  AuthGateView.prototype.shouldLock = function () {
    var Auth = global.StudioAuth;
    if (!Auth || Auth.isLoggedIn()) return false;
    if (window.location.protocol === "file:" || !navigator.onLine) return false;
    return localStorage.getItem(GUEST_KEY) !== "1";
  };

  AuthGateView.prototype.checkGate = function () {
    if (!this.container) {
      this.container = document.getElementById("authGateContainer");
    }

    if (this.shouldLock()) {
      document.body.classList.add("auth-locked");
      if (this.container) {
        this.container.style.display = "block";
        this.render();
      }
    } else {
      document.body.classList.remove("auth-locked");
      if (this.container) {
        this.container.style.display = "none";
        this.container.innerHTML = "";
      }
    }
  };

  AuthGateView.prototype.render = function () {
    if (!this.container) return;

    var S = global.StudioStore;
    var localProjectsCount = S ? S.getProjects().length : 0;
    var localItemsCount = S ? S.getItems().length : 0;
    var totalLocalRecords = localProjectsCount + localItemsCount;

    var html = [
      '<div class="auth-gate-wrapper">',
      '  <div class="auth-gate-card">',
      '    <div class="auth-gate-header">',
      '      <div class="auth-gate-icon">',
      '        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">',
      '          <path d="M12 2L2 7l10 5 10-5-10-5z"/>',
      '          <path d="M2 17l10 5 10-5"/>',
      '          <path d="M2 12l10 5 10-5"/>',
      '        </svg>',
      '      </div>',
      '      <h2 class="auth-gate-title">' + I18n.t("app.title") + '</h2>',
      '      <p class="auth-gate-subtitle">' + I18n.t("authgate.001") + '</p>',
      '    </div>',

      '    <div class="auth-gate-notice">',
      '      <div class="auth-notice-icon">🔒</div>',
      '      <div class="auth-notice-text">',
      '        <strong>' + I18n.t("authgate.002") + '</strong> ' + I18n.t("authgate.003"),
      '      </div>',
      '    </div>',

      (totalLocalRecords > 0 ? [
        '<div class="auth-local-claim-box">',
        '  <span class="claim-icon">✨</span>',
        '  <div class="claim-text">',
        '    ' + I18n.t("authgate.004") + ' <strong>' + totalLocalRecords + '</strong> ' + I18n.t("authgate.005"),
        '    <strong>' + I18n.t("authgate.006") + '</strong> ' + I18n.t("authgate.007"),
        '  </div>',
        '</div>'
      ].join("") : ""),

      '    <div id="gateErrorBox" class="auth-error-msg" style="display:none;"></div>',
      '    <p class="gate-guest-note">' + I18n.t("tam.one_account") + '</p>',
      '    <button type="button" class="btn btn-primary btn-block" style="padding: 12px; font-size: 1rem; margin-top: 14px;" id="gateTamLoginBtn">',
      '      <span>' + I18n.t("tam.login") + '</span>',
      '    </button>',

      '    <button type="button" class="btn btn-outline-secondary btn-block" id="gateGuestBtn" style="margin-top: 10px;">' + I18n.t("authgate.018") + '</button>',
      '    <p class="gate-guest-note">' + I18n.t("authgate.019") + '</p>',
      '  </div>',
      '</div>'
    ].join("");

    this.container.innerHTML = html;
    this.bindEvents();
  };

  AuthGateView.prototype.bindEvents = function () {
    var self = this;
    var Auth = global.StudioAuth;
    var M = global.StudioModalView;
    var errBox = document.getElementById("gateErrorBox");

    var tamBtn = document.getElementById("gateTamLoginBtn");
    if (tamBtn) {
      tamBtn.addEventListener("click", function () {
        tamBtn.disabled = true;
        tamBtn.innerHTML = '<span>' + I18n.t("tam.redirecting") + '</span>';
        Auth.startLogin();
      });
    }

    var guestBtn = document.getElementById("gateGuestBtn");
    if (guestBtn) {
      guestBtn.addEventListener("click", function () {
        localStorage.setItem(GUEST_KEY, "1");
        self.checkGate();
        if (global.StudioAppInstance) global.StudioAppInstance.render();
        if (M) M.showToast(I18n.t("authgate.020"), "info", 5000);
      });
    }
  };

  global.StudioAuthGate = new AuthGateView();

})(window);
