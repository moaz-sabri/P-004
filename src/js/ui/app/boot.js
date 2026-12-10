(function (global) {
  "use strict";

  document.addEventListener("DOMContentLoaded", function () {
    var app = new global.StudioAppClass();
    app.init();
    global.StudioApp = app;
    // Opening a page fetches what changed elsewhere, including what the family shared.
    if (global.StudioSync) global.StudioSync.sync().catch(function (error) {
      console.warn("[sync] sync on open failed", error);
    });
  });
})(window);
