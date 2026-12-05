/**
 * Modal & Toast Views (Universal & Local)
 */
(function (global) {
  "use strict";


  function ModalManager() {
    this.editItemId = null;
    this.editProjectId = null;
    this.confirmCallback = null;
    this.selectedColor = "#1f6355";
    this.editingCategoryId = null;
  }

  global.StudioModalClass = ModalManager;
})(window);
