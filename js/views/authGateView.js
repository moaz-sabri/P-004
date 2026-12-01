/**
 * Studio Planner - Auth Gate View (Mandatory Login / Register on Web)
 * Prevents using the site online/on web without an account.
 * When authenticated, claims and associates local offline data to the registered user.
 */
(function (global) {
  "use strict";

  var U = global.StudioUtils;

  function AuthGateView() {
    this.container = null;
    this.activeTab = "login"; // 'login' | 'register'
  }

  AuthGateView.prototype.init = function () {
    this.container = document.getElementById("authGateContainer");
    if (!this.container) {
      this.container = document.createElement("div");
      this.container.id = "authGateContainer";
      var mainNav = document.querySelector(".main-nav");
      var appContainer = document.querySelector(".app-container");
      if (mainNav && mainNav.parentNode) {
        mainNav.parentNode.insertBefore(this.container, mainNav);
      } else if (appContainer) {
        appContainer.appendChild(this.container);
      }
    }
    this.checkGate();
  };

  // Set when the user chose to work without an account on this device.
  var GUEST_KEY = "studio_guest";

  /** On the web the app asks for an account first, unless the user chose to stay local. */
  AuthGateView.prototype.shouldLock = function () {
    var Auth = global.StudioAuth;
    if (!Auth || Auth.isLoggedIn()) return false;
    if (window.location.protocol === "file:" || !navigator.onLine) return false;
    return localStorage.getItem(GUEST_KEY) !== "1";
  };

  AuthGateView.prototype.checkGate = function () {
    if (!this.container) {
      this.container = document.getElementById("authGateContainer");
    }

    if (this.shouldLock()) {
      document.body.classList.add("auth-locked");
      if (this.container) {
        this.container.style.display = "block";
        this.render();
      }
    } else {
      document.body.classList.remove("auth-locked");
      if (this.container) {
        this.container.style.display = "none";
        this.container.innerHTML = "";
      }
    }
  };

  AuthGateView.prototype.render = function () {
    if (!this.container) return;

    var S = global.StudioStore;
    var localProjectsCount = S ? S.getProjects().length : 0;
    var localItemsCount = S ? S.getItems().length : 0;
    var totalLocalRecords = localProjectsCount + localItemsCount;

    var html = [
      '<div class="auth-gate-wrapper">',
      '  <div class="auth-gate-card">',
      '    <div class="auth-gate-header">',
      '      <div class="auth-gate-icon">',
      '        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">',
      '          <path d="M12 2L2 7l10 5 10-5-10-5z"/>',
      '          <path d="M2 17l10 5 10-5"/>',
      '          <path d="M2 12l10 5 10-5"/>',
      '        </svg>',
      '      </div>',
      '      <h2 class="auth-gate-title">دفتر</h2>',
      '      <p class="auth-gate-subtitle">مواعيدك ومهامك ومشاريعك</p>',
      '    </div>',

      '    <div class="auth-gate-notice">',
      '      <div class="auth-notice-icon">🔒</div>',
      '      <div class="auth-notice-text">',
      '        <strong>مرحباً بك!</strong> الحساب يحفظ خطتك ويزامنها بين أجهزتك.',
      '      </div>',
      '    </div>',

      (totalLocalRecords > 0 ? [
        '<div class="auth-local-claim-box">',
        '  <span class="claim-icon">✨</span>',
        '  <div class="claim-text">',
        '    تم العثور على <strong>' + totalLocalRecords + '</strong> من المهام والمشاريع على هذا الجهاز.',
        '    <strong>سيتم تلقائياً حفظها ونقلها إلى حسابك</strong> فور تسجيل الدخول.',
        '  </div>',
        '</div>'
      ].join("") : ""),

      '    <div class="auth-tabs">',
      '      <button type="button" class="auth-tab-btn ' + (this.activeTab === "login" ? "active" : "") + '" id="gateTabLogin">',
      '        تسجيل الدخول',
      '      </button>',
      '      <button type="button" class="auth-tab-btn ' + (this.activeTab === "register" ? "active" : "") + '" id="gateTabRegister">',
      '        إنشاء حساب جديد',
      '      </button>',
      '    </div>',

      '    <div id="gateErrorBox" class="auth-error-msg" style="display:none;"></div>',

      // Login Form
      '    <form id="gateLoginForm" novalidate style="' + (this.activeTab === "login" ? "" : "display:none;") + '">',
      '      <div class="form-group">',
      '        <label for="gateLoginUser">اسم المستخدم <span style="color:var(--color-late)">*</span></label>',
      '        <input type="text" id="gateLoginUser" class="form-control" autocomplete="username" placeholder="اسم المستخدم">',
      '      </div>',
      '      <div class="form-group">',
      '        <label for="gateLoginPass">كلمة المرور <span style="color:var(--color-late)">*</span></label>',
      '        <input type="password" id="gateLoginPass" class="form-control" autocomplete="current-password" placeholder="••••••••">',
      '      </div>',
      '      <button type="submit" class="btn btn-block" style="padding: 12px; font-size: 1rem; margin-top: 14px;" id="gateLoginSubmitBtn">',
      '        <span>دخول إلى دفتر ومزامنة البيانات</span>',
      '      </button>',
      '    </form>',

      // Register Form
      '    <form id="gateRegisterForm" novalidate style="' + (this.activeTab === "register" ? "" : "display:none;") + '">',
      '      <div class="form-group">',
      '        <label for="gateRegName">اسمك (اختياري)</label>',
      '        <input type="text" id="gateRegName" class="form-control" placeholder="مثال: صبري">',
      '      </div>',
      '      <div class="form-group">',
      '        <label for="gateRegUser">اسم المستخدم (بالأحرف والارقام) <span style="color:var(--color-late)">*</span></label>',
      '        <input type="text" id="gateRegUser" class="form-control" autocomplete="username" placeholder="مثال: designer1">',
      '      </div>',
      '      <div class="form-group">',
      '        <label for="gateRegPass">كلمة المرور (6 أحرف على الأقل) <span style="color:var(--color-late)">*</span></label>',
      '        <input type="password" id="gateRegPass" class="form-control" autocomplete="new-password" placeholder="••••••••">',
      '      </div>',
      '      <button type="submit" class="btn btn-block" style="padding: 12px; font-size: 1rem; margin-top: 14px;" id="gateRegSubmitBtn">',
      '        <span>إنشاء حساب جديد وحفظ البيانات</span>',
      '      </button>',
      '    </form>',

      '    <button type="button" class="btn btn-secondary btn-block" id="gateGuestBtn" style="margin-top: 10px;">المتابعة بدون حساب</button>',
      '    <p class="gate-guest-note">تبقى بياناتك على هذا الجهاز فقط، دون مزامنة. وتنتقل إلى حسابك إن سجّلت لاحقاً.</p>',
      '  </div>',
      '</div>'
    ].join("");

    this.container.innerHTML = html;
    this.bindEvents();
  };

  AuthGateView.prototype.bindEvents = function () {
    var self = this;
    var Auth = global.StudioAuth;
    var M = global.StudioModalView;

    var tabLogin = document.getElementById("gateTabLogin");
    var tabReg = document.getElementById("gateTabRegister");
    var formLogin = document.getElementById("gateLoginForm");
    var formReg = document.getElementById("gateRegisterForm");
    var errBox = document.getElementById("gateErrorBox");

    function clearInputErrors() {
      var inputs = document.querySelectorAll("#authGateContainer .form-control");
      inputs.forEach(function (inp) {
        inp.style.borderColor = "";
      });
    }

    function markInputError(inputId, msg) {
      clearInputErrors();
      var input = document.getElementById(inputId);
      if (input) {
        input.style.borderColor = "var(--color-late)";
        input.focus();
      }
      showError(msg);
    }

    function showError(msg) {
      if (errBox) {
        errBox.textContent = msg;
        errBox.style.display = "block";
      }
    }

    function hideError() {
      clearInputErrors();
      if (errBox) {
        errBox.textContent = "";
        errBox.style.display = "none";
      }
    }

    // PWA Install Button Handler
    var guestBtn = document.getElementById("gateGuestBtn");
    if (guestBtn) {
      guestBtn.addEventListener("click", function () {
        localStorage.setItem(GUEST_KEY, "1");
        self.checkGate();
        if (global.StudioAppInstance) global.StudioAppInstance.render();
        if (M) M.showToast("بياناتك محفوظة على هذا الجهاز فقط. يمكنك إنشاء حساب لاحقاً.", "info", 5000);
      });
    }

    if (tabLogin && tabReg) {
      tabLogin.addEventListener("click", function () {
        self.activeTab = "login";
        tabLogin.classList.add("active");
        tabReg.classList.remove("active");
        if (formLogin) formLogin.style.display = "";
        if (formReg) formReg.style.display = "none";
        hideError();
      });

      tabReg.addEventListener("click", function () {
        self.activeTab = "register";
        tabReg.classList.add("active");
        tabLogin.classList.remove("active");
        if (formReg) formReg.style.display = "";
        if (formLogin) formLogin.style.display = "none";
        hideError();
      });
    }

    if (formLogin) {
      formLogin.addEventListener("submit", function (e) {
        e.preventDefault();
        hideError();
        var submitBtn = document.getElementById("gateLoginSubmitBtn");
        var u = (document.getElementById("gateLoginUser").value || "").trim();
        var p = (document.getElementById("gateLoginPass").value || "").trim();

        // Friendly Input Validation
        if (!u) {
          markInputError("gateLoginUser", "يرجى كتابة اسم المستخدم أولاً.");
          return;
        }
        if (!p) {
          markInputError("gateLoginPass", "يرجى إدخال كلمة المرور.");
          return;
        }

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = '<span>جاري التحقق والدخول...</span>';
        }

        Auth.login(u, p)
          .then(function (res) {
            if (M) M.showToast("تم تسجيل الدخول بنجاح! جاري عرض المفكرة...", "success");
            self.checkGate();
            if (global.StudioAppInstance) {
              global.StudioAppInstance.render();
            }
          })
          .catch(function (err) {
            showError(err.message || "اسم المستخدم أو كلمة المرور غير صحيحة. يرجى المحاولة مجدداً.");
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.innerHTML = '<span>دخول إلى دفتر ومزامنة البيانات</span>';
            }
          });
      });
    }

    if (formReg) {
      formReg.addEventListener("submit", function (e) {
        e.preventDefault();
        hideError();
        var submitBtn = document.getElementById("gateRegSubmitBtn");
        var name = (document.getElementById("gateRegName").value || "").trim();
        var u = (document.getElementById("gateRegUser").value || "").trim();
        var p = (document.getElementById("gateRegPass").value || "").trim();

        // Friendly Input Validation
        if (!u) {
          markInputError("gateRegUser", "يرجى اختيار اسم مستخدم لحسابك.");
          return;
        }
        if (u.length < 3) {
          markInputError("gateRegUser", "اسم المستخدم قصير؛ يجب أن يكون 3 أحرف أو أرقام على الأقل.");
          return;
        }
        if (/\s/.test(u) || !/^[a-zA-Z0-9_-]+$/.test(u)) {
          markInputError("gateRegUser", "اسم المستخدم يجب أن يكون بأحرف أو أرقام إنجليزية بدون مسافات.");
          return;
        }
        if (!p) {
          markInputError("gateRegPass", "يرجى كتابة كلمة مرور لحماية حسابك.");
          return;
        }
        if (p.length < 6) {
          markInputError("gateRegPass", "كلمة المرور يجب ألا تقل عن 6 خانات أو أحرف.");
          return;
        }

        if (submitBtn) {
          submitBtn.disabled = true;
          submitBtn.innerHTML = '<span>جاري إنشاء الحساب ونقل البيانات...</span>';
        }

        Auth.register(u, p, name)
          .then(function (res) {
            if (M) M.showToast("تم إنشاء حسابك وحفظ بياناتك بنجاح!", "success");
            self.checkGate();
            if (global.StudioAppInstance) {
              global.StudioAppInstance.render();
            }
          })
          .catch(function (err) {
            showError(err.message || "تعذر إنشاء الحساب؛ قد يكون اسم المستخدم مسجلاً مسبقاً.");
            if (submitBtn) {
              submitBtn.disabled = false;
              submitBtn.innerHTML = '<span>إنشاء حساب جديد وحفظ البيانات</span>';
            }
          });
      });
    }
  };

  global.StudioAuthGate = new AuthGateView();

})(window);
