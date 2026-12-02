/** Toasts and task, project and client dialogs */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var T = global.StudioTemplates;
  var ModalManager = global.StudioModalClass;

  var NEW_CLIENT = "__new__";

  /** Party list with an inline "new party" entry, so its details are typed only once. */
  function fillClientSelect(select, currentId) {
    var box = document.getElementById(select.id + "New");
    if (!box) {
      box = document.createElement("div");
      box.id = select.id + "New";
      box.className = "new-party-fields";
      box.innerHTML = '<input id="' + select.id + 'Name" class="form-control" placeholder="' + I18n.t("entities.001") + '" aria-label="' + I18n.t("entities.002") + '">' +
        '<input id="' + select.id + 'Phone" type="tel" class="form-control" placeholder="' + I18n.t("entities.003") + '" aria-label="' + I18n.t("entities.004") + '" dir="ltr">';
      select.parentNode.appendChild(box);
    }
    select.innerHTML = '<option value="">' + I18n.t("entities.005") + '</option>' +
      global.StudioStore.getClients().map(function (c) {
        return '<option value="' + c.id + '">' + U.escapeHtml(c.name) + '</option>';
      }).join("") +
      '<option value="' + NEW_CLIENT + '">+ ' + I18n.t("entities.006") + '</option>';
    select.value = currentId || "";
    var nameInput = document.getElementById(select.id + "Name");
    nameInput.value = "";
    document.getElementById(select.id + "Phone").value = "";
    var toggle = function () {
      var isNew = select.value === NEW_CLIENT;
      box.hidden = !isNew;
      nameInput.required = isNew;
    };
    select.addEventListener("change", toggle);
    select.onfocus = toggle;
    toggle();
  }

  /** "Share with family" box, shown only inside a space and only on your own rows. */
  function shareBox(form, id, row) {
    var box = document.getElementById(id);
    if (!box) {
      var group = document.createElement("div");
      group.className = "form-group";
      group.innerHTML = '<label><input type="checkbox" id="' + id + '"> ' + I18n.t("family.025") + '</label>';
      form.insertBefore(group, form.querySelector(".modal-actions"));
      box = group.querySelector("input");
    }
    box.checked = !!(row && row.shared);
    box.closest(".form-group").hidden = !global.StudioStore.getSpace() || !!(row && row.owner);
    return box;
  }

  /** Links into private data are only the creator's to change. */
  function lockOwnerFields(ids, row) {
    ids.forEach(function (id) {
      var field = document.getElementById(id);
      if (!field) return;
      field.disabled = !!(row && row.owner);
      if (field.disabled && document.getElementById(id + "New")) document.getElementById(id + "New").hidden = true;
    });
  }

  /** Returns the chosen party id, creating the party first when it is new. */
  function readClientSelect(selectId) {
    var select = document.getElementById(selectId);
    if (!select) return "";
    if (select.value !== NEW_CLIENT) return select.value;
    var created = global.StudioStore.addClient({
      name: document.getElementById(selectId + "Name").value,
      phone: document.getElementById(selectId + "Phone").value
    });
    return created ? created.id : "";
  }

  ModalManager.prototype.showToast = function (message, type, duration) {
    type = type || "info";
    duration = duration || 3200;

    var container = document.getElementById("toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "toast-container";
      document.body.appendChild(container);
    }

    var iconSvg = "";
    if (type === "success") {
      iconSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" style="flex-shrink:0;color:var(--color-success);"><polyline points="20 6 9 17 4 12"/></svg>';
    } else if (type === "error") {
      iconSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" style="flex-shrink:0;color:var(--color-late);"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>';
    } else {
      iconSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" style="flex-shrink:0;color:var(--color-info);"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>';
    }

    var toast = document.createElement("div");
    toast.className = "toast toast-" + type;
    toast.innerHTML = iconSvg + '<span>' + (U ? U.escapeHtml(message) : message) + '</span>';

    container.appendChild(toast);

    setTimeout(function () {
      toast.style.opacity = "0";
      toast.style.transform = "translateY(12px) scale(0.95)";
      setTimeout(function () {
        if (toast.parentNode) {
          toast.parentNode.removeChild(toast);
        }
      }, 250);
    }, duration);
  };

  ModalManager.prototype.openTaskModal = function (itemId, prefillProjectId, prefillKind, prefillClientId) {
    var S = global.StudioStore;
    this.editItemId = itemId || null;
    var item = itemId ? S.getItem(itemId) : null;
    if (item && !S.canEdit(item)) {
      this.showToast(I18n.t("entities.007"), "info");
      return;
    }
    var projects = S.getProjects();

    var dialog = document.getElementById("taskDialog");
    if (!dialog) return;

    var titleEl = document.getElementById("taskModalTitle");
    var projSelect = document.getElementById("taskProject");
    var kindSelect = document.getElementById("taskKind");

    if (titleEl) {
      titleEl.textContent = item ? I18n.t("entities.008") : I18n.t("entities.009");
    }

    if (projSelect) {
      projSelect.innerHTML = '<option value="">' + I18n.t("agenda.012") + '</option>' +
        projects.map(function (p) {
          return '<option value="' + p.id + '">' + U.escapeHtml(p.name) + '</option>';
        }).join("");
    }

    var clientSelect = document.getElementById("taskClient");
    if (clientSelect) fillClientSelect(clientSelect, item ? item.cid : prefillClientId);
    if (kindSelect) {
      var categories = S.getCategories ? S.getCategories() : [];
      var currentKind = item ? item.kind : (prefillKind || "general");
      var html = categories
        .filter(function (c) { return c.id !== "all"; })
        .map(function (c) {
          return '<option value="' + c.id + '"' + (c.id === currentKind ? ' selected' : '') + '>' + U.escapeHtml(c.label) + '</option>';
        }).join("");

      var hasCurrent = categories.some(function (c) { return c.id === currentKind; });
      if (!hasCurrent && currentKind && currentKind !== "all") {
        var meta = S.getCategoryMeta(currentKind);
        html = '<option value="' + currentKind + '" selected>' + U.escapeHtml(meta.label) + '</option>' + html;
      }
      kindSelect.innerHTML = html;
    }

    var titleInp = document.getElementById("taskTitle");
    var kindInp = document.getElementById("taskKind");
    var dateInp = document.getElementById("taskDate");
    var timeInp = document.getElementById("taskTime");
    var projectInp = document.getElementById("taskProject");

    if (titleInp) titleInp.value = item ? item.title : "";
    if (kindInp) kindInp.value = item ? item.kind : (prefillKind || "general");
    var typeInp = document.getElementById("taskType");
    var cancelledInp = document.getElementById("taskCancelled");
    if (dateInp) dateInp.value = item ? item.date : U.getTodayIso();
    if (typeInp) {
      typeInp.value = item && item.type ? item.type : "task";
      var days = String((item && item.days) || "").split(",");
      document.querySelectorAll("#taskDays input").forEach(function (box) { box.checked = days.indexOf(box.value) !== -1; });
      document.getElementById("taskEndTime").value = (item && item.end_time) || "";
      document.getElementById("taskUntil").value = (item && item.until_date) || "";
      var skipped = (item && item.skip) || [];
      document.getElementById("taskRestoreSkipped").checked = false;
      document.getElementById("taskSkippedCount").textContent = skipped.length;
      document.getElementById("taskAfter").innerHTML = '<option value="">' + I18n.t("entities.010") + '</option>' +
        S.getLinkCandidates(item ? item.id : "").map(function (c) {
          return '<option value="' + c.id + '">' + U.escapeHtml(c.title) + '</option>';
        }).join("");
      var previous = item && item.after_id ? S.getItem(item.after_id) : null;
      var afterInp = document.getElementById("taskAfter");
      // Keep an existing link even after the earlier item was completed.
      if (previous && !afterInp.querySelector('option[value="' + previous.id + '"]')) {
        afterInp.insertAdjacentHTML("beforeend", '<option value="' + previous.id + '">' + U.escapeHtml(previous.title) + '</option>');
      }
      afterInp.value = previous ? previous.id : "";
      // Only appointments may be saved without a date.
      var syncDateRule = function () {
        var optional = typeInp.value === "appointment";
        var shift = typeInp.value === "shift";
        dateInp.required = !optional;
        document.getElementById("taskDateLabel").textContent = shift ? I18n.t("entities.011") : I18n.t("entities.012");
        document.getElementById("taskShiftFields").hidden = !shift;
        document.getElementById("taskAfterGroup").hidden = shift;
        document.getElementById("taskSkippedGroup").hidden = !shift || !skipped.length;
        document.getElementById("taskCancelledGroup").hidden = !item || shift;
        document.getElementById("taskUntil").min = dateInp.value;
        document.getElementById("taskDateHint").hidden = !optional;
        // A time means nothing without a day.
        timeInp.disabled = !dateInp.value;
        if (timeInp.disabled) timeInp.value = "";
      };
      typeInp.onchange = syncDateRule;
      dateInp.oninput = syncDateRule;
      syncDateRule();
    }
    if (cancelledInp) {
      cancelledInp.checked = !!(item && item.cancelled);
    }
    if (timeInp) timeInp.value = item ? (item.time || "") : "";
    if (projectInp) projectInp.value = item ? (item.pid || "") : (prefillProjectId || "");

    // Picking a project also picks its client.
    if (projectInp && clientSelect) {
      var fillClient = function () {
        var picked = S.getProject(projectInp.value);
        if (picked && picked.cid) {
          clientSelect.value = picked.cid;
          clientSelect.dispatchEvent(new Event("change"));
        }
      };
      projectInp.onchange = fillClient;
      if (!item && !clientSelect.value) fillClient();
    }

    var share = shareBox(dialog.querySelector("form"), "taskShared", item);
    // A task inside a shared project is shared too, unless unchecked.
    if (projectInp) {
      var chooseProject = projectInp.onchange;
      var followProject = function () {
        var picked = S.getProject(projectInp.value);
        if (picked && picked.shared) share.checked = true;
      };
      projectInp.onchange = function () {
        if (chooseProject) chooseProject();
        followProject();
      };
      if (!item) followProject();
    }
    lockOwnerFields(["taskProject", "taskClient", "taskAfter"], item);

    dialog.showModal();
    if (titleInp) titleInp.focus();
  };

  ModalManager.prototype.saveTask = function () {
    var S = global.StudioStore;
    var titleInput = document.getElementById("taskTitle");
    var title = titleInput ? titleInput.value.trim() : "";

    if (!title) {
      this.showToast(I18n.t("entities.013"), "error");
      if (titleInput) titleInput.focus();
      return false;
    }

    var type = document.getElementById("taskType") ? document.getElementById("taskType").value : "task";
    var shift = type === "shift";
    var days = Array.prototype.map.call(document.querySelectorAll("#taskDays input:checked"), function (box) { return box.value; }).join(",");
    if (shift && !days) {
      this.showToast(I18n.t("entities.014"), "error");
      return false;
    }
    var current = this.editItemId ? S.getItem(this.editItemId) : null;
    var restore = document.getElementById("taskRestoreSkipped").checked;

    var payload = {
      days: shift ? days : "",
      end_time: shift ? document.getElementById("taskEndTime").value : "",
      until_date: shift ? document.getElementById("taskUntil").value : "",
      skip: shift && current && !restore ? current.skip || [] : [],
      after_id: shift ? "" : document.getElementById("taskAfter").value,
      title: title,
      type: type,
      cancelled: !!(this.editItemId && document.getElementById("taskCancelled") && document.getElementById("taskCancelled").checked),
      kind: document.getElementById("taskKind") ? document.getElementById("taskKind").value : "general",
      date: document.getElementById("taskDate") && document.getElementById("taskDate").value ? document.getElementById("taskDate").value : (type === "appointment" ? "" : U.getTodayIso()),
      time: document.getElementById("taskTime") ? document.getElementById("taskTime").value : "",
      pid: document.getElementById("taskProject") ? document.getElementById("taskProject").value : "",
      cid: readClientSelect("taskClient"),
      shared: !!(document.getElementById("taskShared") && document.getElementById("taskShared").checked)
    };

    if (this.editItemId) {
      S.updateItem(this.editItemId, payload);
      this.showToast(I18n.t("entities.015"), "success");
    } else {
      S.addItem(payload);
      if (global.StudioNotifications) global.StudioNotifications.playChime();
      this.showToast(I18n.t("entities.016"), "success");
    }

    var dialog = document.getElementById("taskDialog");
    if (dialog) dialog.close();
    return true;
  };

  ModalManager.prototype.openProjectModal = function (projectId) {
    var S = global.StudioStore;
    var dialog = document.getElementById("projectDialog");
    if (!dialog) return;
    this.editProjectId = projectId || null;
    var project = projectId ? S.getProject(projectId) : null;
    if (project && !S.canEdit(project)) {
      this.showToast(I18n.t("entities.017"), "info");
      return;
    }

    var nameInput = document.getElementById("projectName");
    var clientSelect = document.getElementById("projectClientSelect");
    var dueInput = document.getElementById("projectDue");

    if (nameInput) nameInput.value = project ? (project.name || "") : "";
    if (clientSelect) fillClientSelect(clientSelect, project ? project.cid : "");
    if (dueInput) dueInput.value = project ? (project.due || "") : "";

    var title = dialog.querySelector("h3");
    if (title) title.textContent = project ? I18n.t("agenda.008") : I18n.t("entities.018");
    var submit = dialog.querySelector('button[type="submit"]');
    if (submit) submit.textContent = project ? I18n.t("entities.019") : I18n.t("entities.020");

    shareBox(dialog.querySelector("form"), "projectShared", project);
    lockOwnerFields(["projectClientSelect"], project);

    dialog.showModal();
    if (nameInput) nameInput.focus();
  };

  ModalManager.prototype.saveProject = function () {
    var S = global.StudioStore;
    var nameInput = document.getElementById("projectName");
    var name = nameInput ? nameInput.value.trim() : "";

    if (!name) {
      this.showToast(I18n.t("entities.021"), "error");
      if (nameInput) nameInput.focus();
      return false;
    }

    var cid = readClientSelect("projectClientSelect");

    var due = document.getElementById("projectDue") ? document.getElementById("projectDue").value : "";

    var shared = !!(document.getElementById("projectShared") && document.getElementById("projectShared").checked);

    if (this.editProjectId) {
      S.updateProject(this.editProjectId, { name: name, cid: cid, due: due, shared: shared });
      this.showToast(I18n.t("entities.022") + ' "' + name + '" ' + I18n.t("categories.022"), "success");
    } else {
      S.addProject({ name: name, cid: cid, due: due, shared: shared });
      this.showToast(I18n.t("entities.023") + ' "' + name + '" ' + I18n.t("categories.022"), "success");
    }
    if (global.StudioNotifications) global.StudioNotifications.playChime();
    this.editProjectId = null;

    var dialog = document.getElementById("projectDialog");
    if (dialog) dialog.close();
    return true;
  };

  ModalManager.prototype.openClientModal = function (clientId) {
    var S = global.StudioStore;
    var dialog = document.getElementById("clientDialog");
    if (!dialog) return;
    this.editingClientId = clientId || null;
    var client = clientId ? S.getClient(clientId) : null;

    var titleEl = document.getElementById("clientModalTitle");
    if (titleEl) titleEl.textContent = client ? I18n.t("entities.024") : I18n.t("clients.021");

    var nameInp = document.getElementById("clientName");
    var phoneInp = document.getElementById("clientPhone");
    var emailInp = document.getElementById("clientEmail");

    if (nameInp) nameInp.value = client ? (client.name || "") : "";
    if (phoneInp) phoneInp.value = client ? (client.phone || "") : "";
    if (emailInp) emailInp.value = client ? (client.email || "") : "";

    dialog.showModal();
    if (nameInp) nameInp.focus();
  };

  ModalManager.prototype.saveClient = function () {
    var S = global.StudioStore;
    var nameInp = document.getElementById("clientName");
    var name = nameInp ? nameInp.value.trim() : "";
    if (!name) {
      this.showToast(I18n.t("entities.025"), "error");
      if (nameInp) nameInp.focus();
      return false;
    }

    var payload = {
      name: name,
      phone: document.getElementById("clientPhone") ? document.getElementById("clientPhone").value.trim() : "",
      email: document.getElementById("clientEmail") ? document.getElementById("clientEmail").value.trim() : ""
    };

    if (this.editingClientId) {
      S.updateClient(this.editingClientId, payload);
      this.showToast(I18n.t("entities.026") + ' "' + name + '" ' + I18n.t("categories.022"), "success");
    } else {
      S.addClient(payload);
      if (global.StudioNotifications) global.StudioNotifications.playChime();
      this.showToast(I18n.t("entities.027") + ' "' + name + '" ' + I18n.t("categories.022"), "success");
    }

    var dialog = document.getElementById("clientDialog");
    if (dialog) dialog.close();
    this.editingClientId = null;
    return true;
  };

  ModalManager.prototype.openClientDetail = function (clientId) {
    var S = global.StudioStore;
    var T = global.StudioTemplates;
    var client = S.getClient(clientId);
    if (!client) return;
    var dialog = document.getElementById("clientDetailDialog");
    if (!dialog) return;

    var tasks = S.getItemsForClient(client);
    var projects = S.getProjectsForClient(client);
    var notes = Array.isArray(client.notes) ? client.notes : [];

    var content = document.getElementById("clientDetailContent");
    if (!content) return;

    var html = [];
    html.push('<div class="modal-header">');
    html.push('  <h3>' + I18n.t("entities.028") + ' ' + U.escapeHtml(client.name) + '</h3>');
    html.push('  <button class="btn-icon" data-dialog-close aria-label="' + I18n.t("events.030") + '">✕</button>');
    html.push('</div>');

    html.push('<div style="margin-bottom:14px; color:var(--ink-secondary); font-size:0.9rem;">');
    if (client.phone) html.push('  <div>📞 <span dir="ltr">' + U.escapeHtml(client.phone) + '</span></div>');
    if (client.email) html.push('  <div>✉️ ' + U.escapeHtml(client.email) + '</div>');
    html.push('  <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap;">');
    html.push('    <button class="btn btn-sm" onclick="StudioModalView.openClientModal(\'' + client.id + '\')">' + I18n.t("entities.029") + '</button>');
    html.push('    <button class="btn btn-secondary btn-sm" onclick="StudioModalView.openTaskModal(null,null,null,\'' + client.id + '\')">+ ' + I18n.t("entities.030") + '</button>');
    html.push('  </div>');
    html.push('</div>');

    // Projects
    html.push('<h4 style="margin:12px 0 6px; color:var(--ink-primary);">' + I18n.t("entities.031") + ' (' + projects.length + ')</h4>');
    if (projects.length === 0) {
      html.push('<p style="color:var(--ink-muted); font-size:0.86rem;">' + I18n.t("entities.032") + '</p>');
    } else {
      html.push('<div style="display:flex; flex-direction:column; gap:6px; margin-bottom:14px;">');
      for (var p = 0; p < projects.length; p++) {
        var pr = projects[p];
        html.push('  <div style="padding:8px 10px; background:var(--bg-app); border-radius:var(--radius-sm); display:flex; justify-content:space-between; align-items:center;">');
        html.push('    <span style="font-weight:600;">' + U.escapeHtml(pr.name) + '</span>');
        var projectPhases = S.getProjectPhases ? S.getProjectPhases() : (T.PHASES || []);
        var projectPhase = projectPhases.filter(function (phase) { return Number(phase.id) === Number(pr.phase); })[0];
        html.push('    <span class="tag tag-task">' + U.escapeHtml(projectPhase ? projectPhase.label : "") + '</span>');
        html.push('  </div>');
      }
      html.push('</div>');
    }

    // Tasks
    html.push('<h4 style="margin:12px 0 6px; color:var(--ink-primary);">' + I18n.t("entities.033") + ' (' + tasks.length + ')</h4>');
    if (tasks.length === 0) {
      html.push('<p style="color:var(--ink-muted); font-size:0.86rem;">' + I18n.t("entities.034") + '</p>');
    } else {
      html.push('<div style="display:flex; flex-direction:column; gap:6px; margin-bottom:14px; max-height:200px; overflow-y:auto;">');
      for (var t = 0; t < tasks.length; t++) {
        var it = tasks[t];
        html.push('  <div style="padding:8px 10px; background:var(--bg-app); border-radius:var(--radius-sm); display:flex; justify-content:space-between; align-items:center; font-size:0.86rem;">');
        html.push('    <span style="' + (it.done ? "text-decoration:line-through; color:var(--ink-muted);" : "") + '">' + U.escapeHtml(it.title) + '</span>');
        html.push('    <span style="color:var(--ink-muted);">' + (it.cancelled ? I18n.t("agenda.013") : it.type === "shift" ? I18n.t("entities.035") : it.date || I18n.t("agenda.014")) + '</span>');
        html.push('  </div>');
      }
      html.push('</div>');
    }

    // Notes
    html.push('<h4 style="margin:12px 0 6px; color:var(--ink-primary);">' + I18n.t("entities.036") + ' (' + notes.length + ')</h4>');
    html.push('<div style="display:flex; gap:8px; margin-bottom:10px;">');
    html.push('  <textarea id="clientNoteInput" class="form-control" placeholder="' + I18n.t("entities.037") + '" style="min-height:60px;"></textarea>');
    html.push('  <button class="btn btn-sm" style="align-self:flex-end;" onclick="StudioModalView.saveClientNote(\'' + client.id + '\')">' + I18n.t("agenda.027") + '</button>');
    html.push('</div>');
    if (notes.length === 0) {
      html.push('<p style="color:var(--ink-muted); font-size:0.86rem;">' + I18n.t("entities.038") + '</p>');
    } else {
      html.push('<div style="display:flex; flex-direction:column; gap:6px; max-height:180px; overflow-y:auto;">');
      for (var n = 0; n < notes.length; n++) {
        var note = notes[n];
        var dateStr = note.date ? new Date(note.date).toLocaleDateString(I18n.locale) : "";
        html.push('  <div style="padding:10px; background:var(--bg-app); border-radius:var(--radius-sm); border-inline-start:3px solid var(--accent-primary);">');
        html.push('    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">');
        html.push('      <span style="font-size:0.75rem; color:var(--ink-muted);">' + U.escapeHtml(dateStr) + '</span>');
        html.push('      <button class="task-action-btn btn-delete" onclick="StudioModalView.deleteClientNoteConfirm(\'' + client.id + '\',\'' + note.id + '\')" title="' + I18n.t("agenda.010") + '">✕</button>');
        html.push('    </div>');
        html.push('    <div style="white-space:pre-wrap; font-size:0.9rem;">' + U.escapeHtml(note.text) + '</div>');
        html.push('  </div>');
      }
      html.push('</div>');
    }

    content.innerHTML = html.join("");
    dialog.showModal();
  };

  ModalManager.prototype.openProjectDetail = function (projectId) {
    var S = global.StudioStore;
    var project = S.getProject(projectId);
    if (!project) return;
    var dialog = document.getElementById("projectDetailDialog");
    if (!dialog) {
      dialog = document.createElement("dialog");
      dialog.id = "projectDetailDialog";
      dialog.style.width = "min(680px, calc(100vw - 28px))";
      dialog.innerHTML = '<div id="projectDetailContent"></div>';
      document.body.appendChild(dialog);
    }
    var tasks = S.getItems().filter(function (item) { return String(item.pid || "") === String(project.id); });
    var content = document.getElementById("projectDetailContent");
    var html = ['<div class="modal-header"><h3>' + I18n.t("entities.039") + ' ' + U.escapeHtml(project.name) + '</h3><button class="btn-icon" data-dialog-close aria-label="' + I18n.t("events.030") + '">✕</button></div>'];
    html.push('<div style="margin-bottom:14px;color:var(--ink-secondary);font-size:0.9rem;">');
    html.push('<div>' + I18n.t("entities.040") + ' ' + U.escapeHtml(S.getClientName(project.cid) || I18n.t("clients.011")) + '</div>');
    if (project.due) html.push('<div>' + I18n.t("entities.041") + ' ' + U.escapeHtml(project.due) + '</div>');
    html.push('<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;"><button class="btn btn-sm" onclick="StudioModalView.openProjectModal(\'' + project.id + '\')">' + I18n.t("agenda.008") + '</button><button class="btn btn-secondary btn-sm" onclick="StudioModalView.openTaskModal(null,\'' + project.id + '\')">+ ' + I18n.t("entities.030") + '</button></div></div>');
    html.push('<h4 style="margin:12px 0 6px;color:var(--ink-primary);">' + I18n.t("clients.012") + ' (' + tasks.length + ')</h4>');
    if (!tasks.length) html.push('<p style="color:var(--ink-muted);font-size:0.86rem;">' + I18n.t("entities.042") + '</p>');
    else {
      html.push('<div style="display:flex;flex-direction:column;gap:6px;max-height:300px;overflow-y:auto;">');
      tasks.forEach(function (item) { html.push('<div style="padding:9px 10px;background:var(--bg-app);border-radius:var(--radius-sm);display:flex;justify-content:space-between;gap:10px;"><span style="' + (item.done ? 'text-decoration:line-through;color:var(--ink-muted);' : '') + '">' + U.escapeHtml(item.title) + '</span><span style="color:var(--ink-muted);white-space:nowrap;">' + U.escapeHtml(item.date || '') + '</span></div>'); });
      html.push('</div>');
    }
    content.innerHTML = html.join("");
    dialog.showModal();
  };

  ModalManager.prototype.saveClientNote = function (clientId) {
    var S = global.StudioStore;
    var inp = document.getElementById("clientNoteInput");
    var text = inp ? inp.value.trim() : "";
    if (!text) {
      this.showToast(I18n.t("entities.043"), "error");
      return;
    }
    S.addClientNote(clientId, text);
    if (inp) inp.value = "";
    this.showToast(I18n.t("entities.044"), "success");
    this.openClientDetail(clientId);
  };

  ModalManager.prototype.deleteClientNoteConfirm = function (clientId, noteId) {
    var self = this;
    var S = global.StudioStore;
    this.openConfirmModal({
      title: I18n.t("entities.045"),
      message: I18n.t("entities.046"),
      onConfirm: function () {
        S.deleteClientNote(clientId, noteId);
        self.showToast(I18n.t("entities.047"), "info");
        self.openClientDetail(clientId);
      }
    });
  };
})(window);
