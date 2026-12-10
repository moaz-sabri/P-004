/* global I18n */
/**
 * Studio Planner - Auth Manager
 * Manages the session. Accounts live in MS: sign-in is a redirect (/auth/login → MS → /auth/callback).
 * Enforces registered account requirement for online sync,
 * while allowing local-only guest work offline.
 */
(function (global) {
  "use strict";

  var USER_KEY = "p004.authUser";
  var OWNER_KEY = "p004.dataOwner";

  function clearDeviceData() {
    if (global.StudioSync) global.StudioSync.reset();
    if (global.StudioStore) global.StudioStore.clearLocal();
    localStorage.removeItem(OWNER_KEY);
    if (global.StudioReminders) global.StudioReminders.forget();
    // After leaving an account, ask again how to continue.
    localStorage.removeItem("p004.guest");
  }

  // Guest data (no owner) is kept and claimed; another account's data is removed.
  function takeOwnership(user) {
    var owner = localStorage.getItem(OWNER_KEY);
    if (owner && owner !== String(user.id)) clearDeviceData();
    localStorage.setItem(OWNER_KEY, String(user.id));
  }

  function AuthManager() {
    this.token = "";
    this.user = this._loadUser();
    this.listeners = [];
    this.sessionVersion = 0;
  }

  AuthManager.prototype._loadUser = function () {
    try {
      var saved = localStorage.getItem(USER_KEY);
      return saved ? JSON.parse(saved) : null;
    } catch (e) {
      return null;
    }
  };

  AuthManager.prototype.getUser = function () {
    return this.user;
  };

  AuthManager.prototype.getToken = function () {
    return this.token;
  };


  AuthManager.prototype.isLoggedIn = function () {
    return !!this.user;
  };

  AuthManager.prototype.subscribe = function (fn) {
    this.listeners.push(fn);
    var self = this;
    return function () {
      self.listeners = self.listeners.filter(function (l) { return l !== fn; });
    };
  };

  AuthManager.prototype._notify = function () {
    for (var i = 0; i < this.listeners.length; i++) {
      try {
        this.listeners[i](this.user, this.isLoggedIn());
      } catch (e) {
        console.error("Auth listener error:", e);
      }
    }
  };

  AuthManager.prototype.claimLocalData = function () {
    if (!this.user) return Promise.resolve(null);
    var S = global.StudioStore;
    if (!S) return Promise.resolve(null);

    // Rows other members shared are theirs, never to be claimed.
    var own = function (row) { return !row.owner; };
    var projects = S.getProjects().filter(own);
    var items = S.getItems().filter(own);
    var clients = S.getClients();

    if (projects.length === 0 && items.length === 0 && clients.length === 0) {
      return Promise.resolve(null);
    }

    return global.StudioUtils.api("/api/auth/claim", { body: { projects: projects, items: items, clients: clients } }).catch(function () {
      // Do not complete login/registration while local data is known not to
      // have been associated with the account. The caller can retry safely.
      throw new Error(I18n.t("auth.001"));
    });
  };

  // Signed in (login or register): remember the user, claim local rows, then sync.
  AuthManager.prototype._signedIn = function (data) {
    var self = this;
    self.token = data.token || "";
    self.user = data.user;
    self.limits = data.limits || null;
    takeOwnership(data.user);
    localStorage.setItem(USER_KEY, JSON.stringify(data.user));
    if (data.settings && data.settings.weekStartDay && global.StudioStore) {
      global.StudioStore.setWeekStartDay(data.settings.weekStartDay, false);
    }
    return self.claimLocalData().then(function () {
      self._notify();
      if (global.StudioSync) global.StudioSync.sync();
      return data;
    });
  };

  // Accounts live in MS: the server sends the browser to the MS sign-in page.
  AuthManager.prototype.startLogin = function () {
    global.location.href = "/auth/login";
  };

  // Explicit sign-out: upload what is pending, then remove the account's data from this device.
  AuthManager.prototype.logout = function () {
    var self = this;
    var sync = global.StudioSync;
    var flush = sync && sync.queue.length ? sync.sync() : Promise.resolve();

    return flush.catch(function (error) {
      // The queue length check below still asks before losing unsent changes.
      console.warn("[sync] final sync before logout failed", error);
    }).then(function () {
      if (sync && sync.queue.length && !global.confirm(I18n.t("auth.004"))) {
        return false;
      }
      // Ignore any session check that was started before this sign-out.
      self.sessionVersion++;
      var request = global.StudioUtils.api("/api/auth/logout", { method: "POST" }).catch(function (err) {
        console.warn("Logout request failed; local session cleared:", err);
      });
      self._endSession();
      clearDeviceData();
      return request.then(function () { return true; });
    });
  };

  // Session ended without the user asking: keep local data so nothing is lost.
  AuthManager.prototype._endSession = function () {
    this.token = "";
    this.user = null;
    localStorage.removeItem(USER_KEY);
    this._notify();
  };

  // Back from MS with ?auth_error=…: tell the user, then clean the URL.
  AuthManager.prototype._reportLoginError = function () {
    var params = new URLSearchParams(global.location.search);
    if (!params.has("auth_error")) return;
    var code = params.get("auth_error");
    params.delete("auth_error");
    var qs = params.toString();
    global.history.replaceState(null, "", global.location.pathname + (qs ? "?" + qs : "") + global.location.hash);
    var key = code === "accounts_disabled" ? "auth.accounts_disabled" : "ms.error";
    var M = global.StudioModalView;
    if (M && M.showToast) M.showToast(I18n.t(key), "error", 7000);
    else global.alert(I18n.t(key));
  };

  AuthManager.prototype.verifySession = function () {
    var self = this;
    this._reportLoginError();
    var version = this.sessionVersion;
    return global.StudioUtils.api("/api/auth/me")
      .then(function (data) {
        if (version !== self.sessionVersion) return null;
        var params = new URLSearchParams(global.location.search);
        if (params.has("signed_in")) {
          params.delete("signed_in");
          var qs = params.toString();
          global.history.replaceState(null, "", global.location.pathname + (qs ? "?" + qs : "") + global.location.hash);
          return self._signedIn(data).then(function () { return data.user; });
        }
        self.user = data.user;
        self.limits = data.limits || null;
        takeOwnership(data.user);
        localStorage.setItem(USER_KEY, JSON.stringify(data.user));
        self._notify();
        return data.user;
      })
      .catch(function (err) {
        if (version !== self.sessionVersion) return null;
        // The server no longer knows this session: end it but keep the local data.
        if (err.code === "auth_required") {
          self._endSession();
          return null;
        }
        // Offline or server down: keep the cached session.
        return self.user;
      });
  };

  global.StudioAuth = new AuthManager();
})(window);
