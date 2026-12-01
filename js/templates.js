
/**
 * Project Phases, Task Types, and Default Templates (100% Local)
 * Generic Project Management Templates
 */
(function (global) {
  "use strict";

  var U = global.StudioUtils || {};

  var PHASES = [
    { id: 0, key: "planning", label: "التخطيط", done: false },
    { id: 1, key: "preparation", label: "التحضير", done: false },
    { id: 2, key: "execution", label: "التنفيذ", done: false },
    { id: 3, key: "review", label: "المراجعة", done: true },
    { id: 4, key: "completion", label: "الإنجاز", done: true }
  ];

  var DEFAULT_CATEGORIES = [
    { id: "general", label: "عام", color: "#475569", colorClass: "tag-custom", isDefault: true },
    { id: "work", label: "عمل", color: "#2563eb", colorClass: "tag-custom", isDefault: true },
    { id: "family", label: "عائلة", color: "#e11d48", colorClass: "tag-custom", isDefault: true },
    { id: "health", label: "صحة", color: "#0d9488", colorClass: "tag-custom", isDefault: true },
    { id: "study", label: "دراسة", color: "#7c3aed", colorClass: "tag-custom", isDefault: true },
    { id: "finance", label: "مالية", color: "#16a34a", colorClass: "tag-custom", isDefault: true }
  ];

  var CATEGORY_COLORS = [
    { name: "أخضر هادئ", hex: "#1f6355" },
    { name: "أزرق ملكي", hex: "#2563eb" },
    { name: "سماوي", hex: "#0284c7" },
    { name: "زمردي", hex: "#16a34a" },
    { name: "كهرماني", hex: "#d97706" },
    { name: "نحاسي", hex: "#966a24" },
    { name: "بنفسجي", hex: "#7c3aed" },
    { name: "وردي", hex: "#e11d48" },
    { name: "مرجاني", hex: "#ea580c" },
    { name: "رمادي", hex: "#475569" }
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
