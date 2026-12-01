/** Toasts and task, project and client dialogs */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var T = global.StudioTemplates;
  var ModalManager = global.StudioModalClass;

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
    var projects = S.getProjects();

    var dialog = document.getElementById("taskDialog");
    if (!dialog) return;

    var titleEl = document.getElementById("taskModalTitle");
    var projSelect = document.getElementById("taskProject");
    var kindSelect = document.getElementById("taskKind");

    if (titleEl) {
      titleEl.textContent = item ? "تعديل المهمة أو الموعد" : "مهمة أو موعد جديد";
    }

    if (projSelect) {
      projSelect.innerHTML = '<option value="">بدون مشروع</option>' +
        projects.map(function (p) {
          return '<option value="' + p.id + '">' + U.escapeHtml(p.name) + '</option>';
        }).join("");
    }

    var clientSelect = document.getElementById("taskClient");
    if (clientSelect && S.getClients) {
      var currentClient = item ? (item.cid || "") : (prefillClientId || "");


      var clients = S.getClients();
      clientSelect.innerHTML = '<option value="">بدون عميل</option>' +
        clients.map(function (c) {
          return '<option value="' + c.id + '"' + (c.id === currentClient ? ' selected' : '') + '>' + U.escapeHtml(c.name) + '</option>';
        }).join("");
      if (currentClient) clientSelect.value = currentClient;
    }
    if (kindSelect) {
      var categories = S.getCategories ? S.getCategories() : [];
      var currentKind = item ? item.kind : (prefillKind || "task");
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
    var whoInp = document.getElementById("taskWho");
    var phoneInp = document.getElementById("taskPhone");
    var projectInp = document.getElementById("taskProject");

    if (titleInp) titleInp.value = item ? item.title : "";
    if (kindInp) kindInp.value = item ? item.kind : (prefillKind || "task");
    var typeInp = document.getElementById("taskType");
    var cancelledInp = document.getElementById("taskCancelled");
    if (dateInp) dateInp.value = item ? item.date : U.getTodayIso();
    if (typeInp) {
      typeInp.value = item && item.type === "appointment" ? "appointment" : "task";
      // Only appointments may be saved without a date.
      var syncDateRule = function () {
        var optional = typeInp.value === "appointment";
        dateInp.required = !optional;
        document.getElementById("taskDateHint").hidden = !optional;
      };
      typeInp.onchange = syncDateRule;
      syncDateRule();
    }
    if (cancelledInp) {
      cancelledInp.checked = !!(item && item.cancelled);
      document.getElementById("taskCancelledGroup").hidden = !item;
    }
    if (timeInp) timeInp.value = item ? (item.time || "") : "";
    if (whoInp) whoInp.value = item ? (item.who || "") : "";
    if (phoneInp) phoneInp.value = item ? (item.phone || "") : "";
    if (projectInp) projectInp.value = item ? (item.pid || "") : (prefillProjectId || "");

    if (!item && prefillClientId && global.StudioStore) {
      var pc = global.StudioStore.getClient(prefillClientId);
      if (pc) {
        if (whoInp && !whoInp.value) whoInp.value = pc.name || "";
        if (phoneInp && !phoneInp.value) phoneInp.value = pc.phone || "";
      }
    }

    // Picking a project also picks its client.
    if (projectInp && clientSelect) {
      var fillClient = function () {
        var picked = S.getProject(projectInp.value);
        if (picked && picked.cid) clientSelect.value = picked.cid;
      };
      projectInp.onchange = fillClient;
      if (!item && !clientSelect.value) fillClient();
    }

    dialog.showModal();
    if (titleInp) titleInp.focus();
  };

  ModalManager.prototype.saveTask = function () {
    var S = global.StudioStore;
    var titleInput = document.getElementById("taskTitle");
    var title = titleInput ? titleInput.value.trim() : "";

    if (!title) {
      this.showToast("يرجى كتابة عنوان للمهمة أو الموعد", "error");
      if (titleInput) titleInput.focus();
      return false;
    }

    var type = document.getElementById("taskType") ? document.getElementById("taskType").value : "task";
    var payload = {
      title: title,
      type: type,
      cancelled: !!(this.editItemId && document.getElementById("taskCancelled") && document.getElementById("taskCancelled").checked),
      kind: document.getElementById("taskKind") ? document.getElementById("taskKind").value : "task",
      date: document.getElementById("taskDate") && document.getElementById("taskDate").value ? document.getElementById("taskDate").value : (type === "appointment" ? "" : U.getTodayIso()),
      time: document.getElementById("taskTime") ? document.getElementById("taskTime").value : "",
      pid: document.getElementById("taskProject") ? document.getElementById("taskProject").value : "",
      cid: document.getElementById("taskClient") ? document.getElementById("taskClient").value : "",
      who: document.getElementById("taskWho") ? document.getElementById("taskWho").value.trim() : "",
      phone: document.getElementById("taskPhone") ? document.getElementById("taskPhone").value.trim() : ""
    };

    if (this.editItemId) {
      S.updateItem(this.editItemId, payload);
      this.showToast("تم تحديث المهمة بنجاح", "success");
    } else {
      S.addItem(payload);
      if (global.StudioNotifications) global.StudioNotifications.playChime();
      this.showToast("تمت إضافة المهمة بنجاح", "success");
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

    var nameInput = document.getElementById("projectName");
    var clientSelect = document.getElementById("projectClientSelect");
    var dueInput = document.getElementById("projectDue");

    if (nameInput) nameInput.value = project ? (project.name || "") : "";
    if (clientSelect && global.StudioStore && global.StudioStore.getClients) {
      clientSelect.innerHTML = '<option value="">بدون عميل</option>' +
        global.StudioStore.getClients().map(function (c) {
          return '<option value="' + c.id + '">' + U.escapeHtml(c.name) + '</option>';
        }).join("");
      clientSelect.value = project ? (project.cid || "") : "";
    }
    if (dueInput) dueInput.value = project ? (project.due || "") : "";

    var title = dialog.querySelector("h3");
    if (title) title.textContent = project ? "تعديل المشروع" : "مشروع جديد";
    var submit = dialog.querySelector('button[type="submit"]');
    if (submit) submit.textContent = project ? "حفظ التعديلات" : "إنشاء المشروع";

    dialog.showModal();
    if (nameInput) nameInput.focus();
  };

  ModalManager.prototype.saveProject = function () {
    var S = global.StudioStore;
    var nameInput = document.getElementById("projectName");
    var name = nameInput ? nameInput.value.trim() : "";

    if (!name) {
      this.showToast("يرجى إدخال اسم المشروع", "error");
      if (nameInput) nameInput.focus();
      return false;
    }

    var clientSelect = document.getElementById("projectClientSelect");
    var cid = clientSelect ? (clientSelect.value || "") : "";
    var client = "";
    if (cid) {
      var c = S.getClient(cid);
      if (c) client = c.name;
    }

    var due = document.getElementById("projectDue") ? document.getElementById("projectDue").value : "";

    if (this.editProjectId) {
      S.updateProject(this.editProjectId, { name: name, client: client, cid: cid, due: due });
      this.showToast('تم تحديث مشروع "' + name + '" بنجاح', "success");
    } else {
      S.addProject({ name: name, client: client, cid: cid, due: due });
      this.showToast('تم إنشاء مشروع "' + name + '" بنجاح', "success");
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
    if (titleEl) titleEl.textContent = client ? "تعديل بيانات الجهة" : "إضافة جهة جديدة";

    var nameInp = document.getElementById("clientName");
    var phoneInp = document.getElementById("clientPhone");
    var emailInp = document.getElementById("clientEmail");
    var companyInp = document.getElementById("clientCompany");

    if (nameInp) nameInp.value = client ? (client.name || "") : "";
    if (phoneInp) phoneInp.value = client ? (client.phone || "") : "";
    if (emailInp) emailInp.value = client ? (client.email || "") : "";
    if (companyInp) companyInp.value = client ? (client.company || "") : "";

    dialog.showModal();
    if (nameInp) nameInp.focus();
  };

  ModalManager.prototype.saveClient = function () {
    var S = global.StudioStore;
    var nameInp = document.getElementById("clientName");
    var name = nameInp ? nameInp.value.trim() : "";
    if (!name) {
      this.showToast("يرجى إدخال اسم الجهة", "error");
      if (nameInp) nameInp.focus();
      return false;
    }

    var payload = {
      name: name,
      phone: document.getElementById("clientPhone") ? document.getElementById("clientPhone").value.trim() : "",
      email: document.getElementById("clientEmail") ? document.getElementById("clientEmail").value.trim() : "",
      company: document.getElementById("clientCompany") ? document.getElementById("clientCompany").value.trim() : ""
    };

    if (this.editingClientId) {
      S.updateClient(this.editingClientId, payload);
      this.showToast('تم تحديث بيانات "' + name + '" بنجاح', "success");
    } else {
      S.addClient(payload);
      if (global.StudioNotifications) global.StudioNotifications.playChime();
      this.showToast('تم إضافة الجهة "' + name + '" بنجاح', "success");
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
    html.push('  <h3>ملف الجهة: ' + U.escapeHtml(client.name) + '</h3>');
    html.push('  <button class="btn-icon" data-dialog-close aria-label="إغلاق">✕</button>');
    html.push('</div>');

    html.push('<div style="margin-bottom:14px; color:var(--ink-secondary); font-size:0.9rem;">');
    if (client.phone) html.push('  <div>📞 <span dir="ltr">' + U.escapeHtml(client.phone) + '</span></div>');
    if (client.email) html.push('  <div>✉️ ' + U.escapeHtml(client.email) + '</div>');
    if (client.company) html.push('  <div>🏢 ' + U.escapeHtml(client.company) + '</div>');
    html.push('  <div style="margin-top:8px; display:flex; gap:8px; flex-wrap:wrap;">');
    html.push('    <button class="btn btn-sm" onclick="StudioModalView.openClientModal(\'' + client.id + '\')">تعديل البيانات</button>');
    html.push('    <button class="btn btn-secondary btn-sm" onclick="StudioModalView.openTaskModal(null,null,null,\'' + client.id + '\')">+ مهمة جديدة</button>');
    html.push('  </div>');
    html.push('</div>');

    // Projects
    html.push('<h4 style="margin:12px 0 6px; color:var(--ink-primary);">المشاريع (' + projects.length + ')</h4>');
    if (projects.length === 0) {
      html.push('<p style="color:var(--ink-muted); font-size:0.86rem;">لا توجد مشاريع مرتبطة بهذه الجهة.</p>');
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
    html.push('<h4 style="margin:12px 0 6px; color:var(--ink-primary);">المهام والمواعيد (' + tasks.length + ')</h4>');
    if (tasks.length === 0) {
      html.push('<p style="color:var(--ink-muted); font-size:0.86rem;">لا توجد مهام مرتبطة بهذه الجهة.</p>');
    } else {
      html.push('<div style="display:flex; flex-direction:column; gap:6px; margin-bottom:14px; max-height:200px; overflow-y:auto;">');
      for (var t = 0; t < tasks.length; t++) {
        var it = tasks[t];
        html.push('  <div style="padding:8px 10px; background:var(--bg-app); border-radius:var(--radius-sm); display:flex; justify-content:space-between; align-items:center; font-size:0.86rem;">');
        html.push('    <span style="' + (it.done ? "text-decoration:line-through; color:var(--ink-muted);" : "") + '">' + U.escapeHtml(it.title) + '</span>');
        html.push('    <span style="color:var(--ink-muted);">' + (it.cancelled ? "ملغى" : it.date || "يجب حجزه") + '</span>');
        html.push('  </div>');
      }
      html.push('</div>');
    }

    // Notes
    html.push('<h4 style="margin:12px 0 6px; color:var(--ink-primary);">ملاحظات خاصة (' + notes.length + ')</h4>');
    html.push('<div style="display:flex; gap:8px; margin-bottom:10px;">');
    html.push('  <textarea id="clientNoteInput" class="form-control" placeholder="أضف ملاحظة جديدة..." style="min-height:60px;"></textarea>');
    html.push('  <button class="btn btn-sm" style="align-self:flex-end;" onclick="StudioModalView.saveClientNote(\'' + client.id + '\')">إضافة</button>');
    html.push('</div>');
    if (notes.length === 0) {
      html.push('<p style="color:var(--ink-muted); font-size:0.86rem;">لا توجد ملاحظات بعد.</p>');
    } else {
      html.push('<div style="display:flex; flex-direction:column; gap:6px; max-height:180px; overflow-y:auto;">');
      for (var n = 0; n < notes.length; n++) {
        var note = notes[n];
        var dateStr = note.date ? new Date(note.date).toLocaleDateString("ar-EG") : "";
        html.push('  <div style="padding:10px; background:var(--bg-app); border-radius:var(--radius-sm); border-inline-start:3px solid var(--accent-primary);">');
        html.push('    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px;">');
        html.push('      <span style="font-size:0.75rem; color:var(--ink-muted);">' + U.escapeHtml(dateStr) + '</span>');
        html.push('      <button class="task-action-btn btn-delete" onclick="StudioModalView.deleteClientNoteConfirm(\'' + client.id + '\',\'' + note.id + '\')" title="حذف">✕</button>');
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
    var html = ['<div class="modal-header"><h3>ملف المشروع: ' + U.escapeHtml(project.name) + '</h3><button class="btn-icon" data-dialog-close aria-label="إغلاق">✕</button></div>'];
    html.push('<div style="margin-bottom:14px;color:var(--ink-secondary);font-size:0.9rem;">');
    html.push('<div>الجهة: ' + U.escapeHtml(project.client || "بدون جهة محددة") + '</div>');
    if (project.due) html.push('<div>موعد التسليم: ' + U.escapeHtml(project.due) + '</div>');
    html.push('<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap;"><button class="btn btn-sm" onclick="StudioModalView.openProjectModal(\'' + project.id + '\')">تعديل المشروع</button><button class="btn btn-secondary btn-sm" onclick="StudioModalView.openTaskModal(null,\'' + project.id + '\')">+ مهمة جديدة</button></div></div>');
    html.push('<h4 style="margin:12px 0 6px;color:var(--ink-primary);">المهام المرتبطة (' + tasks.length + ')</h4>');
    if (!tasks.length) html.push('<p style="color:var(--ink-muted);font-size:0.86rem;">لا توجد مهام مرتبطة بهذا المشروع.</p>');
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
      this.showToast("يرجى كتابة ملاحظة", "error");
      return;
    }
    S.addClientNote(clientId, text);
    if (inp) inp.value = "";
    this.showToast("تمت إضافة الملاحظة", "success");
    this.openClientDetail(clientId);
  };

  ModalManager.prototype.deleteClientNoteConfirm = function (clientId, noteId) {
    var self = this;
    var S = global.StudioStore;
    this.openConfirmModal({
      title: "حذف الملاحظة",
      message: "هل أنت متأكد من حذف هذه الملاحظة؟",
      onConfirm: function () {
        S.deleteClientNote(clientId, noteId);
        self.showToast("تم حذف الملاحظة", "info");
        self.openClientDetail(clientId);
      }
    });
  };
})(window);
