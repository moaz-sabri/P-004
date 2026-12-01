/**
 * Agenda View (Universal, Local & Weekly Calendar Integration)
 */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var T = global.StudioTemplates;

  function getIconSvg(name) {
    return global.StudioIcons.get(name, 15);
  }

  function renderItemRow(item) {
    var S = global.StudioStore;
    var isProjMilestone = item.source === "project-delivery";
    var proj = S.getProject(item.pid);
    var kindMeta = S.getCategoryMeta ? S.getCategoryMeta(item.kind) : { label: "عام", colorClass: "tag-custom", color: "#475569" };

    var tagStyle = "";
    if (kindMeta.color) {
      var tagBg = U.hexToRgba(kindMeta.color, 0.12);
      var tagBorder = U.hexToRgba(kindMeta.color, 0.28);
      tagStyle = 'style="background-color: ' + tagBg + '; color: ' + kindMeta.color + '; border-color: ' + tagBorder + ';"';
    }

    var isShift = item.source === "shift";
    var blocker = S.getBlocker(item);

    var checkHtml = isShift
      ? '<div class="delivery-bullet" title="دوام متكرر">' + getIconSvg("clock") + '</div>'
      : isProjMilestone
      ? '<div class="delivery-bullet" title="موعد تسليم مشروع">' + getIconSvg("flag") + '</div>'
      : '<label class="task-checkbox-label"><input type="checkbox" class="task-checkbox" data-action="toggle-item" data-id="' + item.id + '" ' + (item.done ? "checked" : "") + ' aria-label="تحديد كمكتمل"></label>';

    var actionsHtml = isShift
      ? '<div class="task-actions">' +
        '  <button class="task-action-btn" data-action="skip-occurrence" data-id="' + item.shiftId + '" data-date="' + item.date + '" title="تخطي هذا اليوم">تخطي</button>' +
        '  <button class="task-action-btn" data-action="edit-item" data-id="' + item.shiftId + '" title="تعديل الدوام">' + getIconSvg("edit") + '</button>' +
        '  <button class="task-action-btn btn-delete" data-action="delete-item" data-id="' + item.shiftId + '" title="حذف الدوام كله">' + getIconSvg("trash") + '</button>' +
        '</div>'
      : isProjMilestone
      ? '<div class="task-actions">' +
        '  <button class="task-action-btn" data-action="edit-project-from-task" data-id="' + item.pid + '" title="تعديل المشروع">' + getIconSvg("edit") + '</button>' +
        '  <button class="task-action-btn btn-delete" data-action="delete-project-deadline" data-id="' + item.pid + '" title="حذف موعد التسليم">' + getIconSvg("trash") + '</button>' +
        '</div>'
      : '<div class="task-actions">' +
        '  <button class="task-action-btn" data-action="edit-item" data-id="' + item.id + '" title="تعديل">' + getIconSvg("edit") + '</button>' +
        '  <button class="task-action-btn btn-delete" data-action="delete-item" data-id="' + item.id + '" title="حذف">' + getIconSvg("trash") + '</button>' +
        '</div>';

    // Shared rows: only the creator deletes, viewers change nothing.
    var source = isProjMilestone ? proj : S.getItem(item.shiftId || item.id);
    var ownerName = S.getOwnerName(source);
    if (source && source.owner) {
      var holder = document.createElement("div");
      holder.innerHTML = actionsHtml;
      var locked = holder.querySelectorAll(S.canEdit(source) ? ".btn-delete" : "button");
      Array.prototype.forEach.call(locked, function (button) { button.remove(); });
      actionsHtml = holder.innerHTML;
      if (!S.canEdit(source)) checkHtml = checkHtml.replace("<input ", "<input disabled ");
    }

    var party = item.cid ? global.StudioStore.getClient(item.cid) : null;

    var phoneHtml = party && party.phone
      ? '<span class="meta-item meta-phone"><a href="tel:' + U.escapeHtml(party.phone) + '" title="اتصال">' + getIconSvg("phone") + '<span>' + U.escapeHtml(party.phone) + '</span></a></span>'
      : "";

    var timeHtml = item.time
      ? '<span class="meta-item">' + getIconSvg("clock") + '<span>' + U.escapeHtml(item.time) + (item.end_time ? " – " + U.escapeHtml(item.end_time) : "") + '</span></span>'
      : "";

    var projectBadge = proj
      ? '<span class="meta-item meta-project">' + U.escapeHtml(proj.name) + '</span>'
      : '<span class="meta-item" style="color:var(--ink-muted)">بدون مشروع</span>';

    var stateHtml = item.cancelled
      ? '<span class="tag">ملغى</span>'
      : global.StudioStore.needsBooking(item) ? '<span class="tag tag-late">يجب حجزه</span>' : "";

    var whoHtml = party ? '<span class="meta-item">· ' + U.escapeHtml(party.name) + '</span>' : "";

    return [
      '<div class="task-row ' + (item.done || item.cancelled ? "is-done" : "") + '" data-id="' + item.id + '">',
      checkHtml,
      '  <div class="task-content" ' + (!isProjMilestone ? 'data-action="edit-item" data-id="' + (item.shiftId || item.id) + '"' : "") + '>',
      '    <div class="task-title">' + U.escapeHtml(item.title) + '</div>',
      '    <div class="task-meta">',
      stateHtml,
      blocker ? '<span class="meta-item">بانتظار: ' + U.escapeHtml(blocker.title) + '</span>' : "",
      timeHtml,
      projectBadge,
      ownerName ? '<span class="tag">من ' + U.escapeHtml(ownerName) + '</span>' : (item.shared ? '<span class="tag">مشترك</span>' : ""),
      whoHtml,
      phoneHtml,
      '    </div>',
      '  </div>',
      '  <span class="tag ' + (kindMeta.colorClass || "") + '" ' + tagStyle + '>' + U.escapeHtml(kindMeta.label) + '</span>',
      actionsHtml,
      '</div>'
    ].join("");
  }

  function renderAgendaView(options) {
    options = options || {};
    var activeFilter = options.activeFilter || "all";
    var searchQuery = options.searchQuery || "";
    var projectId = options.projectId || "";
    var S = global.StudioStore;
    var CW = global.StudioCalendarWeek;
    var today = U.getTodayIso();

    var allItems = S.getUnifiedItems({ kind: activeFilter, query: searchQuery, projectId: projectId });
    var baseItems = S.getUnifiedItems({ query: searchQuery, projectId: projectId });
    var categories = S.getCategories ? S.getCategories() : [];

    // Weekly Calendar Integration
    var weeklyBarHtml = CW ? CW.renderWeeklyBarHtml() : "";
    var weekInfo = CW ? CW.getWeekInfo() : null;

    if (CW && CW.filterByWeek && weekInfo) {
      var range = { from: weekInfo.startDateIso, to: weekInfo.endDateIso };
      allItems = CW.filterItemsForWeek(S.getUnifiedItems({ kind: activeFilter, query: searchQuery, projectId: projectId, from: range.from, to: range.to }), weekInfo);
      baseItems = CW.filterItemsForWeek(S.getUnifiedItems({ query: searchQuery, projectId: projectId, from: range.from, to: range.to }), weekInfo);
    }

    // Unbooked appointments have no date, so the week filter must not hide them.
    var bookingItems = S.getUnifiedItems({ kind: activeFilter, query: searchQuery, projectId: projectId })
      .filter(function (i) { return S.needsBooking(i); });

    var chipCounts = { all: baseItems.length };
    for (var b = 0; b < baseItems.length; b++) {
      var itemKind = baseItems[b].kind || "general";
      chipCounts[itemKind] = (chipCounts[itemKind] || 0) + 1;
    }

    var visibleCategories = categories.filter(function (cat) {
      return (chipCounts[cat.id] || 0) > 0 || activeFilter === cat.id;
    });

    var catIds = categories.map(function (c) { return c.id; });
    for (var kindKey in chipCounts) {
      if (chipCounts.hasOwnProperty(kindKey) && kindKey !== "all" && catIds.indexOf(kindKey) === -1 && chipCounts[kindKey] > 0) {
        var meta = S.getCategoryMeta(kindKey);
        visibleCategories.push(meta);
      }
    }

    var chipsButtonsHtml = [
      '<button class="chip-btn" data-filter="all" aria-pressed="' + (activeFilter === "all") + '">',
      '  <span>الكل</span>',
      '  <span class="chip-badge">' + (chipCounts.all || 0) + '</span>',
      '</button>'
    ].concat(visibleCategories.map(function (cat) {
      var count = chipCounts[cat.id] || 0;
      var dotStyle = cat.color ? 'style="background-color:' + U.escapeHtml(cat.color) + ';"' : "";
      return '<button class="chip-btn" data-filter="' + cat.id + '" aria-pressed="' + (activeFilter === cat.id) + '">' +
        '<span class="chip-dot" ' + dotStyle + '></span>' +
        '<span>' + U.escapeHtml(cat.label) + '</span>' +
        '<span class="chip-badge">' + count + '</span>' +
        '</button>';
    })).join("");

    var quickAddOptionsHtml = categories.map(function (c) {
      return '<option value="' + c.id + '">' + U.escapeHtml(c.label) + '</option>';
    }).join("");

    var chipsHtml = [
      '<div class="chips-bar-container">',
      '  <div class="chips-wrapper" role="toolbar" aria-label="تصنيفات المهام">',
      chipsButtonsHtml,
      '  </div>',
      '  <button class="chip-manage-btn" id="openCategoryManagerBtn" title="إدارة وإضافة الأقسام والتصنيفات" aria-label="إدارة التصنيفات">',
      '    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>',
      '    <span>إدارة الأقسام</span>',
      '  </button>',
      '  <button class="chip-manage-btn" data-action="clear-agenda-filters" title="إظهار كل المهام وإلغاء البحث">مسح التصفية</button>',
      '</div>',
      '<form class="quick-add-bar" id="quickAddForm" autocomplete="off">',
      '  <span class="quick-add-icon" title="إضافة سريعة">',
      '    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>',
      '  </span>',
      '  <input type="text" id="quickAddInput" class="quick-add-input" placeholder="إضافة سريعة... اكتب المهمة واضغط Enter مباشرة" required>',
      '  <select id="quickAddKind" class="quick-add-select" aria-label="نوع المهمة">',
      quickAddOptionsHtml,
      '  </select>',
      '  <button type="submit" class="quick-add-submit"><span>إضافة</span></button>',
      '</form>'
    ].join("");

    var topToolbarHtml = "";
    var Auth = global.StudioAuth;
    var Sync = global.StudioSync;
    if (Sync && Sync.isOnline && (!Auth || !Auth.isLoggedIn())) {
      topToolbarHtml += [
        '<div class="online-auth-notice">',
        '  <div class="online-auth-notice-text">',
        '    <strong>بدون حساب:</strong> بياناتك على هذا الجهاز فقط.',
        '  </div>',
        '  <div class="online-auth-notice-actions">',
        '    <button class="btn btn-sm" id="agendaAuthPromptBtn">تسجيل الدخول / إنشاء حساب</button>',
        '  </div>',
        '</div>'
      ].join("");
    }

    topToolbarHtml += weeklyBarHtml + chipsHtml;

    if (allItems.length === 0 && bookingItems.length === 0) {
      var isSearch = searchQuery.trim() || activeFilter !== "all" || (CW && CW.filterByWeek);
      var emptyMsg = "الأجندة فارغة حالياً";
      if (CW && CW.filterByWeek) {
        emptyMsg = "لا توجد مهام أو مواعيد في الأسبوع " + (weekInfo ? weekInfo.weekNumber : "");
      } else if (searchQuery.trim() || activeFilter !== "all") {
        emptyMsg = "لا توجد نتائج مطابقة";
      }

      return topToolbarHtml + [
        '<div class="empty-state">',
        '  <svg class="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><line x1="8" y1="12" x2="16" y2="12"/></svg>',
        '  <h4>' + emptyMsg + '</h4>',
        '  <p>' + (isSearch ? "جرّب تغيير عبارة البحث، اختيار تصنيف آخر، أو الانتقال لأسبوع مختلف." : "ابدأ بإضافة أول مهمة أو موعد من الشريط أعلاه.") + '</p>',
        '</div>'
      ].join("");
    }

    var openItems = allItems.filter(function (i) { return S.isOpen(i) && i.date; }).sort(function (a, b) {
      var d = (a.date || "").localeCompare(b.date || "");
      if (d !== 0) return d;
      return (a.time || "").localeCompare(b.time || "");
    });

    var doneItems = allItems.filter(function (i) { return !S.isOpen(i); }).sort(function (a, b) {
      return (b.date || "").localeCompare(a.date || "");
    });

    var lateItems = openItems.filter(function (i) { return i.date < today; });
    var upcomingItems = openItems.filter(function (i) { return i.date >= today; });

    var output = topToolbarHtml;

    if (bookingItems.length > 0) {
      output += '<section class="agenda-section">' +
        '<h3 class="agenda-group-title"><span>يجب حجزه</span><span class="count-badge">' + bookingItems.length + '</span></h3>' +
        bookingItems.map(renderItemRow).join("") +
        '</section>';
    }

    if (lateItems.length > 0) {
      output += '<section class="agenda-section">' +
        '<h3 class="agenda-group-title group-late"><span>متأخر</span><span class="count-badge">' + lateItems.length + '</span></h3>' +
        lateItems.map(renderItemRow).join("") +
        '</section>';
    }

    if (upcomingItems.length > 0) {
      var curDate = null;
      var curGroup = [];

      var flush = function () {
        if (curDate && curGroup.length > 0) {
          var title = U.getRelativeDateHeading(curDate, today);
          output += '<section class="agenda-section">' +
            '<h3 class="agenda-group-title"><span>' + title + '</span><span class="count-badge">' + curGroup.length + '</span></h3>' +
            curGroup.map(renderItemRow).join("") +
            '</section>';
          curGroup = [];
        }
      };

      for (var i = 0; i < upcomingItems.length; i++) {
        var it = upcomingItems[i];
        if (it.date !== curDate) {
          flush();
          curDate = it.date;
        }
        curGroup.push(it);
      }
      flush();
    }

    if (doneItems.length > 0) {
      output += '<section class="agenda-section">' +
        '<h3 class="agenda-group-title"><span>منجز وملغى</span><span class="count-badge">' + doneItems.length + '</span></h3>' +
        doneItems.map(renderItemRow).join("") +
        '</section>';
    }

    return output;
  }

  global.StudioAgendaView = {
    renderAgendaView: renderAgendaView
  };
})(window);
