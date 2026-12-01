/**
 * Kanban Board / Projects View (Universal & Local)
 * Enhanced with mobile phase switcher & responsive touch support
 */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var T = global.StudioTemplates;

  function getIconSvg(name) {
    return global.StudioIcons.get(name, 14);
  }

  function renderProjectCard(proj) {
    var S = global.StudioStore;
    var phases = S.getProjectPhases ? S.getProjectPhases() : T.PHASES;
    var today = U.getTodayIso();
    var stats = S.getProjectStats(proj.id);

    var editable = S.canEdit(proj);
    var deadlineHtml = "";
    if (proj.due) {
      var diff = U.daysDifference(proj.due, today);
      var deadlineClass = "";
      var deadlineText = "";

      if (Number(proj.phase) === 3) {
        deadlineText = "تم التسليم · " + U.formatDateArabic(proj.due);
      } else if (diff < 0) {
        deadlineClass = "deadline-late";
        deadlineText = "متأخر " + Math.abs(diff) + " يوم · " + U.formatDateArabic(proj.due);
      } else if (diff === 0) {
        deadlineClass = "deadline-late";
        deadlineText = "موعد التسليم اليوم!";
      } else if (diff <= 7) {
        deadlineClass = "deadline-soon";
        deadlineText = "باقي " + diff + " أيام · " + U.formatDateArabic(proj.due);
      } else {
        deadlineText = "باقي " + diff + " يوم · " + U.formatDateArabic(proj.due);
      }

      deadlineHtml = '<div class="card-deadline ' + deadlineClass + '">' +
        getIconSvg("calendar") +
        '<span>' + deadlineText + '</span>' +
        '</div>';
    }

    return [
      '<div class="project-card" draggable="' + editable + '" data-project-id="' + proj.id + '" tabindex="0">',
      '  <div class="card-top">',
      '    <div class="project-card-name">' + U.escapeHtml(proj.name) + '</div>',
      editable ? '    <button class="task-action-btn" data-action="edit-project" data-id="' + proj.id + '" title="تعديل المشروع">تعديل</button>' : "",
      proj.owner
        ? '    <span class="tag">من ' + U.escapeHtml(S.getOwnerName(proj)) + '</span>'
        : '    <button class="task-action-btn btn-delete" data-action="delete-project" data-id="' + proj.id + '" title="حذف المشروع">' + getIconSvg("trash") + '</button>',
      '  </div>',
      '  <div class="project-card-client">' + U.escapeHtml(global.StudioStore.getClientName(proj.cid) || "بدون جهة محددة") + '</div>',
      deadlineHtml,
      '  <div class="card-progress-section" title="' + stats.completed + ' من أصل ' + stats.total + ' مهام مكتملة">',
      '    <div class="card-progress-labels">',
      '      <span>الإنجاز: ' + stats.percentage + '%</span>',
      '      <span>' + stats.open + ' مهام متبقية</span>',
      '    </div>',
      '    <div class="progress-bar-bg">',
      '      <div class="progress-bar-fill" style="width: ' + stats.percentage + '%"></div>',
      '    </div>',
      '  </div>',
      '  <div class="card-footer">',
      '    <select class="phase-select" data-action="change-phase" data-id="' + proj.id + '" aria-label="المرحلة"' + (editable ? "" : " disabled") + '>',
      phases.map(function (ph) {
        return '<option value="' + ph.id + '" ' + (Number(ph.id) === Number(proj.phase) ? "selected" : "") + '>' + U.escapeHtml(ph.label) + '</option>';
      }).join(""),
      '    </select>',
      '    <button class="btn btn-secondary btn-sm" data-action="open-project-tasks" data-project-id="' + proj.id + '" title="عرض المهام المرتبطة">فتح المهام</button>',
      '    <button class="btn-icon" data-action="quick-add-task" data-project-id="' + proj.id + '" title="إضافة مهمة لهذا المشروع">' + getIconSvg("plus") + '</button>',
      '  </div>',
      '</div>'
    ].join("");
  }

  function renderKanbanView(options) {
    options = options || {};
    var searchQuery = (options.searchQuery || "").trim().toLowerCase();
    var S = global.StudioStore;
    var phases = S.getProjectPhases ? S.getProjectPhases() : T.PHASES;
    // Another member's board may have stages this one lacks: show those in the first column.
    var known = phases.map(function (ph) { return Number(ph.id); });
    var projects = S.getProjects().map(function (p) {
      return p.owner && known.indexOf(Number(p.phase)) === -1 ? Object.assign({}, p, { phase: phases[0].id }) : p;
    });

    if (searchQuery) {
      projects = projects.filter(function (p) {
        var nameMatch = (p.name || "").toLowerCase().indexOf(searchQuery) !== -1;
        var clientMatch = S.getClientName(p.cid).toLowerCase().indexOf(searchQuery) !== -1;
        return nameMatch || clientMatch;
      });
    }

    if (S.getProjects().length === 0) {
      return [
        '<div class="empty-state">',
        '  <svg class="empty-state-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="9" y1="3" x2="9" y2="21"/></svg>',
        '  <h4>لا توجد مشاريع حتى الآن</h4>',
        '  <p>أنشئ مشروعك الأول لتتبع مراحله وجداوله الزمنية بدقة وسلاسة.</p>',
        '  <button class="btn btn-sm" id="emptyProjectBtn">+ أنشئ مشروعاً جديداً</button>',
        '</div>'
      ].join("");
    }

    var mobileTabsHtml = [
      '<div class="kanban-mobile-tabs" role="tablist" aria-label="مراحل المشاريع">',
      phases.map(function (phase, idx) {
        var count = projects.filter(function (p) { return Number(p.phase) === Number(phase.id); }).length;
        return '<button type="button" class="kanban-mobile-tab ' + (idx === 0 ? "is-active" : "") + '" data-phase-tab="' + phase.id + '">' +
          '<span>' + U.escapeHtml(phase.label) + '</span>' +
          '<span class="tab-badge">' + count + '</span>' +
          '</button>';
      }).join(""),
      '</div>'
    ].join("");

    return [
      '<div class="kanban-toolbar"><div class="kanban-toolbar-copy"><span class="toolbar-eyebrow">تنظيم العمل</span><strong>مراحل المشاريع</strong><small>عدّل أسماء المراحل أو أضف مرحلة جديدة حسب طريقة عملك.</small></div><button class="btn btn-secondary btn-sm" data-action="manage-kanban-columns">إدارة الأعمدة</button><button class="btn btn-sm" data-action="add-kanban-column">' + getIconSvg("plus") + ' عمود جديد</button></div>',
      mobileTabsHtml,
      '<div class="kanban-board" id="kanbanBoard">',
      phases.map(function (phase) {
        var phaseProjects = projects.filter(function (p) { return Number(p.phase) === Number(phase.id); }).sort(function (a, b) {
          return (a.due || "9999").localeCompare(b.due || "9999");
        });

        return [
          '<div class="kanban-col" data-phase-col="' + phase.id + '">',
          '  <div class="col-header">',
          '    <div class="col-title"><span>' + U.escapeHtml(phase.label) + '</span><div class="col-actions"><button class="btn-icon btn-sm" data-action="edit-kanban-column" data-phase-id="' + phase.id + '" title="تعديل اسم العمود" aria-label="تعديل اسم العمود">✎</button><button class="btn-icon btn-sm btn-delete" data-action="delete-kanban-column" data-phase-id="' + phase.id + '" title="حذف العمود" aria-label="حذف العمود">' + getIconSvg("trash") + '</button></div></div>',
          '    <span class="col-count">' + phaseProjects.length + '</span>',
          '  </div>',
          '  <div class="col-cards-list" data-phase="' + phase.id + '">',
          phaseProjects.length > 0
            ? phaseProjects.map(renderProjectCard).join("")
            : '<div class="col-empty-hint">اسحب المشاريع هنا أو أضف مشروعاً جديداً</div>',
          '  </div>',
          '</div>'
        ].join("");
      }).join(""),
      '</div>'
    ].join("");
  }

  global.StudioKanbanView = {
    renderKanbanView: renderKanbanView
  };
})(window);
