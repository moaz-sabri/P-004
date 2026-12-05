/* global I18n */
/** Confirm, notification and backup dialogs */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var ModalManager = global.StudioModalClass;

  ModalManager.prototype.openConfirmModal = function (params) {
    var dialog = document.getElementById("confirmDialog");
    if (!dialog) {
      if (confirm(params.message || I18n.t("system.001"))) {
        if (params.onConfirm) params.onConfirm();
      }
      return;
    }

    var titleEl = document.getElementById("confirmTitle");
    var msgEl = document.getElementById("confirmMessage");
    var btnEl = document.getElementById("confirmActionBtn");

    if (titleEl) titleEl.textContent = params.title || I18n.t("system.002");
    if (msgEl) msgEl.textContent = params.message || I18n.t("system.003");
    if (btnEl) btnEl.textContent = params.confirmText || I18n.t("system.004");

    this.confirmCallback = params.onConfirm;
    dialog.showModal();
  };

  ModalManager.prototype.executeConfirm = function () {
    if (typeof this.confirmCallback === "function") {
      this.confirmCallback();
      this.confirmCallback = null;
    }
    var dialog = document.getElementById("confirmDialog");
    if (dialog) dialog.close();
  };

  ModalManager.prototype.openNotificationModal = function () {
    var dialog = document.getElementById("notificationDialog");
    if (!dialog) return;

    var statusText = document.getElementById("notifStatusText");
    var permBtn = document.getElementById("requestPermBtn");
    var listContainer = document.getElementById("notifTasksList");
    var N = global.StudioNotifications;
    var S = global.StudioStore;

    if (N) {
      var permission = N.getPermission();
      if (permission === "granted") {
        if (statusText) statusText.innerHTML = '<span style="color:var(--color-success); font-weight:600;">✓ ' + I18n.t("system.005") + '</span>';
        if (permBtn) permBtn.style.display = "none";
      } else if (permission === "denied") {
        if (statusText) statusText.innerHTML = '<span style="color:var(--color-late); font-weight:600;">✕ ' + I18n.t("system.006") + '</span>';
        if (permBtn) permBtn.style.display = "none";
      } else {
        if (statusText) statusText.innerHTML = '<span style="color:var(--ink-secondary);">' + I18n.t("system.007") + '</span>';
        if (permBtn) permBtn.style.display = "inline-flex";
      }
    }

    if (listContainer && S) {
      var today = U.getTodayIso();
      var urgentItems = S.getUrgentItems();

      if (urgentItems.length === 0) {
        listContainer.innerHTML = '<p style="color:var(--ink-muted); font-size:0.88rem; text-align:center; padding:12px;">' + I18n.t("system.008") + '</p>';
      } else {
        listContainer.innerHTML = urgentItems.map(function (item) {
          var isLate = item.date < today;
          var timeStr = item.time ? I18n.t("system.009") + " " + item.time : (isLate ? I18n.t("agenda.036") : I18n.t("utils.001"));
          return [
            '<div style="display:flex; justify-content:space-between; align-items:center; padding:8px 10px; border-radius:var(--radius-sm); background:var(--bg-app); margin-bottom:6px; font-size:0.86rem;">',
            '  <div>',
            '    <b style="color:var(--ink-primary);">' + U.escapeHtml(item.title) + '</b>',
            '    <div style="color:var(--ink-muted); font-size:0.78rem;">' + (item.cid && S.getClientName(item.cid) ? U.escapeHtml(S.getClientName(item.cid)) + " · " : "") + timeStr + '</div>',
            '  </div>',
            '  <span class="tag ' + (isLate ? "tag-late" : "tag-appt") + '">' + (isLate ? I18n.t("agenda.036") : I18n.t("utils.001")) + '</span>',
            '</div>'
          ].join("");
        }).join("");
      }
    }

    dialog.showModal();
  };

  ModalManager.prototype.openBackupModal = function () {
    var dialog = document.getElementById("backupDialog");
    if (dialog) dialog.showModal();
  };

  ModalManager.prototype.exportDataToFile = function () {
    var S = global.StudioStore;
    var data = S.exportData();
    var today = U.getTodayIso();
    U.downloadJsonFile("studio-planner-backup-" + today + ".json", data);
    this.showToast(I18n.t("system.010"), "success");
  };

  ModalManager.prototype.importDataFromFile = function (file) {
    if (!file) return;
    var self = this;
    var reader = new FileReader();
    reader.onload = function (e) {
      var result = global.StudioStore.importData(e.target.result);
      if (result.success) {
        self.showToast(I18n.t("system.011"), "success");
        var dialog = document.getElementById("backupDialog");
        if (dialog) dialog.close();
      } else {
        self.showToast(I18n.t("system.012") + " " + result.error, "error");
      }
    };
    reader.readAsText(file);
  };
})(window);
