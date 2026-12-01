(function (global) {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    var app = new global.StudioAppClass();
    app.init();
    global.StudioApp = app;
  });
})(window);
