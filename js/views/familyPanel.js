/** Family space card on the settings page */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var ROLES = { owner: I18n.t("family.001"), member: I18n.t("family.002"), viewer: I18n.t("family.003") };

  function request(body) {
    var Auth = global.StudioAuth;
    var options = {
      method: body ? "POST" : "GET",
      headers: { "Authorization": "Bearer " + Auth.getToken() },
      credentials: "include"
    };
    if (body) {
      options.headers["Content-Type"] = "application/json";
      options.headers["X-CSRF-Token"] = Auth.getCsrfToken ? Auth.getCsrfToken() : "";
      options.body = JSON.stringify(body);
    }
    return U.safeFetchJson("/api/space", options).then(function (data) {
      if (!data || !data.success) throw new Error((data && data.error) || I18n.t("family.004"));
      return data.space;
    });
  }

  function button(action, label, extra) {
    return '<button type="button" class="btn btn-secondary btn-sm" data-family="' + action + '"' + (extra || "") + '>' + label + '</button>';
  }

  function memberRow(member, isOwner) {
    var manage = isOwner && member.role !== "owner";
    var role = manage
      ? '<select class="form-control family-role" data-id="' + member.id + '" aria-label="' + I18n.t("family.005") + '">' +
        ["member", "viewer"].map(function (key) {
          return '<option value="' + key + '"' + (member.role === key ? " selected" : "") + '>' + ROLES[key] + '</option>';
        }).join("") + '</select>' + button("remove", I18n.t("family.006"), ' data-id="' + member.id + '"')
      : '<span class="tag">' + ROLES[member.role] + '</span>';
    return '<div class="family-member"><strong>' + U.escapeHtml(member.name) + '</strong><span>' + role + '</span></div>';
  }

  function markup(space) {
    if (!space) {
      return '<div class="family-form"><input class="form-control" id="familyName" maxlength="100" placeholder="' + I18n.t("family.007") + '">' +
        button("create", I18n.t("family.008")) + '</div>' +
        '<div class="family-form"><input class="form-control" id="familyCode" maxlength="16" placeholder="' + I18n.t("family.009") + '" dir="ltr">' +
        button("join", I18n.t("family.010")) + '</div>';
    }
    var isOwner = space.role === "owner";
    return '<div class="setting-status-box"><div>' + I18n.t("family.011") + ' <strong>' + U.escapeHtml(space.name) + '</strong></div>' +
      (isOwner ? '<div>' + I18n.t("family.012") + ' <strong dir="ltr" id="familyInvite">' + U.escapeHtml(space.invite_code) + '</strong></div>' : "") +
      '</div>' +
      space.members.map(function (m) { return memberRow(m, isOwner); }).join("") +
      '<div class="setting-action-row">' +
      (isOwner ? button("copy", I18n.t("family.013")) + button("new_code", I18n.t("family.014")) : "") +
      button("leave", isOwner ? I18n.t("family.015") : I18n.t("family.016")) + '</div>';
  }

  function toast(message, type) {
    global.StudioModalView.showToast(message, type);
  }

  function show(card, space) {
    card.querySelector(".family-body").innerHTML = markup(space);
  }

  function send(card, body) {
    request(body).then(function (space) {
      show(card, space);
      // Fetch (or drop) what the others share.
      return global.StudioSync.sync();
    }).catch(function (error) { toast(error.message, "error"); });
  }

  function onClick(card, target) {
    var action = target.dataset.family;
    if (action === "create" || action === "join") {
      var value = document.getElementById(action === "create" ? "familyName" : "familyCode").value.trim();
      if (!value) return toast(action === "create" ? I18n.t("family.017") : I18n.t("family.018"), "error");
      return send(card, action === "create" ? { action: action, name: value } : { action: action, code: value });
    }
    if (action === "copy") {
      var code = document.getElementById("familyInvite").textContent;
      var manual = function () { toast(I18n.t("family.019"), "info"); };
      // The clipboard API exists only on HTTPS and localhost.
      if (!navigator.clipboard) return manual();
      return navigator.clipboard.writeText(code).then(function () { toast(I18n.t("family.020"), "success"); }, manual);
    }
    if (action === "new_code") return send(card, { action: action });
    global.StudioModalView.openConfirmModal({
      title: target.textContent,
      message: action === "remove"
        ? I18n.t("family.021")
        : I18n.t("family.022"),
      onConfirm: function () {
        send(card, action === "remove" ? { action: action, user_id: Number(target.dataset.id) } : { action: action });
      }
    });
  }

  function createCard(grid) {
    var card = document.createElement("section");
    card.id = "familyCard";
    card.className = "setting-card";
    card.innerHTML = '<h3 class="setting-card-title">' + I18n.t("family.023") + '</h3>' +
      '<p class="setting-card-desc">' + I18n.t("family.024") + ' "' + I18n.t("family.025") + '" ' + I18n.t("family.026") + '</p><div class="family-body"></div>';
    grid.insertBefore(card, grid.children[2] || null);
    card.addEventListener("click", function (e) {
      var target = e.target.closest("[data-family]");
      if (target) onClick(card, target);
    });
    card.addEventListener("change", function (e) {
      if (e.target.classList.contains("family-role")) {
        send(card, { action: "set_role", user_id: Number(e.target.dataset.id), role: e.target.value });
      }
    });
    return card;
  }

  function render(user) {
    var grid = document.querySelector(".settings-grid");
    if (!grid) return;
    var card = document.getElementById("familyCard") || createCard(grid);
    var body = card.querySelector(".family-body");
    if (!user) {
      body.innerHTML = '<div class="setting-status-box">' + I18n.t("family.027") + '</div>';
      return;
    }
    request().then(function (space) { show(card, space); }).catch(function () {
      body.innerHTML = '<div class="setting-status-box">' + I18n.t("family.028") + '</div>';
    });
  }

  global.StudioFamilyPanel = { render: render };
})(window);
