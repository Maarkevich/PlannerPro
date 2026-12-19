/* ============================================================
   Planner Pro — Hash-роутер (v2.0.0)
   Без inline onclick (строгий CSP), с обновлением заголовка
   и автоматическим закрытием drawer / FAB-меню при переходе.
============================================================ */
(function () {
  'use strict';

  const Store = window.PlannerStore;
  const Views = window.PlannerViews.Views;

  const ROUTES = {
    dashboard: { view: Views.dashboard, title: 'Сегодня' },
    tasks:     { view: Views.tasks,     title: 'Дела' },
    calendar:  { view: Views.calendar,  title: 'Календарь' },
    notes:     { view: Views.notes,     title: 'Заметки' },
    projects:  { view: Views.projects,  title: 'Проекты' },
    stats:     { view: Views.stats,     title: 'Статистика' },
    settings:  { view: Views.settings,  title: 'Настройки' },
    trash:     { view: Views.trash,     title: 'Корзина' }
  };

  let currentCleanup = null;

  function parseHash() {
    const raw = location.hash.replace(/^#\/?/, '');
    if (!raw) {
      const startView = Store.state.settings.startView || 'dashboard';
      return { view: ROUTES[startView] ? startView : 'dashboard', params: {} };
    }
    const [pathPart, queryPart] = raw.split('?');
    const params = {};
    if (queryPart) {
      new URLSearchParams(queryPart).forEach((v, k) => { params[k] = v; });
    }
    return { view: ROUTES[pathPart] ? pathPart : 'dashboard', params };
  }

  function render() {
    const { view, params } = parseHash();
    const route = ROUTES[view] || ROUTES.dashboard;

    if (typeof currentCleanup === 'function') {
      try { currentCleanup(); } catch (_) { /* ignore */ }
    }
    currentCleanup = null;

    Store.state.route = { view, params };

    const container = document.getElementById('view-container');
    if (!container) return;
    container.innerHTML = '';
    container.dataset.view = view;

    try {
      const result = route.view(container, params);
      if (typeof result === 'function') currentCleanup = result;
    } catch (err) {
      console.error('[router]', err);
      container.innerHTML = `
        <div class="empty-state">
          <p>Не удалось отобразить раздел</p>
          <button type="button" class="btn btn-primary" data-error-home>На главную</button>
        </div>`;
      container.querySelector('[data-error-home]')?.addEventListener('click', () => {
        Store.navigate('dashboard');
      });
    }

    document.title = `${route.title} · Planner Pro`;

    const topbarTitle = document.querySelector('.topbar-title');
    if (topbarTitle) topbarTitle.textContent = route.title;

    document.querySelectorAll('.nav-item').forEach((item) => {
      const active = item.dataset.route === view;
      item.classList.toggle('active', active);
      item.setAttribute('aria-current', active ? 'page' : 'false');
    });

    handleDeepLink(view, params);
  }

  function onHashChange() {
    window.PlannerApp?.closeOverlays?.();
    render();
    window.scrollTo({ top: 0 });
  }

  function handleDeepLink(view, params) {
    if (params.new !== '1') return;
    // Strip ?new=1 so subsequent re-renders don't reopen the modal
    const cleanParams = { ...params };
    delete cleanParams.new;
    history.replaceState(null, '', Store.buildHash(view, cleanParams));
    setTimeout(() => {
      if (view === 'tasks' && window.PlannerViews.openTaskModal) {
        window.PlannerViews.openTaskModal();
      } else if (view === 'notes' && window.PlannerViews.openNoteEditor) {
        window.PlannerViews.openNoteEditor();
      }
    }, 60);
  }

  window.addEventListener('hashchange', onHashChange);

  function start() {
    if (!location.hash) {
      const startView = Store.state.settings.startView || 'dashboard';
      history.replaceState(null, '', `#/${ROUTES[startView] ? startView : 'dashboard'}`);
    }
    render();
  }

  window.PlannerRouter = { start, render, ROUTES };
})();
