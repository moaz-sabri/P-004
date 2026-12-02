/**
 * Store / State Management (100% Local, Offline-First & MySQL Sync Compatible)
 */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var T = global.StudioTemplates;

  var STORAGE_KEY = "mazen-planner-v2";
  var LEGACY_STORAGE_KEY = "mazen-planner-v1";
  var WEEK_START_KEY = "studio_week_start_day";
  var PHASES_KEY = "studio_kanban_phases";
  var LEAD_KEY = "studio_reminder_lead";

  var SPACE_KEY = "studio_space";
  // On another member's shared row these point into their private data.
  var OWNER_ONLY = ["owner", "shared", "cid", "pid", "after_id"];

  function readSpace() {
    try { return JSON.parse(localStorage.getItem(SPACE_KEY) || "null"); } catch (e) { return null; }
  }

  function isOwn(row) { return !row.owner; }

  function syncEnqueue(entityType, entityId, action, payload) {
    var S = global.StudioStore;
    var row = S && (entityType === "item" ? S.getItem(entityId) : entityType === "project" ? S.getProject(entityId) : null);
    // The server needs to know whose row a shared edit belongs to.
    if (row && row.owner) payload = Object.assign({}, payload, { owner: row.owner });
    if (global.StudioSync && global.StudioSync.enqueueChange) {
      try {
        global.StudioSync.enqueueChange(entityType, entityId, action, payload);
      } catch (e) {
        console.warn("Sync enqueue error:", e);
      }
    }
  }

  function Store() {
    this.state = this._loadState();
    this.subscribers = [];
  }

  Store.prototype._loadState = function () {
    try {
      var savedV2 = localStorage.getItem(STORAGE_KEY);
      if (savedV2) {
        var state = JSON.parse(savedV2);
        // إزالة بيانات العرض التجريبية القديمة فقط، مع الحفاظ على أي بيانات أنشأها المستخدم.
        var demoNames = ["مشروع تطوير جديد", "مشروع بحث وتحليل"];
        if (Array.isArray(state.projects) && state.projects.length === 2 &&
            state.projects.every(function (p) { return demoNames.indexOf(p.name) !== -1; }) &&
            Array.isArray(state.items) && state.items.length === 4) {
          state.projects = [];
          state.items = [];
          state.version = 3;
          this._saveToStorage(state);
        }
        if (!state.categories || !Array.isArray(state.categories) || state.categories.length === 0) {
          state.categories = JSON.parse(JSON.stringify(T.DEFAULT_CATEGORIES || []));
          this._saveToStorage(state);
        }
        if (!Array.isArray(state.clients)) {
          state.clients = [];
          this._saveToStorage(state);
        }
        if (!Array.isArray(state.projects)) state.projects = [];
        if (!Array.isArray(state.items)) state.items = [];
        if (!state.weekStartDay) {
          state.weekStartDay = localStorage.getItem(WEEK_START_KEY) || "saturday";
        }
        return state;
      }

      var savedV1 = localStorage.getItem(LEGACY_STORAGE_KEY);
      if (savedV1) {
        var v1Data = JSON.parse(savedV1);
        var migrated = {
          version: 2,
          theme: "auto",
          weekStartDay: localStorage.getItem(WEEK_START_KEY) || "saturday",
          clients: [],
          projects: Array.isArray(v1Data.projects) ? v1Data.projects : [],
          items: Array.isArray(v1Data.items) ? v1Data.items : [],
          categories: JSON.parse(JSON.stringify(T.DEFAULT_CATEGORIES || []))
        };
        this._saveToStorage(migrated);
        return migrated;
      }
    } catch (e) {
      console.error("Storage load error:", e);
    }

    var initial = T.getInitialSeedData();
    initial.weekStartDay = localStorage.getItem(WEEK_START_KEY) || "saturday";
    this._saveToStorage(initial);
    return initial;
  };

  Store.prototype._saveToStorage = function (state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state || this.state));
    } catch (e) {
      console.error("Storage save error:", e);
    }
  };

  Store.prototype._notify = function () {
    this._saveToStorage();
    for (var i = 0; i < this.subscribers.length; i++) {
      try {
        this.subscribers[i](this.state);
      } catch (e) {
        console.error("Subscriber error:", e);
      }
    }
  };

  /* ---------------------------------------------------------------- family */
  /** { role, members } while this account belongs to a family space, otherwise null. */
  Store.prototype.getSpace = readSpace;

  /** Own rows are always editable; shared ones only for owners and members. */
  Store.prototype.canEdit = function (row) {
    var space = readSpace();
    return !!row && (isOwn(row) || (!!space && space.role !== "viewer"));
  };

  Store.prototype.getOwnerName = function (row) {
    var space = readSpace();
    if (!row || !row.owner || !space) return "";
    var member = space.members.filter(function (m) { return m.id === row.owner; })[0];
    return member ? member.name : "";
  };

  Store.prototype._allowedUpdates = function (row, updates) {
    if (isOwn(row)) return updates;
    var allowed = Object.assign({}, updates);
    OWNER_ONLY.forEach(function (key) { delete allowed[key]; });
    return allowed;
  };

  /** Replaces everything other members share. Rows with unsent edits keep the local copy. */
  Store.prototype._applyFamily = function (family, pending) {
    var snapshot = function (state) {
      return JSON.stringify([readSpace(), state.items, state.projects, state.sharedClients]);
    };
    var before = snapshot(this.state);
    if (family) {
      localStorage.setItem(SPACE_KEY, JSON.stringify({ role: family.role, members: family.members }));
    } else {
      localStorage.removeItem(SPACE_KEY);
    }

    [["items", "item"], ["projects", "project"]].forEach(function (pair) {
      var current = this.state[pair[0]] || [];
      var waiting = function (row) { return pending[pair[1] + ":" + row.id]; };
      var kept = current.filter(function (row) { return isOwn(row) || (family && waiting(row)); });
      var ids = {};
      kept.forEach(function (row) { ids[row.id] = true; });
      var incoming = ((family && family[pair[0]]) || []).filter(function (row) { return !ids[row.id] && !waiting(row); });
      this.state[pair[0]] = kept.concat(incoming.map(function (row) {
        var copy = Object.assign({}, row);
        delete copy.is_deleted;
        return copy;
      }));
    }, this);
    this.state.sharedClients = (family && family.clients) || [];

    return before !== snapshot(this.state);
  };

  Store.prototype.subscribe = function (cb) {
    this.subscribers.push(cb);
    var self = this;
    return function () {
      self.subscribers = self.subscribers.filter(function (s) { return s !== cb; });
    };
  };

  Store.prototype.getProjectPhases = function () {
    var defaults = JSON.parse(JSON.stringify(T.PHASES || []));
    try {
      var saved = JSON.parse(localStorage.getItem(PHASES_KEY) || "null");
      if (Array.isArray(saved) && saved.length) defaults = saved;
    } catch (e) {}
    // Built-in phases follow the interface language until the user renames them.
    return defaults.map(function (p) {
      if (/^(planning|preparation|execution|review|completion)$/.test(p.key)) p.label = I18n.defaultLabel("phase." + p.key, p.label);
      return p;
    });
  };

  Store.prototype.saveProjectPhases = function (phases) {
    if (!Array.isArray(phases) || phases.length === 0) return false;
    var usedIds = {};
    var nextId = 0;
    phases = phases.map(function (p, i) {
      var id = Number(p.id);
      if (!isFinite(id) || usedIds[id]) {
        while (usedIds[nextId]) nextId++;
        id = nextId++;
      }
      usedIds[id] = true;
      return { id: id, key: p.key || ("phase_" + id), label: String(p.label || I18n.t("store.001") + " " + (i + 1)).trim(), done: !!p.done };
    });
    localStorage.setItem(PHASES_KEY, JSON.stringify(phases));
    syncEnqueue("setting", "projectPhases", "update", { value: JSON.stringify(phases) });
    this._notify();
    return true;
  };

  /** Minutes before a timed item at which the server reminds. */
  Store.prototype.getReminderLead = function () {
    return Number(localStorage.getItem(LEAD_KEY)) || 60;
  };

  Store.prototype.setReminderLead = function (minutes) {
    localStorage.setItem(LEAD_KEY, String(minutes));
    syncEnqueue("setting", "reminderLead", "update", { value: String(minutes) });
  };

  Store.prototype.getTheme = function () {
    return this.state.theme || "auto";
  };

  Store.prototype.setTheme = function (theme) {
    this.state.theme = theme;
    syncEnqueue("setting", "theme", "update", { value: theme });
    this._notify();
  };

  Store.prototype.getWeekStartDay = function () {
    return this.state.weekStartDay || localStorage.getItem(WEEK_START_KEY) || "saturday";
  };

  Store.prototype.setWeekStartDay = function (day, notify) {
    if (!day || ["saturday", "sunday", "monday"].indexOf(day) === -1) {
      day = "saturday";
    }
    this.state.weekStartDay = day;
    localStorage.setItem(WEEK_START_KEY, day);
    syncEnqueue("setting", "weekStartDay", "update", { value: day });
    if (notify !== false) {
      this._notify();
    }
  };

  /* ---------------------------------------------------------------- projects */
  Store.prototype.getProjects = function () {
    return this.state.projects ? this.state.projects.slice() : [];
  };

  Store.prototype.getProject = function (id) {
    var list = this.state.projects || [];
    for (var i = 0; i < list.length; i++) {
      if (String(list[i].id) === String(id)) return list[i];
    }
    return null;
  };

  Store.prototype.addProject = function (params) {
    var name = (params.name || "").trim();
    var cid = (params.cid || params.clientId || "").trim();
    var due = params.due || "";

    var newProj = {
      id: U.generateId(),
      name: name,
      cid: cid,
      phase: 0,
      due: due,
      shared: !!params.shared
    };

    this.state.projects.push(newProj);
    syncEnqueue("project", newProj.id, "create", newProj);

    this._notify();
    return newProj;
  };

  Store.prototype.updateProject = function (id, updates) {
    var proj = this.getProject(id);
    if (!proj || !this.canEdit(proj)) return null;
    updates = this._allowedUpdates(proj, updates);
    for (var key in updates) {
      if (updates.hasOwnProperty(key)) {
        proj[key] = updates[key];
      }
    }
    syncEnqueue("project", id, "update", proj);
    this._notify();
    return proj;
  };

  Store.prototype.changeProjectPhase = function (id, newPhase) {
    var proj = this.getProject(id);
    if (proj && this.canEdit(proj)) {
      var phase = Number(newPhase);
      if (!isFinite(phase)) return proj;
      proj.phase = phase;
      // The API uses an upsert for projects. Send the complete project so a
      // phase-only move cannot blank the name, party, or due date remotely.
      var payload = {
        id: proj.id,
        name: proj.name || "",
        cid: proj.cid || "",
        phase: proj.phase,
        due: proj.due || "",
        shared: !!proj.shared
      };
      syncEnqueue("project", proj.id, "update", payload);
      this._notify();
    }
    return proj || null;
  };

  Store.prototype.deleteProject = function (id, deleteAssociatedTasks) {
    var target = this.getProject(id);
    if (target && !isOwn(target)) return; // only its creator deletes a shared row
    this.state.projects = (this.state.projects || []).filter(function (p) { return p.id !== id; });
    syncEnqueue("project", id, "delete", {});

    if (deleteAssociatedTasks) {
      var associated = (this.state.items || []).filter(function (i) { return i.pid === id && isOwn(i); });
      for (var a = 0; a < associated.length; a++) {
        syncEnqueue("item", associated[a].id, "delete", {});
      }
      this.state.items = (this.state.items || []).filter(function (i) { return i.pid !== id || !isOwn(i); });
    } else {
      (this.state.items || []).forEach(function (item) {
        if (item.pid !== id || !isOwn(item)) return;
        item.pid = "";
        syncEnqueue("item", item.id, "update", { pid: "" });
      });
    }
    this._notify();
  };

  Store.prototype.restoreProject = function (project, associatedTasks) {
    if (!project || !project.id || this.getProject(project.id)) return false;
    this.state.projects.push(project);
    syncEnqueue("project", project.id, "create", project);
    (associatedTasks || []).forEach(function (item) {
      this.restoreItem(item);
    }, this);
    this._notify();
    return true;
  };

  /* ---------------------------------------------------------------- clients */
  Store.prototype.getClients = function () {
    return (this.state.clients || []).slice().sort(function (a, b) {
      return (a.name || "").localeCompare(b.name || "", I18n.lang);
    });
  };

  Store.prototype.getClient = function (id) {
    var list = (this.state.clients || []).concat(this.state.sharedClients || []);
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  };

  Store.prototype.addClient = function (params) {
    params = params || {};
    var name = (params.name || "").trim();
    if (!name) return null;

    var newClient = {
      id: U.generateId(),
      name: name,
      phone: (params.phone || "").trim(),
      email: (params.email || "").trim(),
      notes: Array.isArray(params.notes) ? params.notes.slice() : [],
      createdAt: new Date().toISOString()
    };

    if (!this.state.clients || !Array.isArray(this.state.clients)) {
      this.state.clients = [];
    }
    this.state.clients.push(newClient);
    syncEnqueue("client", newClient.id, "create", newClient);
    this._notify();
    return newClient;
  };

  Store.prototype.updateClient = function (id, updates) {
    var client = this.getClient(id);
    if (!client) return null;
    updates = updates || {};
    for (var key in updates) {
      if (updates.hasOwnProperty(key)) {
        if (key === "name" || key === "phone" || key === "email") {
          client[key] = (updates[key] || "").trim ? (updates[key] || "").trim() : updates[key];
        } else {
          client[key] = updates[key];
        }
      }
    }
    syncEnqueue("client", id, "update", client);
    this._notify();
    return client;
  };

  Store.prototype.deleteClient = function (id) {
    var client = this.getClient(id);
    if (!client) return;
    this.state.clients = (this.state.clients || []).filter(function (c) { return c.id !== id; });
    syncEnqueue("client", id, "delete", {});

    var items = this.state.items || [];
    for (var i = 0; i < items.length; i++) {
      if (items[i].cid === id && isOwn(items[i])) {
        items[i].cid = "";
        syncEnqueue("item", items[i].id, "update", { cid: "" });
      }
    }
    var projects = this.state.projects || [];
    for (var p = 0; p < projects.length; p++) {
      if (projects[p].cid === id && isOwn(projects[p])) {
        projects[p].cid = "";
        syncEnqueue("project", projects[p].id, "update", { cid: "" });
      }
    }
    this._notify();
  };

  Store.prototype.addClientNote = function (clientId, text) {
    var client = this.getClient(clientId);
    if (!client) return null;
    text = (text || "").trim();
    if (!text) return null;
    if (!Array.isArray(client.notes)) client.notes = [];
    var note = {
      id: U.generateId(),
      text: text,
      date: new Date().toISOString()
    };
    client.notes.unshift(note);
    syncEnqueue("client", clientId, "update", { notes: client.notes });
    this._notify();
    return note;
  };

  Store.prototype.deleteClientNote = function (clientId, noteId) {
    var client = this.getClient(clientId);
    if (!client || !Array.isArray(client.notes)) return;
    client.notes = client.notes.filter(function (n) { return n.id !== noteId; });
    syncEnqueue("client", clientId, "update", { notes: client.notes });
    this._notify();
  };

  Store.prototype.getItemsForClient = function (client) {
    if (!client) return [];
    return (this.state.items || []).filter(function (i) { return i.cid === client.id; });
  };

  Store.prototype.getProjectsForClient = function (client) {
    if (!client) return [];
    return (this.state.projects || []).filter(function (p) { return p.cid === client.id; });
  };

  /* ---------------------------------------------------------------- items */
  Store.prototype.getItems = function () {
    return this.state.items ? this.state.items.slice() : [];
  };

  Store.prototype.getItem = function (id) {
    var list = this.state.items || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return null;
  };

  Store.prototype.addItem = function (params) {
    var newItem = {
      id: U.generateId(),
      title: (params.title || "").trim(),
      kind: params.kind || "general",
      type: params.type === "appointment" || params.type === "shift" ? params.type : "task",
      // Weekly shift: weekdays as "0,1" (0 = Sunday), and dates to skip.
      days: params.days || "",
      end_time: params.end_time || "",
      until_date: params.until_date || "",
      skip: params.skip || [],
      after_id: params.after_id || "",
      // An appointment without a date still needs booking.
      date: params.date || (params.type === "appointment" ? "" : U.getTodayIso()),
      cancelled: false,
      time: params.time || "",
      pid: params.pid || "",
      cid: (params.cid || params.clientId || "").trim(),
      shared: !!params.shared,
      done: false
    };

    this.state.items.push(newItem);
    syncEnqueue("item", newItem.id, "create", newItem);
    this._notify();
    return newItem;
  };

  Store.prototype.updateItem = function (id, updates) {
    var item = this.getItem(id);
    if (!item || !this.canEdit(item)) return null;
    updates = this._allowedUpdates(item, updates);
    for (var key in updates) {
      if (updates.hasOwnProperty(key)) {
        item[key] = updates[key];
      }
    }
    syncEnqueue("item", id, "update", item);
    this._notify();
    return item;
  };

  Store.prototype.toggleItemDone = function (id) {
    var item = this.getItem(id);
    if (item && this.canEdit(item)) {
      item.done = !item.done;
      item.cancelled = false;
      syncEnqueue("item", id, "update", { done: item.done, cancelled: false });
      this._notify();
    }
  };

  Store.prototype.deleteItem = function (id) {
    var item = this.getItem(id);
    if (item && !isOwn(item)) return;
    this.state.items = (this.state.items || []).filter(function (i) { return i.id !== id; });
    syncEnqueue("item", id, "delete", {});
    this._notify();
  };

  Store.prototype.restoreItem = function (item) {
    if (!item || !item.id || this.getItem(item.id)) return false;
    var restored = {};
    for (var key in item) {
      if (item.hasOwnProperty(key) && key !== "source") restored[key] = item[key];
    }
    this.state.items.push(restored);
    syncEnqueue("item", restored.id, "create", restored);
    this._notify();
    return true;
  };

  Store.prototype.getUnifiedItems = function (options) {
    options = options || {};
    var kind = options.kind || "all";
    var query = (options.query || "").trim().toLowerCase();
    var projectId = options.projectId || "";

    // Shifts appear as one entry per day inside the requested window (a week by default).
    var from = options.from || U.getTodayIso();
    var to = options.to || U.addDaysIso(6, from);

    var list = (this.state.items || []).filter(function (item) { return item.type !== "shift"; }).map(function (item) {
      var copy = {};
      for (var k in item) { copy[k] = item[k]; }
      copy.source = "item";
      return copy;
    });

    list = list.concat(this.getOccurrences(from, to));

    var projects = this.state.projects || [];
    for (var p = 0; p < projects.length; p++) {
      var proj = projects[p];
      if (!this.isPhaseDone(proj.phase) && proj.due) {
        list.push({
          id: "del-" + proj.id,
          title: I18n.t("store.002") + " " + proj.name,
          kind: "delivery",
          date: proj.due,
          time: "",
          pid: proj.id,
          cid: proj.cid || "",
          done: false,
          source: "project-delivery"
        });
      }
    }

    if (kind && kind !== "all") {
      list = list.filter(function (i) { return i.kind === kind; });
    }

    if (projectId) {
      list = list.filter(function (i) { return i.pid === projectId; });
    }

    if (query) {
      var self = this;
      list = list.filter(function (i) {
        var titleMatch = (i.title || "").toLowerCase().indexOf(query) !== -1;
        var party = self.getClient(i.cid) || {};
        var partyMatch = (party.name || "").toLowerCase().indexOf(query) !== -1;
        var phoneMatch = (party.phone || "").toLowerCase().indexOf(query) !== -1;
        var prj = self.getProject(i.pid);
        var projMatch = prj ? (prj.name || "").toLowerCase().indexOf(query) !== -1 : false;
        return titleMatch || partyMatch || phoneMatch || projMatch;
      });
    }

    return list;
  };

  Store.prototype.getClientName = function (cid) {
    var client = cid ? this.getClient(cid) : null;
    return client ? client.name : "";
  };

  /** The days on which weekly shifts happen between two dates (inclusive). */
  Store.prototype.getOccurrences = function (from, to) {
    var list = [];
    var shifts = (this.state.items || []).filter(function (i) { return i.type === "shift" && !i.cancelled; });
    for (var date = from; date <= to; date = U.addDaysIso(1, date)) {
      var weekday = String(new Date(date + "T00:00:00").getDay());
      for (var s = 0; s < shifts.length; s++) {
        var shift = shifts[s];
        if (date < shift.date || (shift.until_date && date > shift.until_date)) continue;
        if (String(shift.days).split(",").indexOf(weekday) === -1 || (shift.skip || []).indexOf(date) !== -1) continue;
        var copy = {};
        for (var key in shift) { copy[key] = shift[key]; }
        copy.id = shift.id + "@" + date;
        copy.shiftId = shift.id;
        copy.date = date;
        copy.source = "shift";
        list.push(copy);
      }
    }
    return list;
  };

  Store.prototype.skipOccurrence = function (shiftId, date) {
    var shift = this.getItem(shiftId);
    if (!shift) return null;
    var skip = (shift.skip || []).filter(function (d) { return d !== date; }).concat(date);
    return this.updateItem(shiftId, { skip: skip });
  };

  /** The item this one waits for, while that one is still open. */
  Store.prototype.getBlocker = function (item) {
    var previous = item.after_id ? this.getItem(item.after_id) : null;
    return previous && this.isOpen(previous) ? previous : null;
  };

  /** Items this one may follow: open, one-off, and not already waiting on it. */
  Store.prototype.getLinkCandidates = function (itemId) {
    var self = this;
    return this.getItems().filter(function (candidate) {
      if (!isOwn(candidate) || candidate.type === "shift" || !self.isOpen(candidate)) return false;
      var seen = {};
      for (var node = candidate; node && !seen[node.id]; node = node.after_id ? self.getItem(node.after_id) : null) {
        if (node.id === itemId) return false;
        seen[node.id] = true;
      }
      return true;
    });
  };

  /** Still waiting to be done: neither completed nor cancelled. */
  Store.prototype.isOpen = function (item) {
    return !item.done && !item.cancelled;
  };

  Store.prototype.needsBooking = function (item) {
    return item.type === "appointment" && !item.date && this.isOpen(item);
  };

  /** Open, dated and due today or earlier. */
  Store.prototype.getUrgentItems = function () {
    var today = U.getTodayIso();
    var self = this;
    return this.getItems().filter(function (i) { return i.type !== "shift" && self.isOpen(i) && i.date && i.date <= today; });
  };

  Store.prototype.isPhaseDone = function (phaseId) {
    return this.getProjectPhases().some(function (p) { return Number(p.id) === Number(phaseId) && p.done; });
  };

  Store.prototype.getStats = function () {
    var today = U.getTodayIso();
    var self = this;
    var openItems = this.getUnifiedItems().filter(function (i) { return self.isOpen(i) && i.date; });

    var todayCount = openItems.filter(function (i) { return i.date === today; }).length;
    var weekCount = openItems.filter(function (i) {
      var diff = U.daysDifference(i.date, today);
      return diff >= 0 && diff <= 7;
    }).length;
    var lateCount = openItems.filter(function (i) { return i.date < today; }).length;
    var activeProjects = (this.state.projects || []).filter(function (p) { return !self.isPhaseDone(p.phase); }).length;

    return {
      today: todayCount,
      week: weekCount,
      late: lateCount,
      activeProjects: activeProjects
    };
  };

  Store.prototype.getProjectStats = function (projectId) {
    var allProjTasks = (this.state.items || []).filter(function (i) { return i.pid === projectId && !i.cancelled && i.type !== "shift"; });
    var total = allProjTasks.length;
    var completed = allProjTasks.filter(function (i) { return i.done; }).length;
    var percentage = total > 0 ? Math.round((completed / total) * 100) : 0;
    var open = total - completed;

    return { total: total, completed: completed, percentage: percentage, open: open };
  };

  /* ---------------------------------------------------------------- categories */
  // Built-in categories follow the interface language until the user renames them.
  function localizeCategory(cat) {
    if (!cat || !cat.isDefault) return cat;
    return Object.assign({}, cat, { label: I18n.defaultLabel("category." + cat.id, cat.label) });
  }

  Store.prototype.getCategories = function () {
    if (!this.state.categories || !Array.isArray(this.state.categories) || this.state.categories.length === 0) {
      this.state.categories = JSON.parse(JSON.stringify(T.DEFAULT_CATEGORIES || []));
    }
    return this.state.categories.map(localizeCategory);
  };

  Store.prototype.getCategory = function (id) {
    this.getCategories();
    var cats = this.state.categories;
    for (var i = 0; i < cats.length; i++) {
      if (cats[i].id === id) return cats[i];
    }
    return null;
  };

  Store.prototype.getCategoryMeta = function (id) {
    if (id === "all") {
      return { id: "all", label: I18n.t("store.003"), color: "#1f6355", colorClass: "" };
    }
    var cat = this.getCategory(id);
    if (cat) {
      return {
        id: cat.id,
        label: localizeCategory(cat).label,
        color: cat.color || "#1f6355",
        colorClass: cat.colorClass || "tag-custom"
      };
    }
    if (id === "delivery") {
      return { id: "delivery", label: I18n.t("store.004"), color: "#b45309", colorClass: "tag-delivery" };
    }
    return {
      id: id,
      // Another member's custom category is unknown here.
      label: !id || /^cat_/.test(id) ? I18n.t("store.005") : id,
      color: "#1f6355",
      colorClass: "tag-task"
    };
  };

  Store.prototype.addCategory = function (params) {
    params = params || {};
    var label = (params.label || "").trim();
    if (!label) return null;

    var id = (params.id || "").trim();
    if (!id) {
      id = "cat_" + U.generateId();
    }
    if (this.getCategory(id)) {
      id = "cat_" + U.generateId();
    }

    var color = params.color || "#1f6355";
    var newCat = {
      id: id,
      label: label,
      color: color,
      colorClass: "tag-custom",
      isDefault: false
    };

    if (!this.state.categories || !Array.isArray(this.state.categories)) {
      this.state.categories = JSON.parse(JSON.stringify(T.DEFAULT_CATEGORIES || []));
    }

    this.state.categories.push(newCat);
    syncEnqueue("category", newCat.id, "create", newCat);
    this._notify();
    return newCat;
  };

  Store.prototype.updateCategory = function (id, updates) {
    var cat = this.getCategory(id);
    if (!cat) return null;

    if (updates.label !== undefined && updates.label.trim()) {
      cat.label = updates.label.trim();
    }
    if (updates.color !== undefined && updates.color) {
      cat.color = updates.color;
    }

    syncEnqueue("category", id, "update", cat);
    this._notify();
    return cat;
  };

  Store.prototype.deleteCategory = function (id, reassignTo) {
    reassignTo = reassignTo || "general";
    var list = this.state.items || [];
    for (var i = 0; i < list.length; i++) {
      if (list[i].kind === id && isOwn(list[i])) {
        list[i].kind = reassignTo;
        syncEnqueue("item", list[i].id, "update", { kind: reassignTo });
      }
    }

    this.state.categories = (this.state.categories || []).filter(function (c) {
      return c.id !== id;
    });

    syncEnqueue("category", id, "delete", {});
    this._notify();
  };

  Store.prototype.resetCategories = function () {
    this.state.categories = JSON.parse(JSON.stringify(T.DEFAULT_CATEGORIES || []));
    this._notify();
  };

  /* ---------------------------------------------------------------- server sync apply */
  Store.prototype.applyServerChanges = function (serverChanges) {
    if (!serverChanges) return;
    var hasUpdates = false;

    // 1. Projects
    if (Array.isArray(serverChanges.projects) && serverChanges.projects.length > 0) {
      var currentProjects = this.state.projects || [];
      for (var p = 0; p < serverChanges.projects.length; p++) {
        var sp = serverChanges.projects[p];
        var idx = currentProjects.findIndex(function (item) { return item.id === sp.id; });
        if (sp.is_deleted) {
          if (idx !== -1) {
            currentProjects.splice(idx, 1);
            hasUpdates = true;
          }
        } else {
          var cleanProj = {
            id: sp.id,
            name: sp.name,
            cid: sp.cid || "",
            phase: parseInt(sp.phase || "0", 10),
            due: sp.due || "",
            shared: !!sp.shared
          };
          if (idx !== -1) {
            currentProjects[idx] = cleanProj;
          } else {
            currentProjects.push(cleanProj);
          }
          hasUpdates = true;
        }
      }
      this.state.projects = currentProjects;
    }

    // 2. Items
    if (Array.isArray(serverChanges.items) && serverChanges.items.length > 0) {
      var currentItems = this.state.items || [];
      for (var it = 0; it < serverChanges.items.length; it++) {
        var si = serverChanges.items[it];
        var itIdx = currentItems.findIndex(function (item) { return item.id === si.id; });
        if (si.is_deleted) {
          if (itIdx !== -1) {
            currentItems.splice(itIdx, 1);
            hasUpdates = true;
          }
        } else {
          var cleanItem = {
            id: si.id,
            title: si.title,
            kind: si.kind || "general",
            date: si.date,
            time: si.time || "",
            pid: si.pid || "",
            cid: si.cid || "",
            done: !!si.done,
            type: si.type || "task",
            cancelled: !!Number(si.cancelled),
            days: si.days || "",
            end_time: si.end_time || "",
            until_date: si.until_date || "",
            skip: Array.isArray(si.skip) ? si.skip : [],
            after_id: si.after_id || "",
            shared: !!si.shared
          };
          if (itIdx !== -1) {
            currentItems[itIdx] = cleanItem;
          } else {
            currentItems.push(cleanItem);
          }
          hasUpdates = true;
        }
      }
      this.state.items = currentItems;
    }

    // 3. Clients
    if (Array.isArray(serverChanges.clients) && serverChanges.clients.length > 0) {
      var currentClients = this.state.clients || [];
      for (var cl = 0; cl < serverChanges.clients.length; cl++) {
        var sc = serverChanges.clients[cl];
        var clIdx = currentClients.findIndex(function (item) { return item.id === sc.id; });
        if (sc.is_deleted) {
          if (clIdx !== -1) {
            currentClients.splice(clIdx, 1);
            hasUpdates = true;
          }
        } else {
          var cleanClient = {
            id: sc.id,
            name: sc.name,
            phone: sc.phone || "",
            email: sc.email || "",
            notes: Array.isArray(sc.notes) ? sc.notes : []
          };
          if (clIdx !== -1) {
            currentClients[clIdx] = cleanClient;
          } else {
            currentClients.push(cleanClient);
          }
          hasUpdates = true;
        }
      }
      this.state.clients = currentClients;
    }

    // 4. Categories
    if (Array.isArray(serverChanges.categories) && serverChanges.categories.length > 0) {
      var currentCategories = this.state.categories || [];
      for (var cat = 0; cat < serverChanges.categories.length; cat++) {
        var scat = serverChanges.categories[cat];
        var catIdx = currentCategories.findIndex(function (item) { return item.id === scat.id; });
        if (scat.is_deleted) {
          if (catIdx !== -1) {
            currentCategories.splice(catIdx, 1);
            hasUpdates = true;
          }
        } else {
          var cleanCat = {
            id: scat.id,
            label: scat.label,
            color: scat.color || "#1f6355",
            colorClass: scat.colorClass || "tag-custom"
          };
          if (catIdx !== -1) {
            currentCategories[catIdx] = cleanCat;
          } else {
            currentCategories.push(cleanCat);
          }
          hasUpdates = true;
        }
      }
      this.state.categories = currentCategories;
    }

    // 5. Settings
    if (serverChanges.settings && typeof serverChanges.settings === "object") {
      if (serverChanges.settings.weekStartDay) {
        this.state.weekStartDay = serverChanges.settings.weekStartDay;
        localStorage.setItem(WEEK_START_KEY, serverChanges.settings.weekStartDay);
        hasUpdates = true;
      }
      if (serverChanges.settings.reminderLead) {
        localStorage.setItem(LEAD_KEY, serverChanges.settings.reminderLead);
      }
      if (serverChanges.settings.projectPhases) {
        localStorage.setItem(PHASES_KEY, serverChanges.settings.projectPhases);
        hasUpdates = true;
      }
      if (serverChanges.settings.theme) {
        this.state.theme = serverChanges.settings.theme;
        hasUpdates = true;
      }
    }

    if ("family" in serverChanges && this._applyFamily(serverChanges.family, serverChanges.pending || {})) {
      hasUpdates = true;
    }

    if (hasUpdates) {
      this._notify();
    }
  };

  // Removes everything that belongs to the signed-in account from this device.
  Store.prototype.clearLocal = function () {
    localStorage.removeItem(PHASES_KEY);
    localStorage.removeItem(SPACE_KEY);
    localStorage.removeItem(LEAD_KEY);
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    this.resetDefaults();
  };

  Store.prototype.exportData = function () {
    var data = Object.assign({}, this.state, {
      items: this.state.items.filter(isOwn),
      projects: this.state.projects.filter(isOwn),
      projectPhases: this.getProjectPhases()
    });
    delete data.sharedClients;
    return JSON.stringify(data, null, 2);
  };

  Store.prototype.importData = function (jsonString) {
    try {
      var parsed = JSON.parse(jsonString);
      if (!parsed || !Array.isArray(parsed.projects) || !Array.isArray(parsed.items)) {
        throw new Error(I18n.t("store.006"));
      }
      // Ids and colors end up inside HTML attributes.
      var safeId = /^[A-Za-z0-9_-]{1,64}$/;
      var rows = parsed.projects.concat(parsed.items, parsed.clients || [], parsed.categories || []);
      var badPhase = (parsed.projectPhases || []).some(function (p) { return !p || !isFinite(Number(p.id)); });
      var unsafe = badPhase || rows.some(function (row) {
        return !row || !safeId.test(String(row.id)) || (row.color && !/^#[0-9a-fA-F]{3,8}$/.test(row.color));
      });
      if (unsafe) {
        throw new Error(I18n.t("store.007"));
      }
      this.state = {
        version: 2,
        theme: parsed.theme || "auto",
        weekStartDay: parsed.weekStartDay || localStorage.getItem(WEEK_START_KEY) || "saturday",
        clients: Array.isArray(parsed.clients) ? parsed.clients : [],
        projects: parsed.projects,
        items: parsed.items,
        categories: Array.isArray(parsed.categories) ? parsed.categories : JSON.parse(JSON.stringify(T.DEFAULT_CATEGORIES || []))
      };
      // Queue the imported rows so they reach the server too.
      var imported = this.state;
      [["category", imported.categories], ["client", imported.clients], ["project", imported.projects], ["item", imported.items]]
        .forEach(function (group) {
          group[1].forEach(function (row) { syncEnqueue(group[0], row.id, "create", row); });
        });
      if (Array.isArray(parsed.projectPhases)) this.saveProjectPhases(parsed.projectPhases);
      this._notify();
      return { success: true };
    } catch (e) {
      return { success: false, error: e.message };
    }
  };

  Store.prototype.resetDefaults = function () {
    this.state = T.getInitialSeedData();
    this.state.weekStartDay = "saturday";
    this._notify();
  };

  global.StudioStore = new Store();
})(window);
