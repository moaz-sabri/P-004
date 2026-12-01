/** Sync status, account and admin panel */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var S = global.StudioStore;
  var M = global.StudioModalView;
  var Sync = global.StudioSync;
  var Auth = global.StudioAuth;
  var App = global.StudioAppClass;

  App.prototype.updateSyncUI = function (state) {
    if (!state) return;
    var isOnline = state.isOnline;
    var isSyncing = state.isSyncing;
    var conflictsCount = state.conflictsCount || 0;
    var pendingCount = state.pendingCount || 0;
    var isLoggedIn = state.isLoggedIn;

    // 1. Sync button pill
    if (this.dom.syncStatusBtn) {
      this.dom.syncStatusBtn.classList.remove("is-online", "is-offline", "is-local", "is-syncing");
      if (isSyncing) {
        this.dom.syncStatusBtn.classList.add("is-syncing");
        if (this.dom.syncStatusText) this.dom.syncStatusText.textContent = "جاري حفظ التغييرات...";
      } else if (isOnline) {
        if (!isLoggedIn) {
          this.dom.syncStatusBtn.classList.add("is-local");
          if (this.dom.syncStatusText) this.dom.syncStatusText.textContent = pendingCount > 0 ? "متصل · محفوظ محليًا (" + pendingCount + ")" : "متصل · الحفظ محليًا";
          this.dom.syncStatusBtn.title = "الإنترنت متاح، والمزامنة السحابية تتطلب تسجيل الدخول";
        } else {
          this.dom.syncStatusBtn.classList.add("is-online");
          var text = pendingCount > 0 ? "مزامنة معلقة (" + pendingCount + ")" : "المزامنة فعالة";
          if (this.dom.syncStatusText) this.dom.syncStatusText.textContent = text;
          this.dom.syncStatusBtn.title = "المزامنة السحابية والحفظ المحلي يعملان تلقائيًا";
        }
      } else {
        this.dom.syncStatusBtn.classList.add("is-offline");
        var offlineText = "محفوظ محليًا · بانتظار الاتصال";
        if (pendingCount > 0) offlineText += " (" + pendingCount + ")";
        if (this.dom.syncStatusText) this.dom.syncStatusText.textContent = offlineText;
        this.dom.syncStatusBtn.title = "لا يوجد اتصال حاليًا؛ ستتم المزامنة تلقائيًا عند عودته";
      }
    }

    // 2. Conflict Alert Badge
    if (this.dom.conflictAlertBtn) {
      if (conflictsCount > 0) {
        this.dom.conflictAlertBtn.style.display = "inline-flex";
        if (this.dom.conflictAlertCount) {
          this.dom.conflictAlertCount.textContent = conflictsCount;
        }
      } else {
        this.dom.conflictAlertBtn.style.display = "none";
      }
    }

    // 3. Settings status elements if on settings page
    var settingSyncStatusEl = document.getElementById("settingSyncStatus");
    if (settingSyncStatusEl) {
      if (isOnline) {
        settingSyncStatusEl.innerHTML = isLoggedIn
          ? '<span class="status-badge is-online">🟢 متصل ويحفظ التعديلات تلقائياً</span>'
          : '<span class="status-badge is-offline" style="color:var(--color-brass);">🟠 الإنترنت متاح؛ البيانات محفوظة محليًا حتى تسجيل الدخول</span>';
      } else {
        settingSyncStatusEl.innerHTML = '<span class="status-badge is-offline">💻 يعمل على هذا الجهاز دون اتصال</span>';
      }
    }
    var settingPendingCountEl = document.getElementById("settingPendingCount");
    if (settingPendingCountEl) {
      settingPendingCountEl.textContent = pendingCount;
    }
  };

  App.prototype.updateAuthUI = function (user) {
    if (this.dom.userProfileName) {
      if (user && (user.name || user.username)) {
        this.dom.userProfileName.textContent = user.name || user.username;
      } else {
        this.dom.userProfileName.textContent = "تسجيل الدخول";
      }
    }

    var settingUserNameEl = document.getElementById("settingUserName");
    if (settingUserNameEl) {
      if (user) {
        settingUserNameEl.textContent = (user.name || user.username) + " (" + (user.role === "admin" ? "مدير" : "مستخدم") + ")";
      } else {
        settingUserNameEl.textContent = "غير مسجل دخول (حساب محلي)";
      }
    }

    if (this.page === "settings") {
      this.renderAdminUsersPanel(user);
      global.StudioFamilyPanel.render(user);
      global.StudioReminders.render(user);
    }
  };

  App.prototype.renderAdminUsersPanel = function (user) {
    var existing = document.getElementById("adminUsersPanel");
    if (user && user.role === "admin") {
      if (!existing) {
        var grid = document.querySelector(".settings-grid");
        if (!grid) return;
        existing = document.createElement("section");
        existing.id = "adminUsersPanel";
        existing.className = "setting-card";
        existing.innerHTML = '<h3 class="setting-card-title">👥 إدارة المستخدمين والصلاحيات</h3>' +
          '<p class="setting-card-desc">هذه اللوحة متاحة للمدير فقط. يمكنك تغيير دور المستخدم مع الحفاظ على عزل بيانات كل حساب.</p>' +
          '<div id="adminUsersStatus" class="setting-status-box">جاري تحميل المستخدمين...</div>';
        grid.appendChild(existing);
      }
      this.loadAdminUsers();
    } else if (existing) {
      existing.remove();
    }
  };

  App.prototype.loadAdminUsers = function () {
    var status = document.getElementById("adminUsersStatus");
    if (!status || !Auth || !Auth.getToken()) return;
    var self = this;
    var fetcher = U && U.safeFetchJson
      ? U.safeFetchJson("/api/auth/list_users", { headers: { "Authorization": "Bearer " + Auth.getToken() } })
      : fetch("/api/auth/list_users", { headers: { "Authorization": "Bearer " + Auth.getToken() } }).then(function (r) { return r.json(); });
    fetcher.then(function (data) {
      if (!data || !data.success) throw new Error((data && data.error) || "تعذر تحميل المستخدمين");
      var roles = [
        ["admin", "مدير"], ["manager", "مدير مشاريع"], ["editor", "محرر"],
        ["viewer", "مشاهد"], ["user", "مستخدم"]
      ];
      status.innerHTML = data.users.map(function (item) {
        var options = roles.map(function (role) {
          return '<option value="' + role[0] + '"' + (item.role === role[0] ? " selected" : "") + '>' + role[1] + '</option>';
        }).join("");
        return '<div class="admin-user-row" style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-bottom:1px solid var(--border-subtle);">' +
          '<span><strong>' + U.escapeHtml(item.name || item.username) + '</strong><small style="display:block;color:var(--ink-muted);">' + U.escapeHtml(item.username) + '</small></span>' +
          '<select class="form-control admin-role-select" data-user-id="' + item.id + '" style="max-width:170px;">' + options + '</select></div>';
      }).join("") || '<span style="color:var(--ink-muted);">لا يوجد مستخدمون.</span>';
      status.querySelectorAll(".admin-role-select").forEach(function (select) {
        select.addEventListener("change", function () {
          self.updateUserRole(select);
        });
      });
    }).catch(function (error) {
      status.textContent = error.message || "تعذر تحميل المستخدمين";
    });
  };

  App.prototype.updateUserRole = function (select) {
    var self = this;
    var previous = select.getAttribute("data-previous") || select.value;
    select.disabled = true;
    var options = {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + Auth.getToken(),
        "X-CSRF-Token": Auth.getCsrfToken ? Auth.getCsrfToken() : ""
      },
      credentials: "include",
      body: JSON.stringify({ user_id: Number(select.getAttribute("data-user-id")), role: select.value })
    };
    var fetcher = U && U.safeFetchJson ? U.safeFetchJson("/api/auth/update_role", options) : fetch("/api/auth/update_role", options).then(function (r) { return r.json(); });
    fetcher.then(function (data) {
      if (!data || !data.success) throw new Error((data && data.error) || "تعذر تحديث الدور");
      select.setAttribute("data-previous", select.value);
      if (M && M.showToast) M.showToast("تم تحديث صلاحية المستخدم بنجاح", "success");
    }).catch(function (error) {
      select.value = previous;
      if (M && M.showToast) M.showToast(error.message || "تعذر تحديث الدور", "error");
    }).finally(function () {
      select.disabled = false;
      self.loadAdminUsers();
    });
  };

  /* ------------------------------------------------------------------------
     Notifications Badge
     ------------------------------------------------------------------------ */

  App.prototype.updateNotificationBadge = function () {
    if (!this.dom.notifBadge) return;
    var today = U.getTodayIso();
    var urgentItems = S.getUrgentItems();
    var count = urgentItems.length;

    if (count > 0) {
      this.dom.notifBadge.textContent = count > 99 ? "99+" : count;
      this.dom.notifBadge.style.display = "flex";
    } else {
      this.dom.notifBadge.style.display = "none";
    }
  };

  /* ------------------------------------------------------------------------
     Theme Management
     ------------------------------------------------------------------------ */
})(window);
