/* global I18n */
/**
 * Entities View (Universal & Local)
 */
(function (global) {
  "use strict";

  var U = global.StudioUtils;
  var T = global.StudioViewTemplates;

  function getIconSvg(name) {
    return global.StudioIcons.get(name, 14);
  }

  function renderClientCard(client) {
    var S = global.StudioStore;
    var tasks = S.getItemsForClient(client).filter(function (t) { return !t.cancelled; });
    var projects = S.getProjectsForClient(client);
    var openTasks = tasks.filter(function (t) { return !t.done; }).length;
    var doneTasks = tasks.filter(function (t) { return t.done; }).length;

    return [
      '<div class="project-card entity-card" data-client-id="' + client.id + '">',
      '  <div class="card-top">',
      '    <div class="project-card-name">' + U.escapeHtml(client.name) + '</div>',
      '    <div style="display:flex; gap:6px;">',
      '      <button class="task-action-btn" data-action="open-client" data-id="' + client.id + '" title="' + I18n.t("clients.001") + '">' + getIconSvg("open") + '</button>',
      '      <button class="task-action-btn" data-action="edit-client" data-id="' + client.id + '" title="' + I18n.t("agenda.009") + '">' + getIconSvg("edit") + '</button>',
      '      <button class="task-action-btn btn-delete" data-action="delete-client" data-id="' + client.id + '" title="' + I18n.t("agenda.010") + '">' + getIconSvg("trash") + '</button>',
      '    </div>',
      '  </div>',
      client.phone ? '  <div class="project-card-client">' + getIconSvg("phone") + ' <span dir="ltr">' + U.escapeHtml(client.phone) + '</span></div>' : (client.email ? '  <div class="project-card-client">' + U.escapeHtml(client.email) + '</div>' : '  <div class="project-card-client" style="color:var(--ink-muted)">' + I18n.t("clients.002") + '</div>'),
      '  <div class="card-progress-section" title="' + I18n.t("clients.003") + '"> ',
      '    <div class="card-progress-labels">',
      '      <span>' + I18n.t("clients.004") + ' ' + projects.length + '</span>',
      '      <span>' + I18n.t("clients.005") + ' ' + tasks.length + ' (' + I18n.t("clients.006") + ' ' + doneTasks + ')</span>',
      '    </div>',
      '    <div class="progress-bar-bg">',
      '      <div class="progress-bar-fill" style="width: ' + (tasks.length > 0 ? Math.round((doneTasks / tasks.length) * 100) : 0) + '%"></div>',
      '    </div>',
      '  </div>',
      '  <div class="project-card-footer">',
      '    <span class="meta-item" style="color:var(--ink-muted); font-size:0.8rem;">' + (openTasks > 0 ? (openTasks + ' ' + I18n.t("clients.007")) : I18n.t("clients.008")) + '</span>',
      '    <button class="btn-icon btn-sm" data-action="open-client" data-id="' + client.id + '" title="' + I18n.t("clients.009") + '">' + I18n.t("clients.009") + '</button>',
      '  </div>',
      '</div>'
    ].join("");
  }

  function renderProjectCard(project) {
    var S = global.StudioStore;
    var tasks = S.getItems().filter(function (item) { return !item.cancelled && String(item.pid || "") === String(project.id); });
    var doneTasks = tasks.filter(function (item) { return item.done; }).length;
    return [
      '<div class="project-card client-card" data-project-id="' + project.id + '">',
      '  <div class="card-top">',
      '    <div class="project-card-name">' + U.escapeHtml(project.name) + '</div>',
      '    <div style="display:flex; gap:6px;">',
      '      <button class="task-action-btn" data-action="open-project-detail" data-id="' + project.id + '" title="' + I18n.t("clients.010") + '">' + getIconSvg("open") + '</button>',
      '      <button class="task-action-btn" data-action="edit-project" data-id="' + project.id + '" title="' + I18n.t("agenda.008") + '">' + getIconSvg("edit") + '</button>',
      '    </div>',
      '  </div>',
      '  <div class="project-card-client">' + U.escapeHtml(S.getClientName(project.cid) || I18n.t("clients.011")) + '</div>',
      '  <div class="card-progress-section" title="' + I18n.t("clients.012") + '">',
      '    <div class="card-progress-labels"><span>' + I18n.t("clients.005") + ' ' + tasks.length + '</span><span>' + I18n.t("clients.006") + ' ' + doneTasks + '</span></div>',
      '    <div class="progress-bar-bg"><div class="progress-bar-fill" style="width: ' + (tasks.length ? Math.round(doneTasks / tasks.length * 100) : 0) + '%"></div></div>',
      '  </div>',
      '  <div class="project-card-footer"><span class="meta-item" style="color:var(--ink-muted); font-size:0.8rem;">' + (tasks.length ? tasks.length + ' ' + I18n.t("clients.013") : I18n.t("clients.014")) + '</span><button class="btn-icon btn-sm" data-action="open-project-detail" data-id="' + project.id + '">' + I18n.t("clients.009") + '</button></div>',
      '</div>'
    ].join("");
  }

  function renderClientsView(options) {
    options = options || {};
    var searchQuery = (options.searchQuery || "").trim().toLowerCase();
    var projectOnly = options.projectOnly === true;
    var S = global.StudioStore;
    var entities = S.getClients();
    var projects = S.getProjects();

    if (projectOnly) {
      if (searchQuery) projects = projects.filter(function (project) { return (project.name || "").toLowerCase().indexOf(searchQuery) !== -1 || S.getClientName(project.cid).toLowerCase().indexOf(searchQuery) !== -1; });
      return T.pageSection(I18n.t("clients.015") + " (" + projects.length + ")", "", projects.length ? T.grid(projects, renderProjectCard) : T.empty(I18n.t("clients.016"), I18n.t("clients.017"), '<button class="btn btn-primary btn-sm" data-run="StudioModalView.openProjectModal">+ ' + I18n.t("clients.018") + '</button>'));
    }

    if (searchQuery) {
      entities = entities.filter(function (c) {
        var nameMatch = (c.name || "").toLowerCase().indexOf(searchQuery) !== -1;
        var phoneMatch = (c.phone || "").toLowerCase().indexOf(searchQuery) !== -1;
        var emailMatch = (c.email || "").toLowerCase().indexOf(searchQuery) !== -1;
        return nameMatch || phoneMatch || emailMatch;
      });
    }

    if (S.getClients().length === 0) {
      return T.empty(I18n.t("clients.019"), I18n.t("clients.020"), '<button class="btn btn-primary btn-sm" data-run="StudioModalView.openClientModal">+ ' + I18n.t("clients.021") + '</button>');
    }

    if (entities.length === 0) return T.empty(I18n.t("agenda.033"), I18n.t("clients.022"), '<button class="btn btn-primary btn-sm" data-run="StudioModalView.openClientModal">+ ' + I18n.t("clients.021") + '</button>');

    return T.pageSection(I18n.t("clients.023") + " (" + entities.length + ")", '<button class="btn btn-primary btn-sm" data-run="StudioModalView.openClientModal">+ ' + I18n.t("clients.024") + '</button>', T.grid(entities, renderClientCard));
  }

  global.StudioEntitiesView = {
    renderEntitiesView: renderClientsView,
    renderClientsView: renderClientsView,
    getIconSvg: getIconSvg
  };
  global.StudioClientsView = global.StudioEntitiesView;
})(window);
