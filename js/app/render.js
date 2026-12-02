/** Theme, page rendering and undo */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var S = global.StudioStore;
  var M = global.StudioModalView;
  var StatsV = global.StudioStatsView;
  var AgendaV = global.StudioAgendaView;
  var KanbanV = global.StudioKanbanView;
  var EntitiesV = global.StudioEntitiesView || global.StudioClientsView;
  var AuthGate = global.StudioAuthGate;
  var App = global.StudioAppClass;

  App.prototype.initTheme = function () {
    var savedTheme = S.getTheme();
    this.applyTheme(savedTheme);
  };

  App.prototype.applyTheme = function (theme) {
    if (theme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    } else if (theme === "light") {
      document.documentElement.setAttribute("data-theme", "light");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
  };

  App.prototype.toggleTheme = function () {
    var current = S.getTheme();
    var nextTheme = "dark";
    if (current === "light") {
      nextTheme = "dark";
    } else if (current === "dark") {
      nextTheme = "light";
    } else {
      var isSystemDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
      nextTheme = isSystemDark ? "light" : "dark";
    }

    S.setTheme(nextTheme);
    this.applyTheme(nextTheme);
    M.showToast(nextTheme === "dark" ? I18n.t("events.055") : I18n.t("events.054"), "info");
  };

  /* ------------------------------------------------------------------------
     Rendering Current Page
     ------------------------------------------------------------------------ */

  App.prototype.render = function () {
    if (AuthGate && AuthGate.shouldLock()) {
      AuthGate.checkGate();
      return;
    }

    if (StatsV) {
      StatsV.renderStats(this.dom.statsContainer, this.dom.todayDate);
    }

    if (this.page === "agenda" && AgendaV && this.dom.viewContainer) {
      this.dom.viewContainer.innerHTML = AgendaV.renderAgendaView({
        activeFilter: this.activeFilter,
        searchQuery: this.searchQuery,
        projectId: this.projectFilter
      });
    } else if (this.page === "kanban" && KanbanV && this.dom.viewContainer) {
      this.dom.viewContainer.innerHTML = KanbanV.renderKanbanView({
        searchQuery: this.searchQuery
      });

      var board = document.getElementById("kanbanBoard");
      if (board && window.innerWidth <= 768) {
        board.addEventListener("scroll", U.debounce(function () {
          var cols = board.querySelectorAll("[data-phase-col]");
          var boardRect = board.getBoundingClientRect();
          var boardCenter = boardRect.left + boardRect.width / 2;
          var closestPhase = null;
          var minDistance = Infinity;

          cols.forEach(function (col) {
            var colRect = col.getBoundingClientRect();
            var colCenter = colRect.left + colRect.width / 2;
            var dist = Math.abs(boardCenter - colCenter);
            if (dist < minDistance) {
              minDistance = dist;
              closestPhase = col.dataset.phaseCol;
            }
          });

          if (closestPhase !== null) {
            var tabs = document.querySelectorAll("[data-phase-tab]");
            tabs.forEach(function (t) {
              t.classList.toggle("is-active", t.dataset.phaseTab === closestPhase);
            });
          }
        }, 60), { passive: true });
      }
    } else if ((this.page === "clients" || this.page === "entities" || this.page === "projects") && EntitiesV && this.dom.viewContainer) {
      this.dom.viewContainer.innerHTML = (EntitiesV.renderEntitiesView || EntitiesV.renderClientsView)({
        searchQuery: this.searchQuery,
        projectOnly: this.page === "projects"
      });
    }

    if (this.dom.searchClear) {
      if (this.searchQuery) {
        this.dom.searchClear.classList.add("visible");
      } else {
        this.dom.searchClear.classList.remove("visible");
      }
    }
  };

  App.prototype.offerUndo = function (message, undoCallback) {
    var existing = document.getElementById("undo-toast");
    if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
    var toast = document.createElement("div");
    toast.id = "undo-toast";
    toast.className = "toast toast-info undo-toast";
    toast.innerHTML = '<span>' + U.escapeHtml(message) + '</span><button type="button" class="btn btn-secondary btn-sm" id="undoActionBtn">' + I18n.t("render.001") + '</button>';
    var container = document.getElementById("toast-container");
    if (!container) {
      container = document.createElement("div");
      container.id = "toast-container";
      document.body.appendChild(container);
    }
    container.appendChild(toast);
    var closed = false;
    var close = function () {
      if (closed) return;
      closed = true;
      if (toast.parentNode) toast.parentNode.removeChild(toast);
    };
    toast.querySelector("#undoActionBtn").addEventListener("click", function () {
      undoCallback();
      close();
      M.showToast(I18n.t("render.002"), "success");
    });
    setTimeout(close, 6500);
  };

  /* ------------------------------------------------------------------------
     Event Bindings
     ------------------------------------------------------------------------ */
})(window);
