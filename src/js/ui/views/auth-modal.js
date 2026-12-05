/* global I18n */
/**
 * Studio Planner - Auth Dialog (Login, Register & User Account)
 * Native <dialog> with the shared .app-dialog style.
 */
(function (global) {
  "use strict";

  var U = global.StudioUtils;

  function openAuthModal(showOnlineNotice) {
    var auth = global.StudioAuth;
    var sync = global.StudioSync;
    var user = auth ? auth.getUser() : null;
    var isLoggedIn = auth ? auth.isLoggedIn() : false;

    var existingDialog = document.getElementById("authDialog");
    if (existingDialog) {
      existingDialog.close();
      existingDialog.remove();
    }

    var noticeHtml = "";
    if (showOnlineNotice || (sync && sync.isOnline && !isLoggedIn)) {
      noticeHtml = [
        '<div class="online-auth-notice" style="margin-bottom: 16px;">',
        '  <div class="online-auth-notice-text">',
        '    <strong>⚠️ ' + I18n.t("auth.005") + '</strong>',
        '    <span>' + I18n.t("auth.006") + '</span>',
        '  </div>',
        '</div>'
      ].join("");
    }

    var contentHtml = "";

    if (isLoggedIn && user) {
      contentHtml = [
        '<div class="auth-profile-box">',
        '  <div class="user-avatar-circle">' + U.escapeHtml((user.name || user.username || "U")[0].toUpperCase()) + '</div>',
        '  <h4 class="user-profile-name">' + U.escapeHtml(user.name || user.username) + '</h4>',
        '  <div class="user-profile-meta">',
        '    <span class="user-role-badge">' + (user.role === "admin" ? I18n.t("auth.007") : I18n.t("auth.008")) + '</span>',
        '    <span class="user-username-badge">@' + U.escapeHtml(user.username) + '</span>',
        '  </div>',
        (user.email ? '  <p style="color:var(--ink-secondary); font-size:0.85rem; margin-bottom:12px;">' + U.escapeHtml(user.email) + '</p>' : ''),
        '  <div class="auth-sync-status-card">',
        '    <div class="status-indicator-line">',
        '      <span class="status-bullet ' + (sync && sync.isOnline ? "online" : "offline") + '"></span>',
        '      <span>' + I18n.t("auth.009") + ' ' + (sync && sync.isOnline ? I18n.t("auth.010") + " 🟢" : I18n.t("auth.011") + " 🟠") + '</span>',
        '    </div>',
        '    <div style="font-size:0.82rem; color:var(--ink-secondary);">' + I18n.t("auth.012") + ' <strong>' + (sync ? sync.queue.length : 0) + '</strong></div>',
        '  </div>',
        '  <div class="auth-profile-actions">',
        '    <button class="btn btn-outline-secondary btn-sm" id="authSyncNowBtn">🔄 ' + I18n.t("auth.013") + '</button>',
        '    <button class="btn btn-outline-secondary btn-sm" id="authLogoutBtn" style="color:var(--color-late);">' + I18n.t("auth.014") + '</button>',
        '  </div>',
        '</div>'
      ].join("");
    } else {
      contentHtml = [
        noticeHtml,
        '<div class="auth-tabs" role="tablist">',
        '  <button class="auth-tab-btn active" id="tabLoginBtn" role="tab" aria-selected="true">' + I18n.t("account.013") + '</button>',
        '  <button class="auth-tab-btn" id="tabRegisterBtn" role="tab" aria-selected="false">' + I18n.t("authgate.008") + '</button>',
        '</div>',
        '<div class="auth-form-container">',
        '  <!-- Login Form -->',
        '  <form id="authLoginForm" class="auth-form">',
        '    <div class="form-group">',
        '      <label for="loginUsername">' + I18n.t("authgate.009") + '</label>',
        '      <input type="text" id="loginUsername" class="form-control" required autocomplete="username" placeholder="' + I18n.t("authgate.015") + ' admin">',
        '    </div>',
        '    <div class="form-group">',
        '      <label for="loginPassword">' + I18n.t("authgate.010") + '</label>',
        '      <input type="password" id="loginPassword" class="form-control" required autocomplete="current-password" placeholder="••••••••">',
        '    </div>',
        '    <div class="auth-error-msg" id="loginErrorMsg" style="display:none;"></div>',
        '    <button type="submit" class="btn btn-primary btn-block" id="loginSubmitBtn">' + I18n.t("auth.015") + '</button>',
        '    <p class="auth-hint">' + I18n.t("auth.016") + ' <strong>admin</strong> / ' + I18n.t("auth.017") + ' <strong>admin123</strong></p>',
        '  </form>',
        '  <!-- Register Form -->',
        '  <form id="authRegisterForm" class="auth-form" style="display:none;">',
        '    <div class="form-group">',
        '      <label for="regName">' + I18n.t("auth.018") + '</label>',
        '      <input type="text" id="regName" class="form-control" placeholder="' + I18n.t("authgate.012") + '">',
        '    </div>',
        '    <div class="form-group">',
        '      <label for="regUsername">' + I18n.t("authgate.009") + '</label>',
        '      <input type="text" id="regUsername" class="form-control" required autocomplete="username" placeholder="' + I18n.t("auth.019") + '">',
        '    </div>',
        '    <div class="form-group">',
        '      <label for="regPassword">' + I18n.t("authgate.010") + '</label>',
        '      <input type="password" id="regPassword" class="form-control" required autocomplete="new-password" placeholder="' + I18n.t("auth.020") + '">',
        '    </div>',
        '    <div class="auth-error-msg" id="regErrorMsg" style="display:none;"></div>',
        '    <button type="submit" class="btn btn-primary btn-block" id="regSubmitBtn">' + I18n.t("auth.021") + '</button>',
        '  </form>',
        '</div>'
      ].join("");
    }

    var dialogHtml = [
      '<dialog class="app-dialog dialog-medium" id="authDialog" aria-labelledby="authDialogTitle">',
      '  <div class="modal-header">',
      '    <h3 id="authDialogTitle">' + (isLoggedIn ? I18n.t("auth.022") : I18n.t("auth.023")) + '</h3>',
      '    <button class="btn-icon" id="closeAuthDialogBtn" aria-label="' + I18n.t("events.030") + '">✕</button>',
      '  </div>',
      '  <div style="margin: 16px 0;">',
      contentHtml,
      '  </div>',
      '  <div class="modal-actions">',
      '    <button type="button" class="btn btn-outline-secondary" id="cancelAuthDialogBtn">' + I18n.t("events.030") + '</button>',
      '  </div>',
      '</dialog>'
    ].join("");

    document.body.insertAdjacentHTML("beforeend", dialogHtml);
    var dialog = document.getElementById("authDialog");

    var closeDialog = function () {
      if (dialog) {
        dialog.close();
        dialog.remove();
      }
    };

    document.getElementById("closeAuthDialogBtn").addEventListener("click", closeDialog);
    document.getElementById("cancelAuthDialogBtn").addEventListener("click", closeDialog);
    dialog.addEventListener("click", function (e) {
      if (e.target === dialog) closeDialog();
    });

    if (isLoggedIn) {
      var logoutBtn = document.getElementById("authLogoutBtn");
      var syncNowBtn = document.getElementById("authSyncNowBtn");

      if (logoutBtn) {
        logoutBtn.addEventListener("click", function () {
          logoutBtn.disabled = true;
          logoutBtn.textContent = I18n.t("auth.024");
          auth.logout().then(function (done) {
            if (!done) {
              logoutBtn.disabled = false;
              logoutBtn.textContent = I18n.t("auth.014");
              return;
            }
            closeDialog();
            location.reload();
          });
        });
      }
      if (syncNowBtn) {
        syncNowBtn.addEventListener("click", function () {
          syncNowBtn.disabled = true;
          syncNowBtn.textContent = I18n.t("events.058");
          if (sync) {
            sync.sync().then(function () {
              syncNowBtn.textContent = "✓ " + I18n.t("auth.025");
              setTimeout(function () { closeDialog(); }, 500);
            }).catch(function (err) {
              syncNowBtn.disabled = false;
              syncNowBtn.textContent = I18n.t("auth.026");
            });
          }
        });
      }
    } else {
      var tabLoginBtn = document.getElementById("tabLoginBtn");
      var tabRegisterBtn = document.getElementById("tabRegisterBtn");
      var loginForm = document.getElementById("authLoginForm");
      var regForm = document.getElementById("authRegisterForm");
      var loginError = document.getElementById("loginErrorMsg");
      var regError = document.getElementById("regErrorMsg");

      tabLoginBtn.addEventListener("click", function () {
        tabLoginBtn.classList.add("active");
        tabRegisterBtn.classList.remove("active");
        loginForm.style.display = "block";
        regForm.style.display = "none";
      });

      tabRegisterBtn.addEventListener("click", function () {
        tabRegisterBtn.classList.add("active");
        tabLoginBtn.classList.remove("active");
        regForm.style.display = "block";
        loginForm.style.display = "none";
      });

      loginForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var u = document.getElementById("loginUsername").value.trim();
        var p = document.getElementById("loginPassword").value;
        var btn = document.getElementById("loginSubmitBtn");
        btn.disabled = true;
        btn.textContent = I18n.t("auth.027");
        loginError.style.display = "none";

        auth.login(u, p)
          .then(function () {
            btn.textContent = "✓ " + I18n.t("auth.028");
            setTimeout(function () {
              closeDialog();
              location.reload();
            }, 400);
          })
          .catch(function (err) {
            btn.disabled = false;
            btn.textContent = I18n.t("auth.015");
            loginError.textContent = err.message || I18n.t("auth.029");
            loginError.style.display = "block";
          });
      });

      regForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var name = document.getElementById("regName").value.trim();
        var u = document.getElementById("regUsername").value.trim();
        var p = document.getElementById("regPassword").value;
        var btn = document.getElementById("regSubmitBtn");
        btn.disabled = true;
        btn.textContent = I18n.t("auth.030");
        regError.style.display = "none";

        auth.register(u, p, name)
          .then(function () {
            btn.textContent = "✓ " + I18n.t("auth.031");
            setTimeout(function () {
              closeDialog();
              location.reload();
            }, 400);
          })
          .catch(function (err) {
            btn.disabled = false;
            btn.textContent = I18n.t("auth.021");
            regError.textContent = err.message || I18n.t("auth.032");
            regError.style.display = "block";
          });
      });
    }

    dialog.showModal();
  }

  global.StudioAuthModal = {
    openAuthModal: openAuthModal
  };
})(window);
