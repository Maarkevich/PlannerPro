/* ============================================================
   Planner Pro — Компоненты интерфейса (v2.0.0)
   Modal (стек), Toast (исправлен duration:0), DatePicker,
   TimePicker, SelectPicker, Confirm, QuickAddBar,
   TaskItem, NoteCard, CalendarGrid, Timeline, ProgressRing,
   SearchBar, Segmented, BulkBar, SubtaskItem, TagInput.
============================================================ */
(function () {
  'use strict';

  const U = window.PlannerUtils;
  const I = window.PlannerIcons;
  const Store = window.PlannerStore;
  const esc = U.escapeHTML;

  /* ==================== Modal / BottomSheet (with stack) ==================== */

  const modalStack = [];

  function onGlobalModalKey(e) {
    if (!modalStack.length) return;
    const top = modalStack[modalStack.length - 1];
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      top.close();
      return;
    }
    if (e.key === 'Tab') {
      const focusables = [...top.el.querySelectorAll(
        'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), a[href]'
      )].filter((n) => n.offsetParent !== null);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        last.focus();
        e.preventDefault();
      } else if (!e.shiftKey && document.activeElement === last) {
        first.focus();
        e.preventDefault();
      }
    }
  }

  document.addEventListener('keydown', onGlobalModalKey);

  const Modal = {
    open({
      title = '',
      content = '',
      footer = '',
      size = 'default', // default | compact | wide
      showHeader = true,
      autoFocus = true,
      onClose = null,
      onMount = null
    }) {
      const root = document.getElementById('modal-root');
      if (!root) return null;

      const level = modalStack.length;
      const zBase = 900 + level * 20;

      const backdrop = document.createElement('div');
      backdrop.className = 'modal-backdrop';
      backdrop.style.zIndex = String(zBase);
      backdrop.innerHTML = `
        <div class="modal-sheet modal-size-${esc(size)}" style="z-index:${zBase + 1}" role="dialog" aria-modal="true" aria-label="${esc(title) || 'Диалоговое окно'}">
          <div class="modal-grabber" aria-hidden="true"></div>
          ${showHeader ? `
            <div class="modal-header">
              <h2 class="modal-title">${esc(title)}</h2>
              <button type="button" class="modal-close" aria-label="Закрыть">${I.get('x', 20)}</button>
            </div>` : ''}
          <div class="modal-body">${content}</div>
          ${footer ? `<div class="modal-footer">${footer}</div>` : ''}
        </div>`;

      root.appendChild(backdrop);

      let closed = false;
      const entry = { el: backdrop, close };
      modalStack.push(entry);
      document.body.classList.add('modal-open');

      function close() {
        if (closed) return;
        closed = true;
        const idx = modalStack.indexOf(entry);
        if (idx !== -1) modalStack.splice(idx, 1);
        if (modalStack.length === 0) {
          document.body.classList.remove('modal-open');
        }
        backdrop.classList.remove('visible');
        setTimeout(() => backdrop.remove(), 280);
        onClose?.();
      }

      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) close();
      });

      const closeBtn = backdrop.querySelector('.modal-close');
      if (closeBtn) closeBtn.addEventListener('click', close);

      const sheet = backdrop.querySelector('.modal-sheet');
      requestAnimationFrame(() => requestAnimationFrame(() => {
        backdrop.classList.add('visible');
        if (autoFocus) {
          const firstInput = sheet.querySelector('input:not([type="hidden"]), textarea');
          if (firstInput) firstInput.focus();
        }
      }));

      onMount?.(sheet, close);
      return { el: backdrop, sheet, close };
    },

    hasOpen() {
      return modalStack.length > 0;
    },

    closeTop() {
      if (modalStack.length) modalStack[modalStack.length - 1].close();
    }
  };

  /* ==================== Toast (fixed duration: 0) ==================== */

  const Toast = (() => {
    function ensureRoot() {
      let root = document.getElementById('toast-root');
      if (!root) {
        root = document.createElement('div');
        root.id = 'toast-root';
        document.body.appendChild(root);
      }
      root.classList.add('toast-root');
      root.setAttribute('aria-live', 'polite');
      return root;
    }

    function show({
      message,
      type = 'info',
      actionLabel = '',
      onAction = null,
      dismissible = false,
      onDismiss = null,
      duration = 3200
    }) {
      const root = ensureRoot();
      const toast = document.createElement('div');
      toast.className = `toast toast-${type}`;
      toast.setAttribute('role', 'status');
      const iconName = type === 'success' ? 'check-circle' : type === 'error' ? 'alertCircle' : 'info';
      toast.innerHTML = `<span class="toast-icon">${I.get(iconName, 20)}</span><span class="toast-message">${esc(message)}</span>`;

      let dismissed = false;
      let timer = null;

      function dismiss(fromUser = false) {
        if (dismissed) return;
        dismissed = true;
        if (timer) clearTimeout(timer);
        toast.classList.add('leaving');
        setTimeout(() => toast.remove(), 240);
        if (fromUser) onDismiss?.();
      }

      if (actionLabel) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-primary toast-action';
        btn.textContent = actionLabel;
        btn.addEventListener('click', () => {
          dismiss(false);
          onAction?.();
        });
        toast.appendChild(btn);
      }

      if (dismissible) {
        const xBtn = document.createElement('button');
        xBtn.type = 'button';
        xBtn.className = 'toast-close';
        xBtn.setAttribute('aria-label', 'Закрыть уведомление');
        xBtn.innerHTML = I.get('x', 16);
        xBtn.addEventListener('click', () => dismiss(true));
        toast.appendChild(xBtn);
      }

      root.appendChild(toast);

      // Only auto-dismiss when duration > 0 (fixes v1.0.1 bug where duration: 0 closed immediately)
      if (duration > 0) {
        timer = setTimeout(() => dismiss(false), duration);
      }

      return () => dismiss(false);
    }

    return {
      show,
      success: (m, d = 3000) => show({ message: m, type: 'success', duration: d }),
      error: (m, d = 3800) => show({ message: m, type: 'error', duration: d }),
      info: (m, d = 3200) => show({ message: m, type: 'info', duration: d }),
      update: ({ message, actionLabel, onAction, dismissible = true, onDismiss = null }) =>
        show({ message, type: 'info', actionLabel, onAction, dismissible, onDismiss, duration: 0 })
    };
  })();

  window.PlannerToast = Toast;

  /* ==================== Custom Confirm Dialog ==================== */

  const Confirm = {
    open({
      title = 'Подтверждение',
      message = '',
      confirmLabel = 'Подтвердить',
      cancelLabel = 'Отмена',
      danger = false,
      onConfirm = null
    }) {
      return Modal.open({
        title,
        size: 'compact',
        autoFocus: false,
        content: `<p class="confirm-message">${esc(message)}</p>`,
        footer: `
          <div class="modal-footer-row">
            <button type="button" class="btn btn-secondary" data-cancel>${esc(cancelLabel)}</button>
            <button type="button" class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-confirm>${esc(confirmLabel)}</button>
          </div>`,
        onMount(sheet, close) {
          sheet.querySelector('[data-cancel]').addEventListener('click', close);
          sheet.querySelector('[data-confirm]').addEventListener('click', async () => {
            close();
            await onConfirm?.();
          });
        }
      });
    }
  };

  /* ==================== Custom DatePicker ==================== */

  const DatePicker = {
    open({ value = null, title = 'Выберите дату', allowClear = true, onSelect } = {}) {
      const initial = value ? U.fromISODate(value) : new Date();
      let viewYear = initial.getFullYear();
      let viewMonth = initial.getMonth();
      let selected = value || null;

      function nextWeekendISO() {
        const d = new Date();
        const day = d.getDay();
        const add = day === 6 ? 7 : (6 - day);
        return U.toISODate(U.addDays(d, add));
      }

      const content = `
        <div class="picker-presets">
          <button type="button" class="preset-pill" data-preset="today">${I.get('sun', 14)}<span>Сегодня</span></button>
          <button type="button" class="preset-pill" data-preset="tomorrow">${I.get('arrowRight', 14)}<span>Завтра</span></button>
          <button type="button" class="preset-pill" data-preset="weekend">${I.get('sparkles', 14)}<span>Выходные</span></button>
          <button type="button" class="preset-pill" data-preset="week">${I.get('calendarDays', 14)}<span>Через неделю</span></button>
          ${allowClear ? `<button type="button" class="preset-pill preset-clear" data-preset="clear">${I.get('x', 14)}<span>Без даты</span></button>` : ''}
        </div>
        <div class="dp-header">
          <button type="button" class="btn btn-icon btn-ghost dp-nav" data-nav="prev" aria-label="Предыдущий месяц">${I.get('chevronLeft', 20)}</button>
          <span class="dp-month-label" data-label></span>
          <button type="button" class="btn btn-icon btn-ghost dp-nav" data-nav="next" aria-label="Следующий месяц">${I.get('chevronRight', 20)}</button>
        </div>
        <div class="calendar-weekdays">${U.WEEKDAYS_SHORT.map((d) => `<span>${d}</span>`).join('')}</div>
        <div class="calendar-grid dp-grid" data-grid></div>
      `;

      return Modal.open({
        title,
        size: 'compact',
        autoFocus: false,
        content,
        onMount(sheet, close) {
          const labelEl = sheet.querySelector('[data-label]');
          const gridEl = sheet.querySelector('[data-grid]');

          function pick(iso) {
            selected = iso;
            U.haptic(8);
            onSelect?.(iso);
            close();
          }

          function renderGrid() {
            labelEl.textContent = `${U.MONTHS_NOM[viewMonth]} ${viewYear}`;
            gridEl.innerHTML = '';
            U.monthMatrix(viewYear, viewMonth).forEach((cell) => {
              const btn = document.createElement('button');
              btn.type = 'button';
              btn.className = 'cal-day dp-day';
              if (!cell.inMonth) btn.classList.add('other-month');
              if (cell.isToday) btn.classList.add('today');
              if (selected === cell.iso) btn.classList.add('selected');
              btn.textContent = cell.date.getDate();
              btn.setAttribute('aria-label', U.formatFullDate(cell.date));
              btn.addEventListener('click', () => pick(cell.iso));
              gridEl.appendChild(btn);
            });
          }

          sheet.querySelector('[data-nav="prev"]').addEventListener('click', () => {
            const d = U.addMonths(new Date(viewYear, viewMonth, 1), -1);
            viewYear = d.getFullYear();
            viewMonth = d.getMonth();
            renderGrid();
          });
          sheet.querySelector('[data-nav="next"]').addEventListener('click', () => {
            const d = U.addMonths(new Date(viewYear, viewMonth, 1), 1);
            viewYear = d.getFullYear();
            viewMonth = d.getMonth();
            renderGrid();
          });

          sheet.querySelectorAll('[data-preset]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const p = btn.dataset.preset;
              if (p === 'today') pick(U.todayISO());
              else if (p === 'tomorrow') pick(U.toISODate(U.addDays(new Date(), 1)));
              else if (p === 'weekend') pick(nextWeekendISO());
              else if (p === 'week') pick(U.toISODate(U.addDays(new Date(), 7)));
              else if (p === 'clear') pick(null);
            });
          });

          renderGrid();
        }
      });
    }
  };

  /* ==================== Custom TimePicker ==================== */

  const TimePicker = {
    open({ value = '', title = 'Выберите время', onSelect } = {}) {
      let hour = 9;
      let minute = 0;
      if (value && /^\d{1,2}:\d{2}$/.test(value)) {
        const [h, m] = value.split(':').map(Number);
        hour = Math.max(0, Math.min(23, h));
        minute = Math.max(0, Math.min(59, m));
      }

      const presets = ['08:00', '09:00', '10:00', '12:00', '14:00', '16:00', '18:00', '20:00'];
      const minuteSteps = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55];

      const fmt = (h, m) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;

      const content = `
        <div class="tp-display">
          <span class="tp-time" data-preview>${fmt(hour, minute)}</span>
          <div class="tp-fine">
            <button type="button" class="btn btn-icon btn-ghost tp-step" data-step="-1" aria-label="Минус 1 минута">${I.get('minus', 16)}</button>
            <span class="tp-fine-label">1 мин</span>
            <button type="button" class="btn btn-icon btn-ghost tp-step" data-step="1" aria-label="Плюс 1 минута">${I.get('plus', 16)}</button>
          </div>
        </div>
        <div class="picker-presets">
          ${presets.map((t) => `<button type="button" class="preset-pill" data-tp-preset="${t}">${t}</button>`).join('')}
        </div>
        <div class="tp-section-label">Часы</div>
        <div class="tp-hours-grid" data-hours>
          ${Array.from({ length: 24 }, (_, i) => `<button type="button" class="tp-cell" data-h="${i}">${String(i).padStart(2, '0')}</button>`).join('')}
        </div>
        <div class="tp-section-label">Минуты</div>
        <div class="tp-minutes-grid" data-minutes>
          ${minuteSteps.map((m) => `<button type="button" class="tp-cell" data-m="${m}">${String(m).padStart(2, '0')}</button>`).join('')}
        </div>
      `;

      const footer = `
        <div class="modal-footer-row">
          <button type="button" class="btn btn-secondary" data-clear>Очистить</button>
          <button type="button" class="btn btn-primary" data-done>Готово</button>
        </div>`;

      return Modal.open({
        title,
        size: 'compact',
        autoFocus: false,
        content,
        footer,
        onMount(sheet, close) {
          const preview = sheet.querySelector('[data-preview]');

          function sync() {
            preview.textContent = fmt(hour, minute);
            sheet.querySelectorAll('[data-h]').forEach((b) => {
              b.classList.toggle('active', Number(b.dataset.h) === hour);
            });
            sheet.querySelectorAll('[data-m]').forEach((b) => {
              b.classList.toggle('active', Number(b.dataset.m) === minute);
            });
          }

          sheet.querySelectorAll('[data-h]').forEach((b) => {
            b.addEventListener('click', () => {
              hour = Number(b.dataset.h);
              U.haptic(5);
              sync();
            });
          });

          sheet.querySelectorAll('[data-m]').forEach((b) => {
            b.addEventListener('click', () => {
              minute = Number(b.dataset.m);
              U.haptic(5);
              sync();
            });
          });

          sheet.querySelectorAll('[data-tp-preset]').forEach((b) => {
            b.addEventListener('click', () => {
              const [h, m] = b.dataset.tpPreset.split(':').map(Number);
              hour = h;
              minute = m;
              U.haptic(8);
              sync();
            });
          });

          sheet.querySelectorAll('[data-step]').forEach((b) => {
            b.addEventListener('click', () => {
              const delta = Number(b.dataset.step);
              let total = hour * 60 + minute + delta;
              if (total < 0) total = 24 * 60 - 1;
              if (total >= 24 * 60) total = 0;
              hour = Math.floor(total / 60);
              minute = total % 60;
              U.haptic(5);
              sync();
            });
          });

          sheet.querySelector('[data-clear]').addEventListener('click', () => {
            onSelect?.('');
            close();
          });

          sheet.querySelector('[data-done]').addEventListener('click', () => {
            onSelect?.(fmt(hour, minute));
            close();
          });

          sync();
        }
      });
    }
  };

  /* ==================== Custom SelectPicker ==================== */

  const SelectPicker = {
    open({ title = 'Выберите вариант', options = [], value = '', onSelect } = {}) {
      const content = `<div class="select-list" role="listbox">${
        options.map((opt) => {
          const active = String(opt.value ?? '') === String(value ?? '');
          const dot = opt.color ? `<span class="project-dot" style="background:${esc(opt.color)}"></span>` : '';
          const icon = opt.icon ? `<span class="select-opt-icon">${I.get(opt.icon, 18)}</span>` : '';
          return `
            <button type="button" class="select-option ${active ? 'active' : ''}" role="option" aria-selected="${active}" data-val="${esc(opt.value ?? '')}">
              ${dot}${icon}
              <span class="select-opt-label">${esc(opt.label)}</span>
              ${active ? `<span class="select-opt-check">${I.get('check', 18)}</span>` : ''}
            </button>`;
        }).join('')
      }</div>`;

      return Modal.open({
        title,
        size: 'compact',
        autoFocus: false,
        content,
        onMount(sheet, close) {
          sheet.querySelectorAll('.select-option').forEach((btn) => {
            btn.addEventListener('click', () => {
              U.haptic(6);
              onSelect?.(btn.dataset.val);
              close();
            });
          });
        }
      });
    }
  };

  /* ==================== EmptyState ==================== */

  function emptyState(icon, text, actionLabel = '', onAction = null) {
    const wrap = document.createElement('div');
    wrap.className = 'empty-state';
    wrap.innerHTML = `<div class="empty-state-icon">${I.get(icon, 40)}</div><p>${esc(text)}</p>`;
    if (actionLabel) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-primary';
      btn.innerHTML = `${I.get('plus', 18)}<span>${esc(actionLabel)}</span>`;
      btn.addEventListener('click', onAction);
      wrap.appendChild(btn);
    }
    return wrap;
  }

  /* ==================== QuickAddBar ==================== */

  function quickAddBar({
    placeholder = 'Быстро добавить задачу…',
    defaultDueDate = null,
    onSubmit,
    onExpand
  } = {}) {
    let dueDate = defaultDueDate;
    let priority = 'medium';
    const prioCycle = ['medium', 'high', 'low'];

    const wrap = document.createElement('form');
    wrap.className = 'quick-add';
    wrap.innerHTML = `
      <div class="quick-add-row">
        <span class="quick-add-lead">${I.get('plus', 20)}</span>
        <input type="text" class="quick-add-input" placeholder="${esc(placeholder)}" maxlength="200" aria-label="${esc(placeholder)}">
        ${onExpand ? `<button type="button" class="quick-add-icon-btn" data-expand title="Подробная форма" aria-label="Открыть подробную форму">${I.get('sliders', 18)}</button>` : ''}
        <button type="submit" class="quick-add-submit" aria-label="Добавить">${I.get('arrowRight', 18)}</button>
      </div>
      <div class="quick-add-tools">
        <button type="button" class="qa-pill" data-qa-date>${I.get('calendar', 14)}<span data-qa-date-label></span></button>
        <button type="button" class="qa-pill" data-qa-prio><span class="project-dot" data-qa-prio-dot></span><span data-qa-prio-label></span></button>
      </div>
    `;

    const input = wrap.querySelector('.quick-add-input');
    const dateBtn = wrap.querySelector('[data-qa-date]');
    const dateLabel = wrap.querySelector('[data-qa-date-label]');
    const prioBtn = wrap.querySelector('[data-qa-prio]');
    const prioDot = wrap.querySelector('[data-qa-prio-dot]');
    const prioLabel = wrap.querySelector('[data-qa-prio-label]');
    const expandBtn = wrap.querySelector('[data-expand]');

    function sync() {
      dateLabel.textContent = dueDate ? U.formatRelativeDate(dueDate) : 'Без даты';
      dateBtn.classList.toggle('active', Boolean(dueDate));
      const p = I.PRIORITY[priority] || I.PRIORITY.medium;
      prioDot.style.background = p.color;
      prioLabel.textContent = p.label;
    }

    dateBtn.addEventListener('click', () => {
      DatePicker.open({
        value: dueDate,
        title: 'Срок задачи',
        onSelect: (iso) => {
          dueDate = iso;
          sync();
          input.focus();
        }
      });
    });

    prioBtn.addEventListener('click', () => {
      const idx = prioCycle.indexOf(priority);
      priority = prioCycle[(idx + 1) % prioCycle.length];
      U.haptic(6);
      sync();
    });

    if (expandBtn) {
      expandBtn.addEventListener('click', () => {
        onExpand({ title: input.value.trim(), dueDate, priority });
      });
    }

    wrap.addEventListener('submit', async (e) => {
      e.preventDefault();
      const title = input.value.trim();
      if (!title) {
        input.focus();
        return;
      }
      input.value = '';
      await onSubmit?.({ title, dueDate, priority });
      U.haptic(10);
      sync();
    });

    sync();
    return wrap;
  }

  /* ==================== Badges / Helpers ==================== */

  function priorityDot(priority) {
    const p = I.PRIORITY[priority] || I.PRIORITY.low;
    return `<span class="project-dot" style="background:${p.color}" title="${p.label}"></span>`;
  }

  function projectBadge(projectId, projects) {
    const project = projects.find((p) => p.id === projectId);
    if (!project) return '';
    return `<span class="task-project-pill"><span class="project-dot" style="background:${esc(project.color)}"></span><span>${esc(project.name)}</span></span>`;
  }

  /* ==================== TaskItem ==================== */

  function taskItem(task, { projects = [], onToggle, onOpen, onDelete, showRelativeDate = true } = {}) {
    const isCompleted = task.status === 'completed';
    const isOverdue = !isCompleted && task.dueDate && task.dueDate < U.todayISO();
    const isSelected = Store.state.bulkMode && Store.state.bulkSelection.has(task.id);

    const el = document.createElement('article');
    el.className = `task-item priority-${task.priority}${isCompleted ? ' completed' : ''}${isOverdue ? ' overdue' : ''}${isSelected ? ' selected' : ''}`;
    el.dataset.id = task.id;
    el.setAttribute('role', 'listitem');
    el.setAttribute('tabindex', '0');
    el.draggable = !Store.state.bulkMode;

    const metaParts = [];

    if (task.dueDate) {
      const label = showRelativeDate
        ? U.formatRelativeDate(task.dueDate)
        : U.formatShortDate(U.fromISODate(task.dueDate));
      metaParts.push(`<span class="task-meta-chip ${isOverdue ? 'meta-overdue' : ''}">${I.get('calendar', 12)}<span>${esc(label)}</span></span>`);
    }
    if (task.startTime) {
      metaParts.push(`<span class="task-meta-chip">${I.get('clock', 12)}<span>${esc(task.startTime)}${task.endTime ? '–' + esc(task.endTime) : ''}</span></span>`);
    }
    if (task.projectId) {
      const proj = projectBadge(task.projectId, projects);
      if (proj) metaParts.push(proj);
    }
    if (task.repeat && task.repeat !== 'none') {
      metaParts.push(`<span class="task-meta-chip" title="Повторяющаяся задача">${I.get('repeat', 12)}</span>`);
    }
    if (task.subtasks?.length) {
      const done = task.subtasks.filter((s) => s.completed).length;
      metaParts.push(`<span class="task-meta-chip">${I.get('listChecks', 12)}<span>${done}/${task.subtasks.length}</span></span>`);
    }
    (task.tags || []).slice(0, 3).forEach((t) => {
      metaParts.push(`<span class="task-tag-pill">#${esc(t)}</span>`);
    });

    const checkIcon = Store.state.bulkMode
      ? (isSelected ? I.get('check', 14) : '')
      : I.get('check', 14);

    el.innerHTML = `
      <button type="button" class="task-check${Store.state.bulkMode ? ' bulk-check' : ''}${isSelected ? ' checked' : ''}" aria-label="${Store.state.bulkMode ? 'Выбрать задачу' : (isCompleted ? 'Вернуть в работу' : 'Выполнить')}">
        ${checkIcon}
      </button>
      <div class="task-body">
        <div class="task-title">${esc(task.title)}</div>
        ${metaParts.length ? `<div class="task-meta">${metaParts.join('')}</div>` : ''}
      </div>
      ${!Store.state.bulkMode ? `<button type="button" class="task-quick-del" aria-label="Удалить задачу" title="В корзину">${I.get('trash', 16)}</button>` : ''}`;

    const checkBtn = el.querySelector('.task-check');
    checkBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (Store.state.bulkMode) {
        Store.toggleBulkItem(task.id);
        el.classList.toggle('selected', Store.state.bulkSelection.has(task.id));
        checkBtn.classList.toggle('checked', Store.state.bulkSelection.has(task.id));
        checkBtn.innerHTML = Store.state.bulkSelection.has(task.id) ? I.get('check', 14) : '';
        return;
      }
      onToggle?.(task);
    });

    const quickDel = el.querySelector('.task-quick-del');
    if (quickDel) {
      quickDel.addEventListener('click', (e) => {
        e.stopPropagation();
        onDelete?.(task);
      });
    }

    el.addEventListener('click', () => {
      if (Store.state.bulkMode) {
        Store.toggleBulkItem(task.id);
        el.classList.toggle('selected', Store.state.bulkSelection.has(task.id));
        checkBtn.classList.toggle('checked', Store.state.bulkSelection.has(task.id));
        checkBtn.innerHTML = Store.state.bulkSelection.has(task.id) ? I.get('check', 14) : '';
        return;
      }
      onOpen?.(task);
    });

    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        el.click();
      }
    });

    if (!Store.state.bulkMode) {
      U.attachSwipe(el, {
        onComplete: () => onToggle?.(task),
        onDelete: () => onDelete?.(task)
      });
    }

    return el;
  }

  /* ==================== NoteCard ==================== */

  const expandedNoteCards = new Set();

  function noteCard(note, { projects = [], onOpen, onTogglePin, onToggleFavorite, onDelete, onToggleCheck } = {}) {
    const callbacks = { projects, onOpen, onTogglePin, onToggleFavorite, onDelete, onToggleCheck };
    const colorKey = note.color && note.color !== 'default' ? note.color : 'default';
    const el = document.createElement('article');
    el.className = `card note-card pressable note-color-${esc(colorKey)}`;
    el.dataset.id = note.id;
    el.setAttribute('role', 'article');
    el.setAttribute('tabindex', '0');

    const preview = U.stripHTML(note.content || '').slice(0, 150);
    const project = projects.find((p) => p.id === note.projectId);
    const checklist = Array.isArray(note.checklist) ? note.checklist : [];
    const doneCount = checklist.filter((i) => i.done).length;
    const isExpanded = expandedNoteCards.has(note.id);

    // Show unchecked items first, crossed-off items below (preserving relative order)
    const orderedChecklist = [
      ...checklist.filter((i) => !i.done),
      ...checklist.filter((i) => i.done)
    ];
    const visibleItems = isExpanded ? orderedChecklist : orderedChecklist.slice(0, 3);
    const hiddenCount = checklist.length - 3;

    const checklistHTML = checklist.length ? `
      <div class="note-card-checklist">
        ${visibleItems.map((item) => `
          <button type="button" class="note-card-check-row ${item.done ? 'done' : ''}" data-check-id="${esc(item.id)}" aria-pressed="${item.done ? 'true' : 'false'}">
            <span class="mini-box">${item.done ? I.get('check', 11) : ''}</span>
            <span class="note-card-check-text">${esc(item.text)}</span>
          </button>`).join('')}
        ${hiddenCount > 0 ? `
          <button type="button" class="note-card-more" data-toggle-expand aria-expanded="${isExpanded ? 'true' : 'false'}">
            ${I.get(isExpanded ? 'chevronUp' : 'chevronDown', 14)}
            <span>${isExpanded ? 'Свернуть' : `Ещё ${hiddenCount}`}</span>
          </button>` : ''}
      </div>` : '';

    el.innerHTML = `
      <div class="note-card-actions">
        <button type="button" class="note-action-btn note-fav-btn ${note.isFavorite ? 'active' : ''}" aria-label="${note.isFavorite ? 'Убрать из избранного' : 'В избранное'}" title="Избранное">${I.get(note.isFavorite ? 'starFilled' : 'star', 15)}</button>
        <button type="button" class="note-action-btn note-pin-btn ${note.isPinned ? 'pinned' : ''}" aria-label="${note.isPinned ? 'Открепить' : 'Закрепить'}" title="Закрепить">${I.get('pin', 15)}</button>
        ${onDelete ? `<button type="button" class="note-action-btn note-del-btn" aria-label="Удалить заметку" title="В корзину">${I.get('trash', 15)}</button>` : ''}
      </div>
      <h3>${esc(note.title || 'Без названия')}</h3>
      ${checklistHTML}
      ${preview ? `<div class="note-preview">${esc(preview)}</div>` : ''}
      <div class="note-footer">
        ${project ? `<span class="task-project-pill"><span class="project-dot" style="background:${esc(project.color)}"></span><span>${esc(project.name)}</span></span>` : ''}
        ${checklist.length ? `<span class="note-progress-pill">${I.get('listChecks', 12)}<span>${doneCount}/${checklist.length}</span></span>` : ''}
        <span class="note-date">${U.formatShortDate(new Date(note.updatedAt || Date.now()))}</span>
      </div>`;

    el.addEventListener('click', () => onOpen?.(note));
    el.addEventListener('keydown', (e) => {
      if (e.target.closest('button')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onOpen?.(note);
      }
    });

    el.querySelectorAll('.note-card-check-row').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const item = checklist.find((i) => i.id === btn.dataset.checkId);
        if (!item) return;
        U.haptic(6);
        onToggleCheck?.(note, item);
      });
    });

    const expandBtn = el.querySelector('[data-toggle-expand]');
    if (expandBtn) {
      expandBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        U.haptic(5);
        if (expandedNoteCards.has(note.id)) expandedNoteCards.delete(note.id);
        else expandedNoteCards.add(note.id);
        el.replaceWith(noteCard(note, callbacks));
      });
    }

    el.querySelector('.note-pin-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      onTogglePin?.(note);
    });
    el.querySelector('.note-fav-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      onToggleFavorite?.(note);
    });
    el.querySelector('.note-del-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      onDelete?.(note);
    });

    return el;
  }

  /* ==================== CalendarGrid ==================== */

  function calendarGrid(year, month, { selectedISO = null, tasksByDate = {}, onSelectDay, onPrevMonth, onNextMonth } = {}) {
    const wrap = document.createElement('section');
    wrap.className = 'calendar-view card';

    wrap.innerHTML = `
      <div class="calendar-header">
        <button type="button" class="btn btn-icon btn-ghost" data-nav="prev" aria-label="Предыдущий месяц">${I.get('chevronLeft', 20)}</button>
        <h2 class="calendar-month-label">${U.MONTHS_NOM[month]} ${year}</h2>
        <button type="button" class="btn btn-icon btn-ghost" data-nav="next" aria-label="Следующий месяц">${I.get('chevronRight', 20)}</button>
      </div>
      <div class="calendar-weekdays">${U.WEEKDAYS_SHORT.map((d) => `<span>${d}</span>`).join('')}</div>
      <div class="calendar-grid"></div>`;

    const grid = wrap.querySelector('.calendar-grid');
    U.monthMatrix(year, month).forEach((cell) => {
      const dayTasks = tasksByDate[cell.iso] || [];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cal-day';
      if (!cell.inMonth) btn.classList.add('other-month');
      if (cell.isToday) btn.classList.add('today');
      if (selectedISO === cell.iso) btn.classList.add('selected');

      const dots = dayTasks.slice(0, 3).map((t) => {
        const c = I.PRIORITY[t.priority]?.color || 'var(--accent)';
        return `<span class="cal-dot" style="background:${c}"></span>`;
      }).join('');

      btn.innerHTML = `<span class="cal-day-num">${cell.date.getDate()}</span>${dots ? `<span class="cal-dots">${dots}</span>` : ''}`;
      btn.setAttribute('aria-label', `${U.formatFullDate(cell.date)}, задач: ${dayTasks.length}`);
      btn.addEventListener('click', () => onSelectDay?.(cell.iso));
      grid.appendChild(btn);
    });

    wrap.querySelector('[data-nav="prev"]').addEventListener('click', onPrevMonth);
    wrap.querySelector('[data-nav="next"]').addEventListener('click', onNextMonth);
    return wrap;
  }

  /* ==================== WeekStrip ==================== */

  function weekStrip(selectedISO, { tasksByDate = {}, onSelectDay, onPrevWeek, onNextWeek } = {}) {
    const days = U.weekMatrix(selectedISO || U.todayISO());
    const wrap = document.createElement('section');
    wrap.className = 'week-strip card';

    const first = days[0].date;
    const last = days[6].date;
    const rangeLabel = first.getMonth() === last.getMonth()
      ? `${first.getDate()}–${last.getDate()} ${U.MONTHS_GEN[first.getMonth()]}`
      : `${first.getDate()} ${U.MONTHS_SHORT[first.getMonth()]} – ${last.getDate()} ${U.MONTHS_SHORT[last.getMonth()]}`;

    wrap.innerHTML = `
      <div class="calendar-header">
        <button type="button" class="btn btn-icon btn-ghost" data-nav="prev" aria-label="Предыдущая неделя">${I.get('chevronLeft', 20)}</button>
        <h2 class="calendar-month-label">${rangeLabel}</h2>
        <button type="button" class="btn btn-icon btn-ghost" data-nav="next" aria-label="Следующая неделя">${I.get('chevronRight', 20)}</button>
      </div>
      <div class="week-grid"></div>`;

    const grid = wrap.querySelector('.week-grid');
    days.forEach((day) => {
      const count = (tasksByDate[day.iso] || []).length;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'week-day';
      if (day.isToday) btn.classList.add('today');
      if (selectedISO === day.iso) btn.classList.add('selected');
      btn.innerHTML = `
        <span class="week-day-name">${day.weekday}</span>
        <span class="week-day-num">${day.date.getDate()}</span>
        ${count ? `<span class="week-day-count">${count}</span>` : '<span class="week-day-spacer"></span>'}`;
      btn.addEventListener('click', () => onSelectDay?.(day.iso));
      grid.appendChild(btn);
    });

    wrap.querySelector('[data-nav="prev"]').addEventListener('click', onPrevWeek);
    wrap.querySelector('[data-nav="next"]').addEventListener('click', onNextWeek);
    return wrap;
  }

  /* ==================== Timeline (accurate minutes + click-to-add) ==================== */

  function timeline(tasksWithTime, dateISO, { onOpenTask, onAddAtHour } = {}) {
    const HOUR_H = 56;
    const wrap = document.createElement('div');
    wrap.className = 'timeline card';

    const scrollArea = document.createElement('div');
    scrollArea.className = 'timeline-scroll';

    const canvas = document.createElement('div');
    canvas.className = 'timeline-canvas';
    canvas.style.height = `${24 * HOUR_H}px`;

    for (let h = 0; h < 24; h++) {
      const row = document.createElement('div');
      row.className = 'timeline-hour-row';
      row.style.top = `${h * HOUR_H}px`;
      row.style.height = `${HOUR_H}px`;
      row.innerHTML = `<div class="timeline-hour-label">${String(h).padStart(2, '0')}:00</div><div class="timeline-hour-slot" data-hour="${h}"></div>`;
      if (onAddAtHour) {
        row.querySelector('.timeline-hour-slot').addEventListener('click', () => onAddAtHour(h));
      }
      canvas.appendChild(row);
    }

    // Current time line if viewing today
    if (dateISO === U.todayISO()) {
      const now = new Date();
      const nowTop = ((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_H;
      const line = document.createElement('div');
      line.className = 'timeline-now-line';
      line.style.top = `${nowTop}px`;
      canvas.appendChild(line);
    }

    // Compute exact minute ranges
    const events = tasksWithTime
      .filter((t) => t.startTime && /^\d{1,2}:\d{2}$/.test(t.startTime))
      .map((task) => {
        const [sh, sm] = task.startTime.split(':').map(Number);
        const startMin = sh * 60 + (sm || 0);
        let endMin = startMin + 45;
        if (task.endTime && /^\d{1,2}:\d{2}$/.test(task.endTime)) {
          const [eh, em] = task.endTime.split(':').map(Number);
          const candidate = eh * 60 + (em || 0);
          if (candidate > startMin) endMin = candidate;
        }
        return { task, startMin, endMin };
      })
      .sort((a, b) => a.startMin - b.startMin);

    events.forEach((ev, idx) => {
      const overlaps = events.filter((o, oi) => oi !== idx && o.startMin < ev.endMin && o.endMin > ev.startMin);
      const colCount = overlaps.length + 1;
      const colIndex = overlaps.filter((o) => o.startMin < ev.startMin || (o.startMin === ev.startMin && events.indexOf(o) < idx)).length;

      const top = (ev.startMin / 60) * HOUR_H;
      const height = Math.max(((ev.endMin - ev.startMin) / 60) * HOUR_H - 2, 28);
      const widthPct = 100 / colCount;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `timeline-event priority-${ev.task.priority}`;
      btn.style.top = `${top}px`;
      btn.style.height = `${height}px`;
      btn.style.left = `calc(60px + ${colIndex * widthPct}% * 0.85)`;
      btn.style.width = `calc((100% - 68px) / ${colCount} - 2px)`;
      btn.innerHTML = `<strong>${esc(ev.task.title)}</strong><small>${esc(ev.task.startTime)}${ev.task.endTime ? '–' + esc(ev.task.endTime) : ''}</small>`;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        onOpenTask?.(ev.task);
      });
      canvas.appendChild(btn);
    });

    scrollArea.appendChild(canvas);
    wrap.appendChild(scrollArea);

    // Auto-scroll to first event or 08:00
    requestAnimationFrame(() => {
      const targetMin = events.length ? Math.max(0, events[0].startMin - 60) : 8 * 60;
      scrollArea.scrollTop = (targetMin / 60) * HOUR_H;
    });

    return wrap;
  }

  /* ==================== SearchBar ==================== */

  function searchBar({ placeholder = 'Поиск…', value = '', onInput, onClear }) {
    const wrap = document.createElement('div');
    wrap.className = 'search-bar';
    wrap.innerHTML = `
      ${I.get('search', 18)}
      <input type="search" placeholder="${esc(placeholder)}" value="${esc(value)}" aria-label="${esc(placeholder)}">
      <button type="button" class="search-clear" style="display:${value ? 'flex' : 'none'}" aria-label="Очистить">${I.get('x', 16)}</button>`;

    const input = wrap.querySelector('input');
    const clearBtn = wrap.querySelector('.search-clear');

    input.addEventListener('input', () => {
      clearBtn.style.display = input.value ? 'flex' : 'none';
      onInput?.(input.value.trim());
    });

    clearBtn.addEventListener('click', () => {
      input.value = '';
      clearBtn.style.display = 'none';
      input.focus();
      onInput?.('');
      onClear?.();
    });

    return wrap;
  }

  /* ==================== ProgressRing (fixed gradient & %) ==================== */

  let ringIdCounter = 0;

  function progressRing(percent = 0) {
    const r = 36;
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, percent));
    const uid = `ringGrad-${++ringIdCounter}`;

    const wrap = document.createElement('div');
    wrap.className = 'progress-ring';
    wrap.innerHTML = `
      <svg width="88" height="88" viewBox="0 0 88 88" aria-hidden="true">
        <defs>
          <linearGradient id="${uid}" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
            <stop offset="100%" stop-color="#dbeafe" stop-opacity="0.85"/>
          </linearGradient>
        </defs>
        <circle class="track" cx="44" cy="44" r="${r}" fill="none" stroke-width="8"/>
        <circle class="bar" cx="44" cy="44" r="${r}" fill="none" stroke-width="8"
          stroke="url(#${uid})" stroke-linecap="round"
          stroke-dasharray="${c}" stroke-dashoffset="${c}"/>
      </svg>
      <div class="progress-ring-label">0%</div>`;

    requestAnimationFrame(() => setTimeout(() => {
      const bar = wrap.querySelector('.bar');
      const labelEl = wrap.querySelector('.progress-ring-label');
      if (bar) bar.style.strokeDashoffset = String(c * (1 - clamped / 100));
      if (labelEl) U.animateNumber(labelEl, Math.round(clamped), 650, '%');
    }, 60));

    return wrap;
  }

  /* ==================== Segmented control ==================== */

  function segmented(options, activeValue, onChange) {
    const wrap = document.createElement('div');
    wrap.className = 'segmented';
    options.forEach(({ value, label }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      if (value === activeValue) btn.classList.add('active');
      btn.addEventListener('click', () => {
        wrap.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        onChange?.(value);
      });
      wrap.appendChild(btn);
    });
    return wrap;
  }

  /* ==================== Bulk bar ==================== */

  function bulkBar(count, actions) {
    const bar = document.createElement('div');
    bar.className = 'bulk-bar';
    bar.innerHTML = `<span class="bulk-count">Выбрано: <strong>${count}</strong></span>`;
    actions.forEach(({ icon, label, onClick, danger }) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-icon btn-ghost';
      btn.title = label;
      btn.setAttribute('aria-label', label);
      btn.innerHTML = I.get(icon, 20);
      if (danger) btn.style.color = '#ef4444';
      btn.addEventListener('click', onClick);
      bar.appendChild(btn);
    });
    return bar;
  }

  /* ==================== SubtaskItem ==================== */

  function subtaskItem(subtask, { onToggle, onRemove } = {}) {
    const el = document.createElement('div');
    el.className = `subtask-item${subtask.completed ? ' completed' : ''}`;
    el.dataset.id = subtask.id;

    el.innerHTML = `
      <button type="button" class="task-check${subtask.completed ? ' checked' : ''}" aria-label="${subtask.completed ? 'Вернуть подзадачу' : 'Выполнить подзадачу'}">${I.get('check', 12)}</button>
      <span class="subtask-text">${esc(subtask.title)}</span>
      <button type="button" class="subtask-remove" aria-label="Удалить подзадачу">${I.get('x', 14)}</button>`;

    el.querySelector('.task-check').addEventListener('click', () => onToggle?.(subtask));
    el.querySelector('.subtask-remove').addEventListener('click', () => onRemove?.(subtask));
    return el;
  }

  /* ==================== TagInput (isolated Enter key) ==================== */

  function tagInput({ tags = [], suggestions = [], onChange } = {}) {
    const container = document.createElement('div');
    const wrap = document.createElement('div');
    wrap.className = 'tag-input-wrap';
    const suggWrap = document.createElement('div');
    suggWrap.className = 'tag-suggestions';
    container.appendChild(wrap);
    container.appendChild(suggWrap);

    let currentTags = [...tags];

    function addTag(raw) {
      const clean = String(raw || '').trim().toLowerCase().replace(/^#/, '').replace(/,/g, '');
      if (clean && !currentTags.includes(clean)) {
        currentTags.push(clean);
        onChange?.([...currentTags]);
        render();
      }
    }

    function render() {
      wrap.innerHTML = '';
      currentTags.forEach((tag) => {
        const chip = document.createElement('span');
        chip.className = 'tag-chip';
        chip.innerHTML = `<span>#${esc(tag)}</span><button type="button" aria-label="Удалить тег">${I.get('x', 12)}</button>`;
        chip.querySelector('button').addEventListener('click', () => {
          currentTags = currentTags.filter((t) => t !== tag);
          onChange?.([...currentTags]);
          render();
        });
        wrap.appendChild(chip);
      });

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'tag-inline-input';
      input.placeholder = currentTags.length ? 'Ещё тег…' : 'Добавить тег…';
      input.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ',') && input.value.trim()) {
          e.preventDefault();
          e.stopPropagation();
          addTag(input.value);
          input.value = '';
        } else if (e.key === 'Enter') {
          e.preventDefault();
          e.stopPropagation();
        } else if (e.key === 'Backspace' && !input.value && currentTags.length) {
          currentTags.pop();
          onChange?.([...currentTags]);
          render();
        }
      });
      wrap.appendChild(input);

      suggWrap.innerHTML = '';
      suggestions
        .filter((s) => !currentTags.includes(s))
        .slice(0, 6)
        .forEach((s) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'chip chip-sm';
          btn.textContent = `#${s}`;
          btn.addEventListener('click', () => addTag(s));
          suggWrap.appendChild(btn);
        });
    }

    render();
    return container;
  }

  window.PlannerComponents = {
    Modal,
    Toast,
    Confirm,
    DatePicker,
    TimePicker,
    SelectPicker,
    emptyState,
    quickAddBar,
    priorityDot,
    projectBadge,
    taskItem,
    noteCard,
    calendarGrid,
    weekStrip,
    timeline,
    searchBar,
    progressRing,
    segmented,
    bulkBar,
    subtaskItem,
    tagInput
  };
})();
