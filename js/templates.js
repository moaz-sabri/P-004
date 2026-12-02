
/**
 * Project Phases, Task Types, and Default Templates (100% Local)
 * Generic Project Management Templates
 */
(function (global) {
  "use strict";

  var U = global.StudioUtils || {};

  var PHASES = [
    { id: 0, key: "planning", label: I18n.t("phase.planning"), done: false },
    { id: 1, key: "preparation", label: I18n.t("phase.preparation"), done: false },
    { id: 2, key: "execution", label: I18n.t("phase.execution"), done: false },
    { id: 3, key: "review", label: I18n.t("phase.review"), done: true },
    { id: 4, key: "completion", label: I18n.t("phase.completion"), done: true }
  ];

  var DEFAULT_CATEGORIES = [
    { id: "general", label: I18n.t("category.general"), color: "#475569", colorClass: "tag-custom", isDefault: true },
    { id: "work", label: I18n.t("category.work"), color: "#2563eb", colorClass: "tag-custom", isDefault: true },
    { id: "family", label: I18n.t("category.family"), color: "#e11d48", colorClass: "tag-custom", isDefault: true },
    { id: "health", label: I18n.t("category.health"), color: "#0d9488", colorClass: "tag-custom", isDefault: true },
    { id: "study", label: I18n.t("category.study"), color: "#7c3aed", colorClass: "tag-custom", isDefault: true },
    { id: "finance", label: I18n.t("category.finance"), color: "#16a34a", colorClass: "tag-custom", isDefault: true }
  ];

  var CATEGORY_COLORS = [
    { name: I18n.t("color.01"), hex: "#1f6355" },
    { name: I18n.t("color.02"), hex: "#2563eb" },
    { name: I18n.t("color.03"), hex: "#0284c7" },
    { name: I18n.t("color.04"), hex: "#16a34a" },
    { name: I18n.t("color.05"), hex: "#d97706" },
    { name: I18n.t("color.06"), hex: "#966a24" },
    { name: I18n.t("color.07"), hex: "#7c3aed" },
    { name: I18n.t("color.08"), hex: "#e11d48" },
    { name: I18n.t("color.09"), hex: "#ea580c" },
    { name: I18n.t("color.10"), hex: "#475569" }
  ];

  function getInitialSeedData() {
    var generateId = U.generateId || function () {
      return Math.random().toString(36).slice(2, 9);
    };

    var getTodayIso = U.getTodayIso || function () {
      return new Date().toISOString().slice(0, 10);
    };

    var addDaysIso = U.addDaysIso || function (n) {
      var d = new Date();
      d.setDate(d.getDate() + n);
      return d.toISOString().slice(0, 10);
    };

    return {
      version: 3,
      theme: "auto",
      clients: [],

      projects: [],
      items: [],

      categories: JSON.parse(JSON.stringify(DEFAULT_CATEGORIES))
    };
  }

  global.StudioTemplates = {
    PHASES: PHASES,
    DEFAULT_CATEGORIES: DEFAULT_CATEGORIES,
    CATEGORY_COLORS: CATEGORY_COLORS,
    getInitialSeedData: getInitialSeedData
  };

})(window);
