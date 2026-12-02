/** Startup, welcome screen and PWA install */
(function (global) {
  "use strict";

  var S = global.StudioStore;
  var N = global.StudioNotifications;
  var M = global.StudioModalView;
  var Sync = global.StudioSync;
  var Auth = global.StudioAuth;
  var AuthGate = global.StudioAuthGate;
  var App = global.StudioAppClass;

  App.prototype.init = function () {
    global.StudioAppInstance = this;
    if (global.StudioRouter) global.StudioRouter.init();
    this.initTheme();
    this.initPWA();
    this.initWelcome();
    if (N) N.startScheduler();

    var self = this;

    // Initialize Auth Gate (Blocks web access if unauthenticated)
    if (AuthGate) {
      AuthGate.init();
    }

    this.bindEvents();
    if (this.page === "projects" || this.page === "kanban") {
      this.bindDragAndDrop();
    }

    // Subscribe to Store updates
    S.subscribe(function () {
      self.render();
      self.updateNotificationBadge();
    });

    // Subscribe to Auth updates
    if (Auth) {
      Auth.subscribe(function (user) {
        self.updateAuthUI(user);
        if (Sync) {
          self.updateSyncUI({
            isOnline: Sync.isOnline,
            isSyncing: Sync.isSyncing,
            conflictsCount: Sync.conflicts.length,
            pendingCount: Sync.queue.length,
            isLoggedIn: Auth.isLoggedIn()
          });
        }
        if (AuthGate) {
          AuthGate.checkGate();
        }
      });
      Auth.verifySession();
    }

    // Subscribe to Sync updates
    if (Sync) {
      Sync.subscribe(function (state) {
        self.updateSyncUI(state);
        if (AuthGate) {
          AuthGate.checkGate();
        }
      });
      this.updateSyncUI({
        isOnline: Sync.isOnline,
        isSyncing: Sync.isSyncing,
        conflictsCount: Sync.conflicts.length,
        pendingCount: Sync.queue.length,
        isLoggedIn: Auth ? Auth.isLoggedIn() : false
      });
    }

    this.render();
    this.updateNotificationBadge();
  };

  App.prototype.initWelcome = function () {
    var self = this;
    if (sessionStorage.getItem("daftar_welcome_seen")) return;
    var overlay = document.createElement("section");
    overlay.className = "welcome-screen";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.innerHTML = '<div class="welcome-card"><div class="welcome-mark" aria-hidden="true"><span>' + I18n.t("pwa.001") + '</span></div><p class="welcome-kicker">' + I18n.t("pwa.002") + '</p><h2>' + I18n.t("pwa.003") + '</h2><p class="welcome-copy">' + I18n.t("pwa.004") + '</p><div class="welcome-actions"><button class="btn welcome-primary" type="button" data-welcome-start>' + I18n.t("pwa.005") + ' <span class="dir-arrow">←</span></button><button class="welcome-secondary" type="button" data-welcome-notifications>' + I18n.t("pwa.006") + '</button></div><small>' + I18n.t("pwa.007") + '</small></div>';
    document.body.appendChild(overlay);
    var close = function (requestNotifications) {
      if (requestNotifications && N && N.getPermission() === "default") N.requestPermission(function (ok) { if (ok) M.showToast(I18n.t("events.001"), "success"); });
      sessionStorage.setItem("daftar_welcome_seen", "1");
      overlay.classList.add("is-closing");
      setTimeout(function () { if (overlay.parentNode) overlay.parentNode.removeChild(overlay); }, 240);
    };
    overlay.querySelector("[data-welcome-start]").addEventListener("click", function () { if (N) N.playChime(); close(false); });
    overlay.querySelector("[data-welcome-notifications]").addEventListener("click", function () { close(true); });
  };

  /* ------------------------------------------------------------------------
     PWA Service Worker & Install Prompt
     ------------------------------------------------------------------------ */

  App.prototype.initPWA = function () {
    if (window.location.protocol.indexOf("http") === 0 && "serviceWorker" in navigator) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("./sw.js").then(function (reg) {
          console.log("Service Worker registered locally with scope:", reg.scope);
        }).catch(function (err) {
          console.warn("Service Worker registration skipped:", err);
        });
      });
    }

    var self = this;
    window.addEventListener("beforeinstallprompt", function (e) {
      e.preventDefault();
      self.deferredInstallPrompt = e;
      if (self.dom.installAppBtn) {
        self.dom.installAppBtn.classList.add("is-visible");
      }
    });

    window.addEventListener("appinstalled", function () {
      self.deferredInstallPrompt = null;
      if (self.dom.installAppBtn) {
        self.dom.installAppBtn.classList.remove("is-visible");
      }
      M.showToast(I18n.t("pwa.008"), "success");
    });
  };

  /* ------------------------------------------------------------------------
     Sync & Auth UI Status
     ------------------------------------------------------------------------ */
})(window);
