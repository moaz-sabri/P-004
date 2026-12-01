/** Reminders that arrive while the app is closed (Web Push), on the settings page */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var LEADS = [[15, "ربع ساعة"], [30, "نصف ساعة"], [60, "ساعة"], [120, "ساعتين"], [1440, "يوم"]];

  function supported() {
    return window.isSecureContext && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  }

  function request(body) {
    var Auth = global.StudioAuth;
    var options = {
      method: body ? "POST" : "GET",
      headers: { "Authorization": "Bearer " + Auth.getToken() },
      credentials: "include"
    };
    if (body) {
      options.headers["Content-Type"] = "application/json";
      options.headers["X-CSRF-Token"] = Auth.getCsrfToken ? Auth.getCsrfToken() : "";
      options.body = JSON.stringify(body);
    }
    return U.safeFetchJson("/api/push", options).then(function (data) {
      if (!data || !data.success) throw new Error((data && data.error) || "تعذر تنفيذ الطلب");
      return data;
    });
  }

  function currentSubscription() {
    return navigator.serviceWorker.ready.then(function (registration) {
      return registration.pushManager.getSubscription();
    });
  }

  function keyBytes(base64url) {
    var text = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
    return Uint8Array.from(text, function (c) { return c.charCodeAt(0); });
  }

  function enable() {
    return Notification.requestPermission().then(function (permission) {
      if (permission !== "granted") throw new Error("اسمح بالإشعارات من إعدادات المتصفح");
      return Promise.all([request(), navigator.serviceWorker.ready]);
    }).then(function (results) {
      var manager = results[1].pushManager;
      // A subscription made with an older server key cannot be reused.
      return manager.getSubscription()
        .then(function (old) { return old && old.unsubscribe(); })
        .then(function () {
          return manager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(results[0].public_key) });
        });
    }).then(function (subscription) {
      return request({
        action: "subscribe",
        endpoint: subscription.endpoint,
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone
      });
    });
  }

  function disable() {
    return currentSubscription().then(function (subscription) {
      if (!subscription) return null;
      return request({ action: "unsubscribe", endpoint: subscription.endpoint })
        .then(function () { return subscription.unsubscribe(); });
    });
  }

  /** Used on sign-out: the push service then reports the device gone and the server drops it. */
  function forget() {
    if (!supported()) return;
    navigator.serviceWorker.getRegistration()
      .then(function (registration) { return registration && registration.pushManager.getSubscription(); })
      .then(function (subscription) { return subscription && subscription.unsubscribe(); })
      .catch(function () {});
  }

  function toast(message, type) {
    global.StudioModalView.showToast(message, type);
  }

  function refresh(box) {
    currentSubscription().then(function (subscription) {
      var on = !!subscription && Notification.permission === "granted";
      box.querySelector("[data-push=enable]").hidden = on;
      box.querySelector("[data-push=disable]").hidden = !on;
      box.querySelector("[data-push=test]").hidden = !on;
    });
  }

  function run(action) {
    if (action === "enable") return enable().then(function () { toast("فُعّلت التذكيرات على هذا الجهاز", "success"); });
    if (action === "disable") return disable().then(function () { toast("أُوقفت التذكيرات على هذا الجهاز", "info"); });
    return request({ action: "test" }).then(function (data) {
      toast(data.delivered ? "أُرسل تذكير تجريبي" : "لم تقبل خدمة الإشعارات الإرسال", data.delivered ? "success" : "error");
    });
  }

  function createBox(card) {
    var box = document.createElement("div");
    box.id = "reminderBox";
    card.appendChild(box);
    box.addEventListener("click", function (e) {
      var button = e.target.closest("[data-push]");
      if (!button) return;
      button.disabled = true;
      run(button.dataset.push)
        .catch(function (error) { toast(error.message, "error"); })
        .then(function () {
          button.disabled = false;
          refresh(box);
        });
    });
    box.addEventListener("change", function (e) {
      if (e.target.id === "reminderLead") global.StudioStore.setReminderLead(Number(e.target.value));
    });
    return box;
  }

  function button(action, label, style) {
    return '<button type="button" class="btn ' + style + ' btn-sm" data-push="' + action + '"' +
      (action === "enable" ? "" : " hidden") + '>' + label + '</button>';
  }

  function render(user) {
    var anchor = document.getElementById("requestPermBtn");
    if (!anchor) return;
    var box = document.getElementById("reminderBox") || createBox(anchor.closest(".setting-card"));
    var note = !user ? "التذكير والتطبيق مغلق يحتاج إلى حساب."
      : !supported() ? "هذا المتصفح لا يدعم التذكير والتطبيق مغلق. يلزم HTTPS، وعلى iPhone أضف التطبيق إلى الشاشة الرئيسية أولاً." : "";
    // One enable button and one test button: these replace the in-app-only pair.
    ["requestPermBtn", "testNotifBtn"].forEach(function (id) {
      var old = document.getElementById(id);
      if (old) old.hidden = !note;
    });
    if (note) {
      box.innerHTML = '<div class="setting-status-box">' + note + '</div>';
      return;
    }
    var lead = global.StudioStore.getReminderLead();
    box.innerHTML = '<div class="family-form"><label for="reminderLead">ذكّرني قبل الموعد بـ</label>' +
      '<select class="form-control" id="reminderLead">' + LEADS.map(function (pair) {
        return '<option value="' + pair[0] + '"' + (pair[0] === lead ? " selected" : "") + '>' + pair[1] + '</option>';
      }).join("") + '</select></div>' +
      '<div class="setting-action-row">' + button("enable", "تفعيل التذكير والتطبيق مغلق", "") +
      button("test", "تذكير تجريبي", "btn-secondary") + button("disable", "إيقاف على هذا الجهاز", "btn-secondary") + '</div>';
    refresh(box);
  }

  global.StudioReminders = { render: render, forget: forget };
})(window);
