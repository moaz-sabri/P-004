/** DOM event bindings and drag and drop */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var S = global.StudioStore;
  var N = global.StudioNotifications;
  var M = global.StudioModalView;
  var CW = global.StudioCalendarWeek;
  var Sync = global.StudioSync;
  var Auth = global.StudioAuth;
  var App = global.StudioAppClass;

  App.prototype.bindEvents = function () {
    var self = this;

    // Search bar
    if (this.dom.searchInput) {
      var handleSearch = U.debounce(function (val) {
        self.searchQuery = val.trim();
        self.render();
      }, 200);

      this.dom.searchInput.addEventListener("input", function (e) {
        handleSearch(e.target.value);
      });
    }

    if (this.dom.searchClear) {
      this.dom.searchClear.addEventListener("click", function () {
        self.dom.searchInput.value = "";
        self.searchQuery = "";
        self.render();
        self.dom.searchInput.focus();
      });
    }

    // Theme toggle
    if (this.dom.themeToggleBtn) {
      this.dom.themeToggleBtn.addEventListener("click", function () {
        self.toggleTheme();
      });
    }

    // Notification Center
    if (this.dom.notifBtn) {
      this.dom.notifBtn.addEventListener("click", function () {
        M.openNotificationModal();
      });
    }
    if (this.dom.requestPermBtn) this.dom.requestPermBtn.addEventListener("click", function () { if (N) N.requestPermission(function (ok) { M.showToast(ok ? I18n.t("events.001") : I18n.t("events.002"), ok ? "success" : "error"); M.openNotificationModal(); }); });
    if (this.dom.testChimeBtn) this.dom.testChimeBtn.addEventListener("click", function () { if (N) { N.playChime(); M.showToast(I18n.t("events.003"), "success"); } });
    if (this.dom.testNotifBtn) this.dom.testNotifBtn.addEventListener("click", function () { if (N) N.testNotification(); });

    // Auth Profile & Modal trigger
    if (this.dom.userProfileBtn) {
      this.dom.userProfileBtn.addEventListener("click", function () {
        if (global.StudioAuthModal) {
          global.StudioAuthModal.openAuthModal();
        }
      });
    }

    // Sync button manual trigger
    if (this.dom.syncStatusBtn) {
      this.dom.syncStatusBtn.addEventListener("click", function () {
        if (!Auth || !Auth.isLoggedIn()) {
          if (Sync && Sync.isOnline) {
            M.showToast(I18n.t("events.004"), "info");
            if (global.StudioAuthModal) {
              global.StudioAuthModal.openAuthModal(true);
            }
          } else {
            M.showToast(I18n.t("events.005") + " 100%.", "info");
          }
          return;
        }

        if (Sync) {
          M.showToast(I18n.t("events.006"), "info");
          Sync.sync().then(function (res) {
            if (res && res.auth_required) {
              if (global.StudioAuthModal) global.StudioAuthModal.openAuthModal(true);
            } else {
              M.showToast(I18n.t("events.007"), "success");
            }
          });
        }
      });
    }

    // Agenda online auth prompt button
    document.addEventListener("click", function (e) {
      if (e.target.closest("#agendaAuthPromptBtn")) {
        if (global.StudioAuthModal) {
          global.StudioAuthModal.openAuthModal(true);
        }
      }
    });

    // Conflict Review Modal Trigger
    if (this.dom.conflictAlertBtn) {
      this.dom.conflictAlertBtn.addEventListener("click", function () {
        if (global.StudioConflictModal) {
          global.StudioConflictModal.openConflictModal();
        }
      });
    }

    // PWA Install Button
    if (this.dom.installAppBtn) {
      this.dom.installAppBtn.addEventListener("click", function () {
        if (!self.deferredInstallPrompt) {
          M.showToast(I18n.t("events.008"), "info");
          return;
        }
        self.deferredInstallPrompt.prompt();
        self.deferredInstallPrompt.userChoice.then(function (choice) {
          if (choice.outcome === "accepted") {
            self.dom.installAppBtn.classList.remove("is-visible");
          }
          self.deferredInstallPrompt = null;
        });
      });
    }

    // Speed-Dial Toggle
    if (this.dom.speedDialTrigger) {
      this.dom.speedDialTrigger.addEventListener("click", function () {
        self.dom.speedDialContainer.classList.toggle("is-open");
      });
    }

    if (this.dom.speedDialBackdrop) {
      this.dom.speedDialBackdrop.addEventListener("click", function () {
        self.dom.speedDialContainer.classList.remove("is-open");
      });
    }

    // Speed-Dial Action Items
    if (this.dom.speedDialContainer) {
      this.dom.speedDialContainer.addEventListener("click", function (e) {
        var item = e.target.closest("[data-quick-action]");
        if (!item) return;

        self.dom.speedDialContainer.classList.remove("is-open");
        var action = item.dataset.quickAction;

        switch (action) {
          case "task":
            M.openTaskModal();
            break;
          case "project":
            M.openProjectModal();
            break;
        }
      });
    }

    // Backup & Restore
    if (this.dom.backupBtn) {
      this.dom.backupBtn.addEventListener("click", function () {
        M.openBackupModal();
      });
    }
    if (this.dom.exportDataBtn) {
      this.dom.exportDataBtn.addEventListener("click", function () {
        M.exportDataToFile();
      });
    }
    if (this.dom.importDataInput) {
      this.dom.importDataInput.addEventListener("change", function (e) {
        if (e.target.files && e.target.files[0]) {
          M.importDataFromFile(e.target.files[0]);
          e.target.value = "";
        }
      });
    }

    // Modal submit forms
    if (this.dom.taskForm) {
      this.dom.taskForm.addEventListener("submit", function (e) {
        e.preventDefault();
        M.saveTask();
      });
    }

    if (this.dom.projectForm) {
      this.dom.projectForm.addEventListener("submit", function (e) {
        e.preventDefault();
        M.saveProject();
      });
    }

    if (this.dom.confirmActionBtn) {
      this.dom.confirmActionBtn.addEventListener("click", function () {
        M.executeConfirm();
      });
    }

    // Global click handlers
    document.addEventListener("click", function (e) {
      var closeBtn = e.target.closest("[data-dialog-close]");
      if (closeBtn) {
        var dialog = closeBtn.closest("dialog");
        if (dialog) dialog.close();
      }

      var catOpenTrigger = e.target.closest("#openCategoryManagerBtn, #settingsOpenCategoryManagerBtn, #taskModalAddCategoryBtn, [data-action='open-category-manager']");
      if (catOpenTrigger) {
        M.openCategoryManagerModal();
        return;
      }

      var swatchBtn = e.target.closest(".color-swatch-btn");
      if (swatchBtn && swatchBtn.closest("#catColorSwatches")) {
        var color = swatchBtn.getAttribute("data-color");
        if (color) {
          M.selectCategoryColor(color);
        }
        return;
      }

      if (e.target.closest("#catSubmitBtn")) {
        M.saveCategoryFromForm();
        return;
      }

      if (e.target.closest("#catCancelEditBtn")) {
        M.cancelEditCategory();
        return;
      }

      var editCatBtn = e.target.closest('[data-cat-action="edit"]');
      if (editCatBtn) {
        var catId = editCatBtn.getAttribute("data-id");
        M.editCategory(catId);
        return;
      }

      var deleteCatBtn = e.target.closest('[data-cat-action="delete"]');
      if (deleteCatBtn) {
        var delCatId = deleteCatBtn.getAttribute("data-id");
        M.deleteCategoryWithConfirm(delCatId);
        return;
      }

      if (e.target.closest("#catRestoreDefaultsBtn")) {
        M.resetCategoriesWithConfirm();
        return;
      }
    });

    // Enter key submit on category name input
    document.addEventListener("keydown", function (e) {
      if (e.key === "Enter" && e.target && e.target.id === "catNameInput") {
        e.preventDefault();
        M.saveCategoryFromForm();
      }
    });

    // Delegated events for View Container
    if (this.dom.viewContainer) {
      this.dom.viewContainer.addEventListener("submit", function (e) {
        if (e.target.id === "quickAddForm") {
          e.preventDefault();
          var input = document.getElementById("quickAddInput");
          var kindSelect = document.getElementById("quickAddKind");
          var title = input ? input.value.trim() : "";

          if (title) {
            S.addItem({
              title: title,
              kind: kindSelect ? kindSelect.value : "general",
              date: U.getTodayIso()
            });
            if (N) N.playChime();
            M.showToast(I18n.t("events.009") + ' "' + title + '" ' + I18n.t("events.010") + ' ⚡', "success");
            input.value = "";
            input.focus();
          }
        }
      });

      this.dom.viewContainer.addEventListener("click", function (e) {
        var skipBtn = e.target.closest('[data-action="skip-occurrence"]');
        if (skipBtn) {
          S.skipOccurrence(skipBtn.dataset.id, skipBtn.dataset.date);
          M.showToast(I18n.t("events.011"), "info");
          return;
        }

        // Weekly Calendar Actions
        var prevWeekBtn = e.target.closest('[data-action="prev-week"]');
        if (prevWeekBtn && CW) {
          CW.currentWeekOffset--;
          CW.saveViewState();
          self.render();
          return;
        }

        var nextWeekBtn = e.target.closest('[data-action="next-week"]');
        if (nextWeekBtn && CW) {
          CW.currentWeekOffset++;
          CW.saveViewState();
          self.render();
          return;
        }

        var currentWeekBtn = e.target.closest('[data-action="current-week"]');
        if (currentWeekBtn && CW) {
          CW.currentWeekOffset = 0;
          CW.saveViewState();
          self.render();
          return;
        }

        var toggleWeekFilterBtn = e.target.closest('[data-action="toggle-week-filter"]');
        if (toggleWeekFilterBtn && CW) {
          CW.filterByWeek = !CW.filterByWeek;
          CW.saveViewState();
          self.render();
          return;
        }

        var phaseTab = e.target.closest("[data-phase-tab]");
        if (phaseTab) {
          var targetPhase = phaseTab.dataset.phaseTab;
          var col = document.querySelector('[data-phase-col="' + targetPhase + '"]');
          if (col) {
            col.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
          }
          var allTabs = document.querySelectorAll("[data-phase-tab]");
          for (var i = 0; i < allTabs.length; i++) {
            allTabs[i].classList.toggle("is-active", allTabs[i] === phaseTab);
          }
          return;
        }

        var chip = e.target.closest("[data-filter]");
        if (chip) {
          self.activeFilter = chip.dataset.filter;
          localStorage.setItem("studio_agenda_filter", self.activeFilter);
          self.render();
          return;
        }

        var clearFiltersBtn = e.target.closest('[data-action="clear-agenda-filters"]');
        if (clearFiltersBtn) {
          self.activeFilter = "all";
          self.searchQuery = "";
          localStorage.setItem("studio_agenda_filter", "all");
          if (self.dom.searchInput) self.dom.searchInput.value = "";
          self.render();
          return;
        }

        if (e.target.id === "emptyProjectBtn") {
          M.openProjectModal();
          return;
        }

        var manageColumnsBtn = e.target.closest('[data-action="manage-kanban-columns"]');
        if (manageColumnsBtn) {
          self.manageKanbanColumns();
          return;
        }

        var addColumnBtn = e.target.closest('[data-action="add-kanban-column"]');
        if (addColumnBtn) { self.openKanbanColumnDialog(); return; }
        var editColumnBtn = e.target.closest('[data-action="edit-kanban-column"]');
        if (editColumnBtn) { self.openKanbanColumnDialog(editColumnBtn.dataset.phaseId); return; }
        var deleteColumnBtn = e.target.closest('[data-action="delete-kanban-column"]');
        if (deleteColumnBtn) { self.deleteKanbanColumn(deleteColumnBtn.dataset.phaseId); return; }

        var editProjectBtn = e.target.closest('[data-action="edit-project"]');
        if (editProjectBtn) {
          M.openProjectModal(editProjectBtn.dataset.id);
          return;
        }

        var openProjectDetailBtn = e.target.closest('[data-action="open-project-detail"]');
        if (openProjectDetailBtn) {
          M.openProjectDetail(openProjectDetailBtn.dataset.id);
          return;
        }

        var openProjectTasksBtn = e.target.closest('[data-action="open-project-tasks"]');
        if (openProjectTasksBtn) {
          window.location.assign("index.html?project=" + encodeURIComponent(openProjectTasksBtn.dataset.projectId));
          return;
        }

        var editTrigger = e.target.closest('[data-action="edit-item"]');
        if (editTrigger && !e.target.closest("a") && !e.target.closest('input[type="checkbox"]')) {
          M.openTaskModal(editTrigger.dataset.id);
          return;
        }

        var deleteItemBtn = e.target.closest('[data-action="delete-item"]');
        if (deleteItemBtn) {
          var id = deleteItemBtn.dataset.id;
          var item = S.getItem(id);
          M.openConfirmModal({
            title: I18n.t("events.012"),
            message: I18n.t("events.013") + ' "' + (item ? item.title : "") + '"' + I18n.t("events.014"),
            onConfirm: function () {
              var deletedItem = {};
              for (var itemKey in item) if (item.hasOwnProperty(itemKey)) deletedItem[itemKey] = item[itemKey];
              S.deleteItem(id);
              self.offerUndo(I18n.t("events.015"), function () { S.restoreItem(deletedItem); });
            }
          });
          return;
        }

        var editProjectFromTask = e.target.closest('[data-action="edit-project-from-task"]');
        if (editProjectFromTask) {
          M.openProjectModal(editProjectFromTask.dataset.id);
          return;
        }

        var deleteProjectDeadline = e.target.closest('[data-action="delete-project-deadline"]');
        if (deleteProjectDeadline) {
          var deadlineProject = S.getProject(deleteProjectDeadline.dataset.id);
          M.openConfirmModal({
            title: I18n.t("events.016"),
            message: I18n.t("events.017") + ' "' + (deadlineProject ? deadlineProject.name : "") + '" ' + I18n.t("events.018"),
            onConfirm: function () {
              S.updateProject(deleteProjectDeadline.dataset.id, { due: "" });
              M.showToast(I18n.t("events.019"), "success");
            }
          });
          return;
        }

        var deleteProjBtn = e.target.closest('[data-action="delete-project"]');
        if (deleteProjBtn) {
          var pId = deleteProjBtn.dataset.id;
          var proj = S.getProject(pId);
          M.openConfirmModal({
            title: I18n.t("events.020"),
            message: I18n.t("events.021") + ' "' + (proj ? proj.name : "") + '" ' + I18n.t("events.022"),
            onConfirm: function () {
              var deletedProject = {};
              for (var projectKey in proj) if (proj.hasOwnProperty(projectKey)) deletedProject[projectKey] = proj[projectKey];
              var deletedTasks = S.getItems().filter(function (task) { return task.pid === pId; }).map(function (task) {
                var copy = {};
                for (var taskKey in task) if (task.hasOwnProperty(taskKey)) copy[taskKey] = task[taskKey];
                return copy;
              });
              S.deleteProject(pId, true);
              self.offerUndo(I18n.t("events.023"), function () { S.restoreProject(deletedProject, deletedTasks); });
            }
          });
          return;
        }

        var quickAddBtn = e.target.closest('[data-action="quick-add-task"]');
        if (quickAddBtn) {
          M.openTaskModal(null, quickAddBtn.dataset.projectId);
          return;
        }

        var openClientBtn = e.target.closest('[data-action="open-client"]');
        if (openClientBtn) {
          M.openClientDetail(openClientBtn.dataset.id);
          return;
        }

        var editClientBtn = e.target.closest('[data-action="edit-client"]');
        if (editClientBtn) {
          M.openClientModal(editClientBtn.dataset.id);
          return;
        }

        var deleteClientBtn = e.target.closest('[data-action="delete-client"]');
        if (deleteClientBtn) {
          var cId = deleteClientBtn.dataset.id;
          var cl = S.getClient(cId);
          M.openConfirmModal({
            title: I18n.t("events.024"),
            message: I18n.t("events.025") + ' "' + (cl ? cl.name : "") + '"' + I18n.t("events.026"),
            onConfirm: function () {
              S.deleteClient(cId);
              M.showToast(I18n.t("events.027"), "info");
            }
          });
          return;
        }
      });

      this.dom.viewContainer.addEventListener("change", function (e) {
        var toggleDone = e.target.closest('[data-action="toggle-item"]');
        if (toggleDone) {
          S.toggleItemDone(toggleDone.dataset.id);
          if (N) N.playChime();
          return;
        }

        var phaseSelect = e.target.closest('[data-action="change-phase"]');
        if (phaseSelect) {
          var pId = phaseSelect.dataset.id;
          var newPhase = parseInt(phaseSelect.value, 10);
          S.changeProjectPhase(pId, newPhase);
          if (N) N.playChime();
          M.showToast(I18n.t("events.028"), "success");
          return;
        }

        var weekStartChange = e.target.closest('[data-action="change-week-start"]');
        if (weekStartChange) {
          S.setWeekStartDay(weekStartChange.value);
          self.render();
          M.showToast(I18n.t("events.029"), "info");
          return;
        }
      });
    }

    this.openKanbanColumnDialog = function (phaseId) {
      var S = global.StudioStore, phases = S.getProjectPhases(), phase = phaseId ? phases.filter(function (p) { return String(p.id) === String(phaseId); })[0] : null;
      var dialog = document.getElementById("kanbanColumnDialog");
      if (!dialog) { dialog = document.createElement("dialog"); dialog.id = "kanbanColumnDialog"; dialog.innerHTML = '<form method="dialog" class="column-dialog-form"><div class="modal-header"><h3 id="kanbanColumnDialogTitle"></h3><button class="btn-icon" value="cancel" aria-label="' + I18n.t("events.030") + '">✕</button></div><label for="kanbanColumnName">' + I18n.t("events.031") + '</label><input id="kanbanColumnName" class="form-control" required maxlength="40" placeholder="' + I18n.t("events.032") + '"><label class="column-done-option"><input type="checkbox" id="kanbanColumnDone"> ' + I18n.t("events.033") + '</label><div class="modal-actions"><button class="btn btn-secondary" value="cancel">' + I18n.t("events.034") + '</button><button class="btn" id="saveKanbanColumnBtn" value="default">' + I18n.t("events.035") + '</button></div></form>'; document.body.appendChild(dialog); }
      dialog.querySelector("#kanbanColumnDialogTitle").textContent = phase ? I18n.t("events.036") : I18n.t("events.037");
      dialog.querySelector("#kanbanColumnName").value = phase ? phase.label : ""; dialog.querySelector("#kanbanColumnDone").checked = !!(phase && phase.done);
      dialog.querySelector("#saveKanbanColumnBtn").onclick = function (ev) { ev.preventDefault(); var name = dialog.querySelector("#kanbanColumnName").value.trim(); if (!name) return; var done = dialog.querySelector("#kanbanColumnDone").checked; var current = S.getProjectPhases(); if (phase) { current.forEach(function (p) { if (String(p.id) === String(phaseId)) { p.label = name; p.done = done; } }); } else { current.push({ label: name, key: "custom", done: done }); } S.saveProjectPhases(current); dialog.close(); self.render(); M.showToast(phase ? I18n.t("events.038") : I18n.t("events.039"), "success"); };
      dialog.showModal();
      dialog.querySelector("#kanbanColumnName").focus();
    };

    this.deleteKanbanColumn = function (phaseId) {
      var S = global.StudioStore, phases = S.getProjectPhases(), phase = phases.filter(function (p) { return String(p.id) === String(phaseId); })[0];
      if (!phase) return;
      if (phases.length <= 1) { M.showToast(I18n.t("events.040"), "error"); return; }
      if (S.getProjects().some(function (p) { return !p.owner && p.phase === phase.id; })) { M.showToast(I18n.t("events.041"), "error"); return; }
      M.openConfirmModal({ title: I18n.t("events.042"), message: I18n.t("events.043") + ' "' + phase.label + '" ' + I18n.t("events.044"), onConfirm: function () { S.saveProjectPhases(phases.filter(function (p) { return String(p.id) !== String(phaseId); })); self.render(); M.showToast(I18n.t("events.045"), "success"); } });
    };

    this.manageKanbanColumns = function () {
      var S = global.StudioStore;
      var phases = S.getProjectPhases();
      var menu = phases.map(function (p, i) { return (i + 1) + ". " + p.label; }).join("\n");
      var choice = window.prompt(I18n.t("events.046") + "\n" + menu + "\n\n" + I18n.t("events.047") + " <" + I18n.t("events.048") + " >" + I18n.t("events.049"), "");
      if (choice === null) return;
      if (choice === "+") {
        var label = window.prompt(I18n.t("events.050"), I18n.t("events.051"));
        if (label && label.trim()) { phases.push({ label: label.trim(), key: "custom" }); S.saveProjectPhases(phases); this.render(); M.showToast(I18n.t("events.039"), "success"); }
        return;
      }
      if (choice.charAt(0) === "-") {
        var deleteIndex = choice.length > 1 ? parseInt(choice.slice(1), 10) - 1 : phases.length - 1;
        if (deleteIndex < 0 || deleteIndex >= phases.length) return;
        var target = phases[deleteIndex];
        var count = S.getProjects().filter(function (p) { return p.phase === target.id; }).length;
        if (count) { M.showToast(I18n.t("events.041"), "error"); return; }
        if (phases.length <= 1) { M.showToast(I18n.t("events.040"), "error"); return; }
        phases.splice(deleteIndex, 1); S.saveProjectPhases(phases); this.render(); M.showToast(I18n.t("events.045"), "success"); return;
      }
      if (choice.charAt(0) === "<" || choice.charAt(0) === ">") {
        var moveIndex = parseInt(choice.slice(1), 10) - 1;
        var destination = choice.charAt(0) === "<" ? moveIndex - 1 : moveIndex + 1;
        if (moveIndex >= 0 && moveIndex < phases.length && destination >= 0 && destination < phases.length) {
          var moved = phases.splice(moveIndex, 1)[0]; phases.splice(destination, 0, moved);
          S.saveProjectPhases(phases); this.render(); M.showToast(I18n.t("events.052"), "success");
        }
        return;
      }
      var index = parseInt(choice, 10) - 1;
      if (index < 0 || index >= phases.length) return;
      var next = window.prompt(I18n.t("events.053"), phases[index].label);
      if (next && next.trim()) { phases[index].label = next.trim(); S.saveProjectPhases(phases); this.render(); M.showToast(I18n.t("events.038"), "success"); }
    };

    // Settings page specific bindings
    var setThemeLight = document.getElementById("setThemeLight");
    var setThemeDark = document.getElementById("setThemeDark");
    var setThemeAuto = document.getElementById("setThemeAuto");
    var resetDataBtn = document.getElementById("resetDataBtn");

    if (setThemeLight) {
      setThemeLight.addEventListener("click", function () {
        S.setTheme("light");
        self.applyTheme("light");
        M.showToast(I18n.t("events.054"), "info");
      });
    }
    if (setThemeDark) {
      setThemeDark.addEventListener("click", function () {
        S.setTheme("dark");
        self.applyTheme("dark");
        M.showToast(I18n.t("events.055"), "info");
      });
    }
    if (setThemeAuto) {
      setThemeAuto.addEventListener("click", function () {
        S.setTheme("auto");
        self.applyTheme("auto");
        M.showToast(I18n.t("events.056"), "info");
      });
    }

    if (this.dom.settingsWeekStartSelect) {
      this.dom.settingsWeekStartSelect.value = S.getWeekStartDay();
      this.dom.settingsWeekStartSelect.addEventListener("change", function (e) {
        S.setWeekStartDay(e.target.value);
        M.showToast(I18n.t("events.057"), "success");
      });
    }

    if (this.dom.openChangeLogBtn) {
      this.dom.openChangeLogBtn.addEventListener("click", function () {
        if (global.StudioChangeLogModal) {
          global.StudioChangeLogModal.openChangeLogModal();
        }
      });
    }

    if (this.dom.settingsSyncNowBtn) {
      this.dom.settingsSyncNowBtn.addEventListener("click", function () {
        if (Sync) {
          self.dom.settingsSyncNowBtn.disabled = true;
          self.dom.settingsSyncNowBtn.textContent = I18n.t("events.058");
          Sync.sync().then(function () {
            self.dom.settingsSyncNowBtn.disabled = false;
            self.dom.settingsSyncNowBtn.textContent = "🔄 " + I18n.t("events.059");
            M.showToast(I18n.t("events.060"), "success");
          }).catch(function (err) {
            self.dom.settingsSyncNowBtn.disabled = false;
            self.dom.settingsSyncNowBtn.textContent = "🔄 " + I18n.t("events.059");
            M.showToast(I18n.t("events.061") + " " + err.message, "error");
          });
        }
      });
    }

    if (this.dom.settingsAuthManageBtn) {
      this.dom.settingsAuthManageBtn.addEventListener("click", function () {
        if (global.StudioAuthModal) {
          global.StudioAuthModal.openAuthModal();
        }
      });
    }

    if (resetDataBtn) {
      resetDataBtn.addEventListener("click", function () {
        M.openConfirmModal({
          title: I18n.t("events.062"),
          message: I18n.t("events.063"),
          confirmText: I18n.t("events.064"),
          onConfirm: function () {
            S.clearLocal();
            // Forget the sync position so the account's data is downloaded again.
            if (global.StudioSync) {
              global.StudioSync.reset();
              global.StudioSync.sync();
            }
            M.showToast(I18n.t("events.065"), "success");
          }
        });
      });
    }

    // Global Keyboard Shortcuts
    window.addEventListener("keydown", function (e) {
      if (e.key === "/" && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
        if (self.dom.searchInput) {
          e.preventDefault();
          self.dom.searchInput.focus();
        }
      }
      if ((e.key === "n" || e.key === "N") && !["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement.tagName)) {
        if (self.dom.speedDialContainer) {
          e.preventDefault();
          self.dom.speedDialContainer.classList.toggle("is-open");
        }
      }
    });
  };

  /* ------------------------------------------------------------------------
     Kanban Drag & Drop (HTML5 API)
     ------------------------------------------------------------------------ */

  App.prototype.bindDragAndDrop = function () {
    var self = this;
    if (!this.dom.viewContainer) return;

    this.dom.viewContainer.addEventListener("dragstart", function (e) {
      var card = e.target.closest(".project-card");
      if (!card) return;
      if (e.target.closest("button, select, input, textarea, a")) return;

      self.draggedProjectId = card.dataset.projectId;
      card.classList.add("is-dragging");
      e.dataTransfer.effectAllowed = "move";
      e.dataTransfer.setData("text/plain", self.draggedProjectId);
    });

    this.dom.viewContainer.addEventListener("dragend", function (e) {
      var card = e.target.closest(".project-card");
      if (card) {
        card.classList.remove("is-dragging");
      }
      var cols = document.querySelectorAll(".kanban-col");
      for (var i = 0; i < cols.length; i++) {
        cols[i].classList.remove("drag-over");
      }
      self.draggedProjectId = null;
    });

    this.dom.viewContainer.addEventListener("dragover", function (e) {
      var col = e.target.closest(".kanban-col");
      if (!col) return;

      e.preventDefault();
      e.dataTransfer.dropEffect = "move";
      col.classList.add("drag-over");
    });

    this.dom.viewContainer.addEventListener("dragleave", function (e) {
      var col = e.target.closest(".kanban-col");
      if (!col) return;

      if (!col.contains(e.relatedTarget)) {
        col.classList.remove("drag-over");
      }
    });

    this.dom.viewContainer.addEventListener("drop", function (e) {
      var col = e.target.closest(".kanban-col");
      if (!col) return;

      e.preventDefault();
      col.classList.remove("drag-over");

      var targetPhase = parseInt(col.dataset.phaseCol, 10);
      var projectId = e.dataTransfer.getData("text/plain") || self.draggedProjectId;

      if (projectId && !isNaN(targetPhase)) {
        var proj = S.getProject(projectId);
        if (proj && Number(proj.phase) !== targetPhase) {
          S.changeProjectPhase(projectId, targetPhase);
          if (N) N.playChime();
          M.showToast(I18n.t("events.066") + ' "' + proj.name + '" ' + I18n.t("events.067"), "success");
        }
      }
    });
  };
})(window);
