/* global I18n */
/** Category manager */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var T = global.StudioTemplates;
  var ModalManager = global.StudioModalClass;

  ModalManager.prototype.openCategoryManagerModal = function (editCatId) {
    var dialog = document.getElementById("categoryManagerDialog");
    if (!dialog) return;

    this.renderCategorySwatches();
    this.renderCategoryList();

    if (editCatId) {
      this.editCategory(editCatId);
    } else {
      this.cancelEditCategory();
    }

    dialog.showModal();
  };

  ModalManager.prototype.renderCategorySwatches = function () {
    var swatchesContainer = document.getElementById("catColorSwatches");
    if (!swatchesContainer) return;

    var colors = (T.CATEGORY_COLORS && T.CATEGORY_COLORS.length > 0)
      ? T.CATEGORY_COLORS
      : [
        { name: I18n.t("categories.001"), hex: "#1f6355" },
        { name: I18n.t("categories.002"), hex: "#2563eb" },
        { name: I18n.t("categories.003"), hex: "#0284c7" },
        { name: I18n.t("categories.004"), hex: "#16a34a" },
        { name: I18n.t("categories.005"), hex: "#d97706" },
        { name: I18n.t("categories.006"), hex: "#966a24" },
        { name: I18n.t("categories.007"), hex: "#7c3aed" },
        { name: I18n.t("categories.008"), hex: "#e11d48" },
        { name: I18n.t("categories.009"), hex: "#ea580c" },
        { name: I18n.t("categories.010"), hex: "#475569" }
      ];

    var self = this;
    swatchesContainer.innerHTML = colors.map(function (c) {
      var isSelected = self.selectedColor.toLowerCase() === c.hex.toLowerCase();
      return '<button type="button" class="color-swatch-btn ' + (isSelected ? "is-selected" : "") + '" data-color="' + c.hex + '" style="background-color:' + c.hex + ';" title="' + c.name + '"></button>';
    }).join("");
  };

  ModalManager.prototype.selectCategoryColor = function (hex) {
    if (!hex) return;
    this.selectedColor = hex;
    var swatches = document.querySelectorAll("#catColorSwatches .color-swatch-btn");
    for (var i = 0; i < swatches.length; i++) {
      var btnHex = swatches[i].getAttribute("data-color");
      if (btnHex && btnHex.toLowerCase() === hex.toLowerCase()) {
        swatches[i].classList.add("is-selected");
      } else {
        swatches[i].classList.remove("is-selected");
      }
    }
    var customPicker = document.getElementById("catCustomColor");
    if (customPicker) {
      customPicker.value = hex;
    }
  };

  ModalManager.prototype.renderCategoryList = function () {
    var listContainer = document.getElementById("catItemsList");
    if (!listContainer) return;

    var S = global.StudioStore;
    var categories = S.getCategories ? S.getCategories() : [];
    var allItems = S.getItems();

    if (categories.length === 0) {
      listContainer.innerHTML = '<div style="text-align:center; padding:16px; color:var(--ink-muted); font-size:0.88rem;">' + I18n.t("categories.011") + '</div>';
      return;
    }

    listContainer.innerHTML = categories.map(function (cat) {
      var count = allItems.filter(function (i) { return i.kind === cat.id; }).length;
      var bg = U.hexToRgba(cat.color || "#1f6355", 0.12);
      var border = U.hexToRgba(cat.color || "#1f6355", 0.28);
      var isTaskDefault = cat.id === "general";

      return [
        '<div class="cat-item-card" data-cat-id="' + cat.id + '">',
        '  <div class="cat-item-info">',
        '    <span class="cat-item-badge" style="background-color:' + bg + '; color:' + (cat.color || "#1f6355") + '; border: 1px solid ' + border + ';">',
        '      <span style="width:8px; height:8px; border-radius:50%; background-color:' + (cat.color || "#1f6355") + ';"></span>',
        '      <span>' + U.escapeHtml(cat.label) + '</span>',
        '    </span>',
        '    <span class="cat-task-count">' + (count > 0 ? (count + " " + I18n.t("categories.012")) : I18n.t("categories.013")) + '</span>',
        '  </div>',
        '  <div class="cat-item-actions">',
        '    <button type="button" class="task-action-btn" data-cat-action="edit" data-id="' + cat.id + '" title="' + I18n.t("categories.014") + '">',
        '      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
        '    </button>',
        isTaskDefault ? '' : [
          '    <button type="button" class="task-action-btn btn-delete" data-cat-action="delete" data-id="' + cat.id + '" title="' + I18n.t("categories.015") + '">',
          '      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>',
          '    </button>'
        ].join(""),
        '  </div>',
        '</div>'
      ].join("");
    }).join("");
  };

  ModalManager.prototype.editCategory = function (catId) {
    var S = global.StudioStore;
    var cat = S.getCategory(catId);
    if (!cat) return;

    this.editingCategoryId = catId;
    var nameInp = document.getElementById("catNameInput");
    if (nameInp) {
      nameInp.value = cat.isDefault ? I18n.defaultLabel("category." + cat.id, cat.label) : cat.label;
      nameInp.focus();
    }

    this.selectCategoryColor(cat.color || "#1f6355");

    var submitBtn = document.getElementById("catSubmitBtn");
    if (submitBtn) {
      submitBtn.innerHTML = '<span>' + I18n.t("categories.016") + '</span>';
    }

    var cancelBtn = document.getElementById("catCancelEditBtn");
    if (cancelBtn) {
      cancelBtn.style.display = "inline-flex";
    }

    var formTitle = document.getElementById("catFormTitle");
    if (formTitle) {
      formTitle.textContent = I18n.t("categories.017") + " " + cat.label;
    }
  };

  ModalManager.prototype.cancelEditCategory = function () {
    this.editingCategoryId = null;
    var nameInp = document.getElementById("catNameInput");
    if (nameInp) nameInp.value = "";

    this.selectCategoryColor("#1f6355");

    var submitBtn = document.getElementById("catSubmitBtn");
    if (submitBtn) {
      submitBtn.innerHTML = '<span>' + I18n.t("categories.018") + '</span>';
    }

    var cancelBtn = document.getElementById("catCancelEditBtn");
    if (cancelBtn) {
      cancelBtn.style.display = "none";
    }

    var formTitle = document.getElementById("catFormTitle");
    if (formTitle) {
      formTitle.textContent = I18n.t("categories.019");
    }
  };

  ModalManager.prototype.saveCategoryFromForm = function () {
    var nameInp = document.getElementById("catNameInput");
    var label = nameInp ? nameInp.value.trim() : "";
    if (!label) {
      this.showToast(I18n.t("categories.020"), "error");
      if (nameInp) nameInp.focus();
      return;
    }

    var S = global.StudioStore;
    var color = this.selectedColor || "#1f6355";

    if (this.editingCategoryId) {
      S.updateCategory(this.editingCategoryId, { label: label, color: color });
      this.showToast(I18n.t("categories.021") + ' "' + label + '" ' + I18n.t("categories.022"), "success");
    } else {
      S.addCategory({ label: label, color: color });
      this.showToast(I18n.t("categories.023") + ' "' + label + '" ' + I18n.t("categories.022"), "success");
    }

    this.cancelEditCategory();
    this.renderCategoryList();
    if (global.StudioApp && typeof global.StudioApp.render === "function") {
      global.StudioApp.render();
    }
  };

  ModalManager.prototype.deleteCategoryWithConfirm = function (catId) {
    var S = global.StudioStore;
    var cat = S.getCategory(catId);
    if (!cat) return;

    if (catId === "general") {
      this.showToast(I18n.t("categories.024"), "error");
      return;
    }

    var self = this;
    var count = S.getItems().filter(function (i) { return i.kind === catId; }).length;

    var message = count > 0
      ? I18n.t("categories.025") + ' (' + count + ') ' + I18n.t("categories.026") + ' "' + I18n.t("store.005") + '" ' + I18n.t("categories.027")
      : I18n.t("categories.028") + ' "' + cat.label + '"' + I18n.t("events.014");

    this.openConfirmModal({
      title: I18n.t("categories.029"),
      message: message,
      confirmText: I18n.t("categories.015"),
      onConfirm: function () {
        S.deleteCategory(catId, "general");
        self.renderCategoryList();
        self.showToast(I18n.t("categories.030") + ' "' + cat.label + '"', "info");
        if (global.StudioApp && typeof global.StudioApp.render === "function") {
          global.StudioApp.render();
        }
      }
    });
  };

  ModalManager.prototype.resetCategoriesWithConfirm = function () {
    var self = this;
    this.openConfirmModal({
      title: I18n.t("categories.031"),
      message: I18n.t("categories.032"),
      confirmText: I18n.t("categories.033"),
      onConfirm: function () {
        global.StudioStore.resetCategories();
        self.cancelEditCategory();
        self.renderCategoryList();
        self.showToast(I18n.t("categories.034"), "success");
        if (global.StudioApp && typeof global.StudioApp.render === "function") {
          global.StudioApp.render();
        }
      }
    });
  };
})(window);
