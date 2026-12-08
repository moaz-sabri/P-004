/* global I18n */
/**
 * Studio Planner - Auth Dialog (sign in through TAM & user account)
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
        '    <span class="user-username-badge">' + I18n.t("tam.plan") + ': ' + U.escapeHtml(user.plan || "user") + '</span>',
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
        '<div class="auth-form-container">',
        '  <p class="auth-hint">' + I18n.t("tam.one_account") + '</p>',
        '  <button type="button" class="btn btn-primary btn-block" id="authTamLoginBtn">' + I18n.t("tam.login") + '</button>',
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
      var tamBtn = document.getElementById("authTamLoginBtn");
      tamBtn.addEventListener("click", function () {
        tamBtn.disabled = true;
        tamBtn.textContent = I18n.t("tam.redirecting");
        auth.startLogin();
      });
    }

    dialog.showModal();
  }

  global.StudioAuthModal = {
    openAuthModal: openAuthModal
  };
})(window);
