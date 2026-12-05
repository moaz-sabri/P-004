/* global I18n */
/**
 * Studio Planner - Conflict Review & Resolution Dialog
 * Native <dialog> with the shared .app-dialog style.
 */
(function (global) {
  "use strict";

  var U = global.StudioUtils;

  function renderConflictCard(conflict) {
    var cId = conflict.conflict_id;
    var entityType = conflict.entity_type;
    var entityId = conflict.entity_id;
    var msg = conflict.message || I18n.t("conflict.001");
    var clientPayload = conflict.client_payload || {};
    var serverPayload = conflict.server_payload || {};

    var entityLabel = I18n.t("changelog.019");
    if (entityType === "item") entityLabel = I18n.t("conflict.002");
    else if (entityType === "project") entityLabel = I18n.t("changelog.021");
    else if (entityType === "client") entityLabel = I18n.t("changelog.022");

    var title = clientPayload.title || clientPayload.name || serverPayload.title || serverPayload.name || entityId;
    var clientDateStr = conflict.client_timestamp ? new Date(conflict.client_timestamp).toLocaleString(I18n.locale) : I18n.t("changelog.016");
    var serverStatusStr = serverPayload.is_deleted ? I18n.t("conflict.003") : I18n.t("conflict.004");

    return [
      '<div class="conflict-item-card" data-conflict-id="' + cId + '">',
      '  <div class="conflict-card-header">',
      '    <div class="conflict-badge">⚠️ ' + I18n.t("conflict.005") + ' ' + entityLabel + '</div>',
      '    <h4 class="conflict-item-title">' + U.escapeHtml(title) + '</h4>',
      '    <p class="conflict-msg-text">' + U.escapeHtml(msg) + '</p>',
      '  </div>',
      '  <div class="conflict-comparison-grid">',
      '    <div class="conflict-side client-side">',
      '      <div class="side-badge offline-badge">' + I18n.t("conflict.006") + ' (Offline)</div>',
      '      <div class="side-meta">' + I18n.t("conflict.007") + ' ' + clientDateStr + '</div>',
      '      <div class="side-data">',
      '        <div class="data-row"><strong>' + I18n.t("conflict.008") + '</strong> ' + U.escapeHtml(clientPayload.title || clientPayload.name || "—") + '</div>',
      (clientPayload.date ? '        <div class="data-row"><strong>' + I18n.t("conflict.009") + '</strong> ' + U.escapeHtml(clientPayload.date) + '</div>' : ''),
      (clientPayload.time ? '        <div class="data-row"><strong>' + I18n.t("notification.004") + '</strong> ' + U.escapeHtml(clientPayload.time) + '</div>' : ''),
      (clientPayload.done !== undefined ? '        <div class="data-row"><strong>' + I18n.t("auth.009") + '</strong> ' + (clientPayload.done ? I18n.t("clients.006") : I18n.t("conflict.010")) + '</div>' : ''),
      '      </div>',
      '    </div>',
      '    <div class="conflict-side server-side">',
      '      <div class="side-badge online-badge">' + I18n.t("conflict.011") + ' (Server)</div>',
      '      <div class="side-meta">' + I18n.t("auth.009") + ' ' + serverStatusStr + '</div>',
      '      <div class="side-data">',
      (serverPayload.is_deleted
        ? '        <div class="data-row" style="color:var(--color-late);">' + I18n.t("conflict.012") + '</div>'
        : '        <div class="data-row"><strong>' + I18n.t("conflict.008") + '</strong> ' + U.escapeHtml(serverPayload.title || serverPayload.name || "—") + '</div>' +
          (serverPayload.date ? '        <div class="data-row"><strong>' + I18n.t("conflict.009") + '</strong> ' + U.escapeHtml(serverPayload.date) + '</div>' : '') +
          (serverPayload.done !== undefined ? '        <div class="data-row"><strong>' + I18n.t("auth.009") + '</strong> ' + (serverPayload.done ? I18n.t("clients.006") : I18n.t("conflict.010")) + '</div>' : '')
      ),
      '      </div>',
      '    </div>',
      '  </div>',
      '  <div class="conflict-actions-bar">',
      '    <span class="actions-label">' + I18n.t("conflict.013") + '</span>',
      '    <button class="btn-resolve btn-keep-local" data-action="resolve-keep-local" data-conflict-id="' + cId + '" data-entity-type="' + entityType + '" data-entity-id="' + entityId + '">',
      '      <span>✓ ' + I18n.t("conflict.014") + '</span>',
      '    </button>',
      '    <button class="btn-resolve btn-keep-server" data-action="resolve-keep-server" data-conflict-id="' + cId + '" data-entity-type="' + entityType + '" data-entity-id="' + entityId + '">',
      '      <span>✓ ' + I18n.t("conflict.015") + '</span>',
      '    </button>',
      '    <button class="btn-resolve btn-keep-both" data-action="resolve-keep-both" data-conflict-id="' + cId + '" data-entity-type="' + entityType + '" data-entity-id="' + entityId + '">',
      '      <span>+ ' + I18n.t("conflict.016") + '</span>',
      '    </button>',
      '  </div>',
      '</div>'
    ].join("");
  }

  function renderConflictModalContent(conflicts) {
    if (!conflicts || conflicts.length === 0) {
      return [
        '<div class="empty-state" style="padding: 24px 0;">',
        '  <div style="font-size: 2rem; color: var(--color-success); margin-bottom: 8px;">✓</div>',
        '  <h4 style="font-size: 1.1rem; color: var(--ink-primary); margin-bottom: 4px;">' + I18n.t("conflict.017") + '</h4>',
        '  <p style="color: var(--ink-secondary); font-size: 0.9rem;">' + I18n.t("conflict.018") + '</p>',
        '</div>'
      ].join("");
    }

    return [
      '<div class="conflict-modal-body">',
      '  <div class="online-auth-notice" style="margin-bottom: 16px;">',
      '    <div class="online-auth-notice-text">',
      '      ' + I18n.t("conflict.019") + ' <strong>' + conflicts.length + '</strong> ' + I18n.t("conflict.020"),
      '    </div>',
      '  </div>',
      '  <div class="conflict-list-container">',
      conflicts.map(renderConflictCard).join(""),
      '  </div>',
      '</div>'
    ].join("");
  }

  function openConflictModal() {
    var sync = global.StudioSync;
    var conflicts = sync ? sync.conflicts : [];

    var existingDialog = document.getElementById("conflictDialog");
    if (existingDialog) {
      existingDialog.close();
      existingDialog.remove();
    }

    var dialogHtml = [
      '<dialog class="app-dialog dialog-large" id="conflictDialog" aria-labelledby="conflictDialogTitle">',
      '  <div class="modal-header">',
      '    <h3 id="conflictDialogTitle" style="display:flex; align-items:center; gap:8px;">',
      '      <span style="color:var(--color-late);">⚠️</span>',
      '      <span>' + I18n.t("conflict.021") + '</span>',
      '    </h3>',
      '    <button class="btn-icon" id="closeConflictDialogBtn" aria-label="' + I18n.t("events.030") + '">✕</button>',
      '  </div>',
      '  <div style="margin: 16px 0; max-height: 65vh; overflow-y: auto;" id="conflictDialogScrollArea">',
      renderConflictModalContent(conflicts),
      '  </div>',
      '  <div class="modal-actions">',
      '    <button type="button" class="btn btn-outline-secondary" id="cancelConflictDialogBtn">' + I18n.t("events.030") + '</button>',
      '  </div>',
      '</dialog>'
    ].join("");

    document.body.insertAdjacentHTML("beforeend", dialogHtml);
    var dialog = document.getElementById("conflictDialog");

    var closeDialog = function () {
      if (dialog) {
        dialog.close();
        dialog.remove();
      }
    };

    document.getElementById("closeConflictDialogBtn").addEventListener("click", closeDialog);
    document.getElementById("cancelConflictDialogBtn").addEventListener("click", closeDialog);
    dialog.addEventListener("click", function (e) {
      if (e.target === dialog) closeDialog();
    });

    dialog.addEventListener("click", function (e) {
      var btn = e.target.closest(".btn-resolve");
      if (!btn) return;

      var action = btn.dataset.action;
      var cId = parseInt(btn.dataset.conflictId, 10);
      var eType = btn.dataset.entityType;
      var eId = btn.dataset.entityId;

      var foundConflict = conflicts.find(function (c) { return c.conflict_id === cId; });
      var payload = foundConflict ? (foundConflict.client_payload || {}) : {};

      var resolution = "keep_server";
      if (action === "resolve-keep-local") resolution = "keep_local";
      else if (action === "resolve-keep-both") resolution = "keep_both";

      btn.disabled = true;
      btn.textContent = I18n.t("conflict.022");

      sync.resolveConflict(cId, resolution, eType, eId, payload)
        .then(function () {
          var card = btn.closest(".conflict-item-card");
          if (card) {
            card.style.opacity = "0.5";
            card.innerHTML = '<div class="conflict-resolved-msg">✓ ' + I18n.t("conflict.023") + ' (' + (resolution === "keep_local" ? I18n.t("conflict.024") : (resolution === "keep_both" ? I18n.t("conflict.025") : I18n.t("conflict.015"))) + ')</div>';
            setTimeout(function () {
              card.remove();
              if (sync.conflicts.length === 0) {
                closeDialog();
              }
            }, 700);
          }
        })
        .catch(function (err) {
          btn.disabled = false;
          btn.textContent = I18n.t("conflict.026");
          alert(err.message || I18n.t("sync.004"));
        });
    });

    dialog.showModal();
  }

  global.StudioConflictModal = {
    openConflictModal: openConflictModal,
    renderConflictModalContent: renderConflictModalContent
  };
})(window);
