/* ============================================================
   Planner Pro — Точка входа приложения (v2.0.0)
   Исправлены:
   • Повторное нажатие на «+» (FAB) закрывает меню (один backdrop)
   • Левая кнопка меню открывает рабочую шторку #side-nav
   • Выровненная нижняя навигация (.nav-item) с активным пунктом
   • Динамический список проектов и счётчик корзины в сайдбаре
   • Полная поддержка офлайн-индикатора, bulk-режима и авто-бэкапа
============================================================ */
(function () {
  'use strict';

  const U = window.PlannerUtils;
  const I = window.PlannerIcons;
  const C = window.PlannerComponents;
  const S = window.PlannerServices;
  const Store = window.PlannerStore;
  const Toast = window.PlannerToast;
  const esc = U.escapeHTML;

  let activeFabMenu = null;
  let drawerBackdrop = null;
  let drawerOpen = false;

  /* ==================== Overlays: FAB & Drawer ==================== */

  function closeFabMenu() {
    if (!activeFabMenu) return;
    const ref = activeFabMenu;
    activeFabMenu = null;
    ref.close();
  }

  function closeDrawer() {
    const sidebar = document.getElementById('side-nav');
    if (sidebar) sidebar.classList.remove('open');
    if (drawerBackdrop) {
      const bd = drawerBackdrop;
      drawerBackdrop = null;
      bd.classList.remove('visible');
      setTimeout(() => bd.remove(), 260);
    }
    drawerOpen = false;
    const menuBtn = document.querySelector('.menu-btn');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
  }

  function closeOverlays() {
    closeFabMenu();
    closeDrawer();
  }

  function toggleDrawer() {
    if (drawerOpen) {
      closeDrawer();
      return;
    }
    closeFabMenu();
    const sidebar = document.getElementById('side-nav');
    if (!sidebar) return;

    drawerOpen = true;
    const bd = document.createElement('div');
    bd.className = 'drawer-backdrop';
    bd.addEventListener('click', closeDrawer);
    document.body.appendChild(bd);
    drawerBackdrop = bd;

    const menuBtn = document.querySelector('.menu-btn');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');

    requestAnimationFrame(() => requestAnimationFrame(() => {
      bd.classList.add('visible');
      sidebar.classList.add('open');
    }));
  }

  function toggleFabMenu() {
    const fab = document.getElementById('fab');
    if (activeFabMenu) {
      closeFabMenu();
      return;
    }
    closeDrawer();
    U.haptic(10);

    const actions = [
      {
        icon: 'check-square',
        label: 'Новая задача',
        onClick: () => window.PlannerViews.openTaskModal(null, { dueDate: U.todayISO() })
      },
      {
        icon: 'note',
        label: 'Заметка',
        onClick: () => window.PlannerViews.openNoteEditor()
      },
      {
        icon: 'listChecks',
        label: 'Чек-лист',
        onClick: () => window.PlannerViews.openNoteEditor(null, { checklistMode: true })
      },
      {
        icon: 'folderPlus',
        label: 'Новый проект',
        onClick: () => window.PlannerViews.openProjectModal()
      }
    ];

    const root = document.getElementById('modal-root');
    if (!root) return;

    const backdrop = document.createElement('div');
    backdrop.className = 'fab-backdrop';

    const menu = document.createElement('div');
    menu.id = 'fab-menu';
    menu.className = 'fab-menu';
    menu.setAttribute('role', 'menu');

    let closed = false;
    function close() {
      if (closed) return;
      closed = true;
      if (activeFabMenu?.el === backdrop) activeFabMenu = null;
      if (fab) {
        fab.classList.remove('opened');
        fab.setAttribute('aria-expanded', 'false');
        fab.setAttribute('aria-label', 'Создать запись');
      }
      backdrop.classList.remove('visible');
      menu.classList.remove('visible');
      setTimeout(() => {
        backdrop.remove();
        menu.remove();
      }, 220);
    }

    actions.forEach(({ icon, label, onClick }) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'fab-menu-item';
      item.setAttribute('role', 'menuitem');
      item.innerHTML = `<span class="fab-item-label">${esc(label)}</span><span class="fab-item-icon">${I.get(icon, 20)}</span>`;
      item.addEventListener('click', (e) => {
        e.stopPropagation();
        close();
        onClick();
      });
      menu.appendChild(item);
    });

    backdrop.addEventListener('click', close);
    root.appendChild(backdrop);
    root.appendChild(menu);

    activeFabMenu = { el: backdrop, close };
    if (fab) {
      fab.classList.add('opened');
      fab.setAttribute('aria-expanded', 'true');
      fab.setAttribute('aria-label', 'Закрыть меню создания');
    }

    requestAnimationFrame(() => requestAnimationFrame(() => {
      backdrop.classList.add('visible');
      menu.classList.add('visible');
    }));
  }

  /* ==================== Layout ==================== */

  function renderSideNavProjects() {
    const host = document.getElementById('side-nav-projects');
    if (!host) return;
    const projects = Store.state.projects;
    if (!projects.length) {
      host.innerHTML = `<div class="side-nav-empty">Нет проектов</div>`;
      return;
    }
    host.innerHTML = projects.map((p) => {
      const count = Store.state.tasks.filter((t) => t.projectId === p.id && t.status === 'active').length;
      return `
        <button type="button" class="side-project-item" data-side-project="${esc(p.id)}">
          <span class="project-dot" style="background:${esc(p.color)}"></span>
          <span class="side-project-name">${esc(p.name)}</span>
          ${count ? `<span class="side-count">${count}</span>` : ''}
        </button>`;
    }).join('');

    host.querySelectorAll('[data-side-project]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.sideProject;
        Store.state.taskFilter.tab = 'all';
        Store.state.taskFilter.projectId = id;
        closeDrawer();
        Store.navigate('tasks', { project: id, tab: 'all' });
      });
    });
  }

  function updateSideNavBadges() {
    const trashCount = Store.state.tasks.filter((t) => t.status === 'deleted').length +
      Store.state.notes.filter((n) => n.status === 'deleted').length;
    const trashBadge = document.getElementById('side-trash-badge');
    if (trashBadge) {
      trashBadge.textContent = trashCount > 0 ? String(trashCount) : '';
      trashBadge.hidden = trashCount === 0;
    }
    const todayBadge = document.getElementById('side-today-badge');
    if (todayBadge) {
      const todayCount = S.TaskService.counts().today;
      todayBadge.textContent = todayCount > 0 ? String(todayCount) : '';
      todayBadge.hidden = todayCount === 0;
    }
  }

  function buildLayout() {
    const sideNav = document.getElementById('side-nav');
    const mainContent = document.getElementById('main-content');
    const bottomNav = document.getElementById('bottom-nav');

    if (sideNav) {
      sideNav.innerHTML = `
        <div class="side-nav-brand">
          <span class="side-brand-icon">${I.get('check-square', 22)}</span>
          <span class="side-brand-name">Planner Pro</span>
          <button type="button" class="btn btn-icon btn-ghost drawer-close-btn" aria-label="Закрыть меню">${I.get('x', 20)}</button>
        </div>

        <div class="side-nav-group">
          <a class="nav-item side-nav-item" href="#/dashboard" data-route="dashboard">${I.get('home', 20)}<span>Сегодня</span><span class="nav-badge" id="side-today-badge" hidden></span></a>
          <a class="nav-item side-nav-item" href="#/tasks" data-route="tasks">${I.get('check-square', 20)}<span>Дела</span></a>
          <a class="nav-item side-nav-item" href="#/calendar" data-route="calendar">${I.get('calendar', 20)}<span>Календарь</span></a>
          <a class="nav-item side-nav-item" href="#/notes" data-route="notes">${I.get('note', 20)}<span>Заметки</span></a>
        </div>

        <div class="side-nav-divider"></div>

        <div class="side-nav-section-head">
          <span>Проекты</span>
          <button type="button" class="side-add-proj" data-side-add-proj aria-label="Новый проект" title="Новый проект">${I.get('plus', 16)}</button>
        </div>
        <div id="side-nav-projects" class="side-nav-projects"></div>

        <div class="side-nav-divider"></div>

        <div class="side-nav-group">
          <a class="nav-item side-nav-item" href="#/projects" data-route="projects">${I.get('folder', 20)}<span>Все проекты</span></a>
          <a class="nav-item side-nav-item" href="#/stats" data-route="stats">${I.get('chart', 20)}<span>Статистика</span></a>
          <a class="nav-item side-nav-item" href="#/trash" data-route="trash">${I.get('trash', 20)}<span>Корзина</span><span class="nav-badge" id="side-trash-badge" hidden></span></a>
          <a class="nav-item side-nav-item" href="#/settings" data-route="settings">${I.get('settings', 20)}<span>Настройки</span></a>
        </div>

        <div class="side-nav-footer">
          <button type="button" class="btn btn-primary btn-block" data-add-task>${I.get('plus', 18)}<span>Новая задача</span></button>
          <div class="side-version">v${esc(window.APP_VERSION)}</div>
        </div>`;
    }

    if (mainContent) {
      mainContent.innerHTML = `
        <header class="topbar">
          <button type="button" class="btn btn-icon btn-ghost menu-btn" aria-label="Открыть меню" aria-expanded="false" aria-controls="side-nav">${I.get('menu', 22)}</button>
          <span class="topbar-title">Сегодня</span>
          <div class="topbar-actions">
            <button type="button" class="btn btn-icon btn-ghost" data-search-btn aria-label="Поиск">${I.get('search', 20)}</button>
            <button type="button" class="btn btn-icon btn-ghost" data-theme-toggle aria-label="Переключить тему"></button>
          </div>
        </header>
        <div id="view-container" class="view-container"></div>`;
    }

    if (bottomNav) {
      const items = [
        ['dashboard', 'home', 'Сегодня'],
        ['tasks', 'check-square', 'Дела'],
        ['calendar', 'calendar', 'Календарь'],
        ['notes', 'note', 'Заметки']
      ];
      bottomNav.innerHTML = items.map(([route, icon, label]) =>
        `<a class="nav-item bottom-nav-item" href="#/${route}" data-route="${route}">${I.get(icon, 22)}<span>${label}</span></a>`
      ).join('');
    }

    renderSideNavProjects();
    updateSideNavBadges();
    wireLayout();
  }

  function wireLayout() {
    const themeBtn = document.querySelector('[data-theme-toggle]');
    if (themeBtn) {
      function renderThemeIcon() {
        themeBtn.innerHTML = I.get(Store.state.settings.mode === 'dark' ? 'sun' : 'moon', 20);
      }
      renderThemeIcon();
      themeBtn.addEventListener('click', () => {
        const mode = Store.state.settings.mode === 'dark' ? 'light' : 'dark';
        Store.updateSettings({ mode });
        U.applyTheme(Store.state.settings.theme, mode);
        renderThemeIcon();
        U.haptic(8);
      });
      Store.on('settings', renderThemeIcon);
    }

    document.querySelector('.menu-btn')?.addEventListener('click', toggleDrawer);
    document.querySelector('.drawer-close-btn')?.addEventListener('click', closeDrawer);
    document.querySelector('#fab')?.addEventListener('click', toggleFabMenu);

    document.querySelector('[data-add-task]')?.addEventListener('click', () => {
      closeDrawer();
      window.PlannerViews.openTaskModal(null, { dueDate: U.todayISO() });
    });

    document.querySelector('[data-side-add-proj]')?.addEventListener('click', () => {
      closeDrawer();
      window.PlannerViews.openProjectModal();
    });

    document.querySelectorAll('#side-nav .nav-item').forEach((link) => {
      link.addEventListener('click', () => closeDrawer());
    });

    document.querySelector('[data-search-btn]')?.addEventListener('click', () => {
      closeOverlays();
      if (Store.state.route.view !== 'tasks') {
        Store.navigate('tasks', { tab: 'all' });
      }
      setTimeout(() => {
        document.querySelector('.search-bar input')?.focus();
      }, 120);
    });
  }

  /* ==================== Splash screen ==================== */

  function hideSplash() {
    const splash = document.getElementById('splash-screen');
    if (!splash) return;
    splash.classList.add('hidden');
    setTimeout(() => splash.remove(), 380);
  }

  function updateSplashStatus(text) {
    const el = document.getElementById('splash-status');
    if (el) el.textContent = text;
  }

  /* ==================== Offline indicator ==================== */

  function setupOfflineIndicator() {
    const indicator = document.createElement('div');
    indicator.className = 'offline-indicator';
    indicator.innerHTML = `${I.get('wifiOff', 16)}<span>Нет сети — работаем офлайн</span>`;
    document.body.appendChild(indicator);

    function update(online) {
      indicator.classList.toggle('visible', !online);
    }

    update(navigator.onLine);
    window.addEventListener('online', () => {
      update(true);
      Toast.success('Подключение восстановлено');
    });
    window.addEventListener('offline', () => update(false));
  }

  /* ==================== PWA Install ==================== */

  function setupPWA() {
    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      Store.state.installPromptEvent = e;
    });
    window.addEventListener('appinstalled', () => {
      Store.state.installPromptEvent = null;
      Toast.success('Planner Pro установлен');
    });
  }

  /* ==================== Bulk mode bar ==================== */

  function setupBulkMode() {
    const viewContainer = document.getElementById('view-container');
    if (!viewContainer) return;

    const observer = new MutationObserver(() => {
      if (!Store.state.bulkMode) {
        viewContainer.querySelectorAll('.task-item').forEach((item) => {
          if (item.dataset.bulkBound) return;
          item.dataset.bulkBound = '1';
          U.attachLongPress(item, () => {
            Store.toggleBulkMode(true);
            Store.toggleBulkItem(item.dataset.id);
            window.PlannerRouter.render();
          });
        });
      }
    });
    observer.observe(viewContainer, { childList: true, subtree: true });

    Store.on(['bulkSelection', 'bulkMode'], renderBulkBar);

    function renderBulkBar() {
      let bar = document.querySelector('.bulk-bar');
      const count = Store.state.bulkSelection.size;

      if (!Store.state.bulkMode || count === 0) {
        bar?.remove();
        return;
      }

      if (!bar) {
        bar = C.bulkBar(count, [
          {
            icon: 'check',
            label: 'Выполнить выбранные',
            onClick: async () => {
              await S.TaskService.bulkAction(Store.selectedIds, 'complete');
              Toast.success('Задачи отмечены');
              exitBulk();
            }
          },
          {
            icon: 'trash',
            label: 'Удалить в корзину',
            danger: true,
            onClick: async () => {
              await S.TaskService.bulkAction(Store.selectedIds, 'delete');
              Toast.info('Перемещено в корзину');
              exitBulk();
            }
          },
          {
            icon: 'closeSquare',
            label: 'Отменить выбор',
            onClick: exitBulk
          }
        ]);
        document.body.appendChild(bar);
      } else {
        const strong = bar.querySelector('strong');
        if (strong) strong.textContent = String(count);
      }

      function exitBulk() {
        Store.toggleBulkMode(false);
        bar?.remove();
        window.PlannerRouter.render();
      }
    }
  }

  /* ==================== Keyboard shortcuts ==================== */

  function setupShortcuts() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (C.Modal.hasOpen()) return;
        if (activeFabMenu) { closeFabMenu(); return; }
        if (drawerOpen) { closeDrawer(); return; }
        return;
      }
      if (C.Modal.hasOpen()) return;
      if (e.target.matches('input, textarea, [contenteditable="true"]')) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;

      switch (e.key.toLowerCase()) {
        case 'n': window.PlannerViews.openTaskModal(null, { dueDate: U.todayISO() }); break;
        case 'j': Store.navigate('tasks'); break;
        case 'c': Store.navigate('calendar'); break;
        case 'k': Store.navigate('notes'); break;
        case '/': {
          e.preventDefault();
          document.querySelector('.search-bar input')?.focus();
          break;
        }
        case '?': showShortcutsHelp(); break;
      }
    });
  }

  function showShortcutsHelp() {
    C.Modal.open({
      title: 'Горячие клавиши',
      size: 'compact',
      autoFocus: false,
      content: `
        <div class="legend" style="gap:10px">
          <div class="legend-item"><kbd>N</kbd><span>Новая задача</span></div>
          <div class="legend-item"><kbd>J</kbd><span>Раздел «Дела»</span></div>
          <div class="legend-item"><kbd>C</kbd><span>Календарь</span></div>
          <div class="legend-item"><kbd>K</kbd><span>Заметки</span></div>
          <div class="legend-item"><kbd>/</kbd><span>Поиск</span></div>
          <div class="legend-item"><kbd>Esc</kbd><span>Закрыть окно или меню</span></div>
        </div>`
    });
  }

  /* ==================== Drag & drop reorder ==================== */

  function setupDragAndDrop() {
    const container = document.getElementById('view-container');
    if (!container) return;

    container.addEventListener('dragstart', (e) => {
      const item = e.target.closest('.task-item');
      if (!item || Store.state.bulkMode) return;
      e.dataTransfer.setData('text/plain', item.dataset.id);
      item.classList.add('dragging');
      e.dataTransfer.effectAllowed = 'move';
    });

    container.addEventListener('dragend', (e) => {
      e.target.closest('.task-item')?.classList.remove('dragging');
      container.querySelectorAll('.drop-target').forEach((el) => el.classList.remove('drop-target'));
    });

    container.addEventListener('dragover', (e) => {
      const target = e.target.closest('.task-item');
      if (!target || target.classList.contains('dragging')) return;
      e.preventDefault();
      container.querySelectorAll('.drop-target').forEach((el) => el.classList.remove('drop-target'));
      target.classList.add('drop-target');
    });

    container.addEventListener('drop', async (e) => {
      e.preventDefault();
      const draggedId = e.dataTransfer.getData('text/plain');
      const target = e.target.closest('.task-item');
      if (!draggedId || !target || target.dataset.id === draggedId) return;
      const onto = Store.state.tasks.find((t) => t.id === target.dataset.id);
      if (!onto) return;
      await S.TaskService.update(draggedId, {
        dueDate: onto.dueDate,
        priority: onto.priority
      });
    });
  }

  /* ==================== Auto-backup (once a day) ==================== */

  async function maybeAutoBackup() {
    try {
      const last = await window.PlannerDB.getMeta('lastAutoBackup');
      const today = U.todayISO();
      if (last !== today) {
        await window.PlannerDB.createBackup();
        await window.PlannerDB.setMeta('lastAutoBackup', today);
      }
    } catch (err) {
      console.warn('[backup] Auto-backup failed:', err);
    }
  }

  /* ==================== Init ==================== */

  async function init() {
    updateSplashStatus('Загрузка настроек…');

    const savedTheme = await window.PlannerDB.getSetting('theme', 'ocean');
    const savedMode = await window.PlannerDB.getSetting(
      'mode',
      matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
    );
    const savedStartView = await window.PlannerDB.getSetting('startView', 'dashboard');
    const savedCompact = await window.PlannerDB.getSetting('compact', false);

    Store.updateSettings({
      theme: savedTheme,
      mode: savedMode,
      startView: savedStartView,
      compact: Boolean(savedCompact)
    });
    U.applyTheme(savedTheme, savedMode);
    document.body.classList.toggle('compact-mode', Boolean(savedCompact));

    Store.on('settings', (s) => {
      window.PlannerDB.setSetting('theme', s.theme);
      window.PlannerDB.setSetting('mode', s.mode);
      window.PlannerDB.setSetting('startView', s.startView);
      window.PlannerDB.setSetting('compact', Boolean(s.compact));
    });

    updateSplashStatus('Загрузка данных…');

    try {
      await Promise.all([
        S.TaskService.loadAll(),
        S.NoteService.loadAll(),
        S.ProjectService.loadAll(),
        S.TagService.loadAll()
      ]);
      await Promise.all([S.TaskService.purgeExpired(), S.NoteService.purgeExpired()]);
    } catch (err) {
      console.error('[init] Data load failed:', err);
      Toast.error('Не удалось загрузить данные');
    }

    updateSplashStatus('Запуск…');
    buildLayout();

    const app = document.getElementById('app');
    if (app) app.hidden = false;
    hideSplash();

    window.PlannerRouter.start();

    setupOfflineIndicator();
    setupPWA();
    setupBulkMode();
    setupDragAndDrop();
    setupShortcuts();
    maybeAutoBackup();

    let rerenderTimer;
    Store.on(['tasks', 'notes', 'projects'], () => {
      renderSideNavProjects();
      updateSideNavBadges();
      clearTimeout(rerenderTimer);
      rerenderTimer = setTimeout(() => window.PlannerRouter.render(), 40);
    });

    Store.state.loading = false;
    console.log(`[Planner Pro] v${window.APP_VERSION} ready`);
  }

  window.addEventListener('error', (e) => {
    console.error('[global]', e.error || e.message);
  });
  window.addEventListener('unhandledrejection', (e) => {
    console.error('[unhandled rejection]', e.reason);
  });

  window.PlannerApp = {
    closeOverlays,
    closeFabMenu,
    closeDrawer,
    toggleFabMenu,
    toggleDrawer
  };

  document.addEventListener('DOMContentLoaded', init);
})();
