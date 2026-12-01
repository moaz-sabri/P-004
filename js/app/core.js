/**
 * Main Application Controller (Universal, Multi-Page, 100% Local, Offline-First & MySQL Sync)
 */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var S = global.StudioStore;
  var N = global.StudioNotifications;
  var M = global.StudioModalView;
  var StatsV = global.StudioStatsView;
  var AgendaV = global.StudioAgendaView;
  var KanbanV = global.StudioKanbanView;
  var EntitiesV = global.StudioEntitiesView || global.StudioClientsView;
  var CW = global.StudioCalendarWeek;
  var Sync = global.StudioSync;
  var Auth = global.StudioAuth;
  var AuthGate = global.StudioAuthGate;

  function App() {
    this.page = document.body.dataset.page || "agenda";
    this.activeFilter = localStorage.getItem("studio_agenda_filter") || "all";
    this.searchQuery = "";
    this.projectFilter = new URLSearchParams(window.location.search).get("project") || "";
    this.draggedProjectId = null;
    this.deferredInstallPrompt = null;

    this.dom = {
      todayDate: document.getElementById("todayDate"),
      statsContainer: document.getElementById("statsContainer"),
      viewContainer: document.getElementById("viewContainer"),
      searchInput: document.getElementById("searchInput"),
      searchClear: document.getElementById("searchClear"),
      themeToggleBtn: document.getElementById("themeToggleBtn"),
      notifBtn: document.getElementById("notifBtn"),
      notifBadge: document.getElementById("notifBadge"),
      installAppBtn: document.getElementById("installAppBtn"),
      backupBtn: document.getElementById("backupBtn"),
      speedDialContainer: document.getElementById("speedDialContainer"),
      speedDialTrigger: document.getElementById("speedDialTrigger"),
      speedDialBackdrop: document.getElementById("speedDialBackdrop"),
      taskForm: document.getElementById("taskForm"),
      projectForm: document.getElementById("projectForm"),
      confirmActionBtn: document.getElementById("confirmActionBtn"),
      exportDataBtn: document.getElementById("exportDataBtn"),
      importDataInput: document.getElementById("importDataInput"),
      requestPermBtn: document.getElementById("requestPermBtn"),
      testChimeBtn: document.getElementById("testChimeBtn"),
      testNotifBtn: document.getElementById("testNotifBtn"),
      // New Sync & Auth Elements
      syncStatusBtn: document.getElementById("syncStatusBtn"),
      syncStatusBullet: document.getElementById("syncStatusBullet"),
      syncStatusText: document.getElementById("syncStatusText"),
      conflictAlertBtn: document.getElementById("conflictAlertBtn"),
      conflictAlertCount: document.getElementById("conflictAlertCount"),
      userProfileBtn: document.getElementById("userProfileBtn"),
      userProfileName: document.getElementById("userProfileName"),
      // Settings specific elements
      settingsWeekStartSelect: document.getElementById("settingsWeekStartSelect"),
      openChangeLogBtn: document.getElementById("openChangeLogBtn"),
      settingsSyncNowBtn: document.getElementById("settingsSyncNowBtn"),
      settingsAuthManageBtn: document.getElementById("settingsAuthManageBtn")
    };
  }

  global.StudioAppClass = App;
})(window);
