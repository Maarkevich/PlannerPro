/* ============================================================
   Planner Pro — Экраны приложения (v2.0.0)
   Dashboard (Сегодня), Tasks (Дела), Calendar, Notes,
   NoteEditor (с чек-листом), Projects, Stats (SVG-графики),
   Settings (с проверкой обновлений и авто-бэкапами), Trash.
   Только кастомные окна выбора — ноль системных попапов.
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

  const Views = {};

  function el(html) {
    const t = document.createElement('template');
    t.innerHTML = html.trim();
    return t.content.firstElementChild;
  }

  function fieldRow(labelText, inputHTML) {
    return `<div class="field"><label>${esc(labelText)}</label>${inputHTML}</div>`;
  }

  const REPEAT_OPTIONS = [
    { value: 'none', label: 'Не повторять', icon: 'x' },
    { value: 'daily', label: 'Каждый день', icon: 'repeat' },
    { value: 'weekdays', label: 'По будням (Пн–Пт)', icon: 'calendar' },
    { value: 'weekly', label: 'Каждую неделю', icon: 'calendarDays' },
    { value: 'monthly', label: 'Каждый месяц', icon: 'calendarDays' }
  ];

  const START_VIEW_OPTIONS = [
    { value: 'dashboard', label: 'Сегодня', icon: 'home' },
    { value: 'tasks', label: 'Дела', icon: 'check-square' },
    { value: 'calendar', label: 'Календарь', icon: 'calendar' },
    { value: 'notes', label: 'Заметки', icon: 'note' }
  ];

  const SORT_OPTIONS = [
    { value: 'date', label: 'По дате и времени', icon: 'calendar' },
    { value: 'priority', label: 'По приоритету', icon: 'flame' },
    { value: 'created', label: 'Сначала новые', icon: 'clock' }
  ];

  /* ==================== Task Modal (Zero native pickers) ==================== */

  function openTaskModal(taskId = null, defaults = {}) {
    const task = taskId ? Store.state.tasks.find((t) => t.id === taskId) : null;
    const projects = Store.state.projects;

    let selectedDate = task ? task.dueDate : (defaults.dueDate ?? null);
    let selectedProject = task ? (task.projectId || '') : (defaults.projectId || '');
    let startTime = task ? (task.startTime || '') : (defaults.startTime || '');
    let endTime = task ? (task.endTime || '') : (defaults.endTime || '');
    let repeat = task ? (task.repeat || 'none') : (defaults.repeat || 'none');
    let priority = task ? (task.priority || 'medium') : (defaults.priority || 'medium');
    let subtasks = task?.subtasks ? task.subtasks.map((s) => ({ ...s })) : [];
    let currentTags = task?.tags ? [...task.tags] : [];

    const content = `
      ${fieldRow('Что нужно сделать?', `<input class="input" id="tf-title" placeholder="Например: купить продукты или позвонить врачу" maxlength="200">`)}
      <div class="form-grid-2">
        ${fieldRow('Дата', `
          <button type="button" class="picker-trigger" id="tf-date-btn">
            <span class="picker-trigger-lead">${I.get('calendar', 18)}</span>
            <span class="picker-trigger-text" id="tf-date-label"></span>
            <span class="picker-trigger-chevron">${I.get('chevronDown', 16)}</span>
          </button>`)}
        ${fieldRow('Проект / список', `
          <button type="button" class="picker-trigger" id="tf-project-btn">
            <span class="picker-trigger-lead" id="tf-project-lead"></span>
            <span class="picker-trigger-text" id="tf-project-label"></span>
            <span class="picker-trigger-chevron">${I.get('chevronDown', 16)}</span>
          </button>`)}
      </div>
      <div class="form-grid-2">
        ${fieldRow('Начало', `
          <button type="button" class="picker-trigger" id="tf-start-btn">
            <span class="picker-trigger-lead">${I.get('clock', 18)}</span>
            <span class="picker-trigger-text" id="tf-start-label"></span>
            <span class="picker-trigger-chevron">${I.get('chevronDown', 16)}</span>
          </button>`)}
        ${fieldRow('Конец', `
          <button type="button" class="picker-trigger" id="tf-end-btn">
            <span class="picker-trigger-lead">${I.get('clock', 18)}</span>
            <span class="picker-trigger-text" id="tf-end-label"></span>
            <span class="picker-trigger-chevron">${I.get('chevronDown', 16)}</span>
          </button>`)}
      </div>
      ${fieldRow('Приоритет', `
        <div class="segmented prio-segmented" id="tf-priority">
          <button type="button" data-v="low"><span class="project-dot" style="background:#22c55e"></span>Низкий</button>
          <button type="button" data-v="medium"><span class="project-dot" style="background:#f59e0b"></span>Средний</button>
          <button type="button" data-v="high"><span class="project-dot" style="background:#ef4444"></span>Высокий</button>
        </div>`)}
      ${fieldRow('Повтор', `
        <button type="button" class="picker-trigger" id="tf-repeat-btn">
          <span class="picker-trigger-lead">${I.get('repeat', 18)}</span>
          <span class="picker-trigger-text" id="tf-repeat-label"></span>
          <span class="picker-trigger-chevron">${I.get('chevronDown', 16)}</span>
        </button>`)}
      ${fieldRow('Подзадачи', `
        <div id="tf-subtasks"></div>
        <div class="subtask-add-row">
          <input class="input" id="tf-subtask-input" placeholder="Добавить шаг…">
          <button type="button" class="btn btn-icon btn-secondary" id="tf-subtask-add" aria-label="Добавить подзадачу">${I.get('plus', 18)}</button>
        </div>`)}
      ${fieldRow('Теги', `<div id="tf-tags"></div>`)}
      ${fieldRow('Описание', `<textarea class="input" id="tf-notes" placeholder="Подробности, ссылки, мысли…"></textarea>`)}
    `;

    const footer = `
      <div class="modal-footer-row">
        ${task ? `<button type="button" class="btn btn-danger-soft btn-icon" id="tf-delete" aria-label="Удалить задачу" title="В корзину">${I.get('trash', 20)}</button>` : ''}
        <button type="button" class="btn btn-primary btn-block" id="tf-save">${I.get('check', 18)}<span>${task ? 'Сохранить изменения' : 'Создать задачу'}</span></button>
      </div>`;

    C.Modal.open({
      title: task ? 'Редактировать задачу' : 'Новая задача',
      content,
      footer,
      autoFocus: !task,
      onMount(sheet, close) {
        const $ = (sel) => sheet.querySelector(sel);

        $('#tf-title').value = task?.title || defaults.title || '';
        $('#tf-notes').value = task?.notes || '';

        function syncPickers() {
          const dateLabel = $('#tf-date-label');
          dateLabel.textContent = selectedDate ? U.formatRelativeDate(selectedDate) : 'Без даты';
          $('#tf-date-btn').classList.toggle('has-value', Boolean(selectedDate));

          const proj = Store.state.projects.find((p) => p.id === selectedProject);
          $('#tf-project-lead').innerHTML = proj
            ? `<span class="project-dot" style="background:${esc(proj.color)}"></span>`
            : I.get('folder', 18);
          $('#tf-project-label').textContent = proj ? proj.name : 'Без проекта';
          $('#tf-project-btn').classList.toggle('has-value', Boolean(proj));

          $('#tf-start-label').textContent = startTime || 'Не указано';
          $('#tf-start-btn').classList.toggle('has-value', Boolean(startTime));

          $('#tf-end-label').textContent = endTime || 'Не указано';
          $('#tf-end-btn').classList.toggle('has-value', Boolean(endTime));

          const repOpt = REPEAT_OPTIONS.find((r) => r.value === repeat) || REPEAT_OPTIONS[0];
          $('#tf-repeat-label').textContent = repOpt.label;
          $('#tf-repeat-btn').classList.toggle('has-value', repeat !== 'none');
        }

        $('#tf-date-btn').addEventListener('click', () => {
          C.DatePicker.open({
            value: selectedDate,
            title: 'Дата задачи',
            onSelect: (iso) => {
              selectedDate = iso;
              syncPickers();
            }
          });
        });

        $('#tf-project-btn').addEventListener('click', () => {
          const opts = [
            { value: '', label: 'Без проекта', icon: 'inbox' },
            ...projects.map((p) => ({ value: p.id, label: p.name, color: p.color }))
          ];
          C.SelectPicker.open({
            title: 'Проект / список',
            options: opts,
            value: selectedProject,
            onSelect: (val) => {
              selectedProject = val;
              syncPickers();
            }
          });
        });

        $('#tf-start-btn').addEventListener('click', () => {
          C.TimePicker.open({
            value: startTime,
            title: 'Время начала',
            onSelect: (val) => {
              startTime = val;
              syncPickers();
            }
          });
        });

        $('#tf-end-btn').addEventListener('click', () => {
          C.TimePicker.open({
            value: endTime || startTime,
            title: 'Время окончания',
            onSelect: (val) => {
              endTime = val;
              syncPickers();
            }
          });
        });

        $('#tf-repeat-btn').addEventListener('click', () => {
          C.SelectPicker.open({
            title: 'Повторение',
            options: REPEAT_OPTIONS,
            value: repeat,
            onSelect: (val) => {
              repeat = val || 'none';
              syncPickers();
            }
          });
        });

        // Priority buttons
        const seg = $('#tf-priority');
        seg.querySelectorAll('button').forEach((b) => {
          b.classList.toggle('active', b.dataset.v === priority);
          b.addEventListener('click', () => {
            seg.querySelectorAll('button').forEach((x) => x.classList.remove('active'));
            b.classList.add('active');
            priority = b.dataset.v;
            U.haptic(6);
          });
        });

        // Subtasks
        const subtasksWrap = $('#tf-subtasks');
        function renderSubtasks() {
          subtasksWrap.innerHTML = '';
          subtasks.forEach((sub) => {
            subtasksWrap.appendChild(C.subtaskItem(sub, {
              onToggle(s) { s.completed = !s.completed; renderSubtasks(); },
              onRemove(s) { subtasks = subtasks.filter((x) => x.id !== s.id); renderSubtasks(); }
            }));
          });
        }

        function addSubtaskFromInput() {
          const inp = $('#tf-subtask-input');
          const title = inp.value.trim();
          if (!title) return;
          subtasks.push({ id: U.uuid(), title, completed: false });
          inp.value = '';
          renderSubtasks();
          inp.focus();
        }

        $('#tf-subtask-add').addEventListener('click', addSubtaskFromInput);
        $('#tf-subtask-input').addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            addSubtaskFromInput();
          }
        });
        renderSubtasks();

        // Tags
        const tagNames = Store.state.tags.map((t) => t.name);
        $('#tf-tags').appendChild(C.tagInput({
          tags: currentTags,
          suggestions: tagNames,
          onChange(tags) { currentTags = tags; }
        }));

        // Save
        async function save() {
          const title = $('#tf-title').value.trim();
          if (!title) {
            Toast.error('Введите название задачи');
            $('#tf-title').focus();
            return;
          }
          const data = {
            title,
            notes: $('#tf-notes').value.trim(),
            dueDate: selectedDate || null,
            projectId: selectedProject || null,
            startTime,
            endTime,
            repeat,
            priority,
            subtasks,
            tags: currentTags
          };
          if (task) {
            await S.TaskService.update(task.id, data);
            Toast.success('Задача обновлена');
          } else {
            await S.TaskService.create(data);
            Toast.success('Задача создана');
          }
          U.haptic(10);
          close();
        }

        // Only Enter inside the title input submits the modal
        $('#tf-title').addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            save();
          }
        });

        $('#tf-save').addEventListener('click', save);
        $('#tf-delete')?.addEventListener('click', async () => {
          await S.TaskService.softDelete(task.id);
          close();
        });

        syncPickers();
      }
    });
  }

  /* ==================== Note Editor (Rich text + Checklist + Color) ==================== */

  function openNoteEditor(noteId = null, defaults = {}) {
    const note = noteId ? Store.state.notes.find((n) => n.id === noteId) : null;
    let isFav = Boolean(note?.isFavorite);
    let isPinned = Boolean(note?.isPinned);
    let color = note?.color || 'default';
    let projectId = note?.projectId || defaults.projectId || '';
    let currentTags = note?.tags ? [...note.tags] : [];
    let checklist = Array.isArray(note?.checklist) ? note.checklist.map((i) => ({ ...i })) : [];
    const checklistFirst = Boolean(defaults.checklistMode);

    const colorSwatches = S.NOTE_COLORS.map((c) => `
      <button type="button" class="note-color-dot${color === c.key ? ' active' : ''}" data-color="${c.key}" title="${esc(c.label)}" aria-label="Цвет: ${esc(c.label)}" style="${c.value ? `--swatch:${c.value}` : '--swatch:var(--bg-tertiary)'}"></button>
    `).join('');

    const content = `
      <div class="ne-top-row">
        <input class="ne-title-input" id="ne-title" placeholder="Заголовок заметки или списка" maxlength="160">
        <div class="ne-top-actions">
          <button type="button" class="btn btn-icon btn-ghost ${isPinned ? 'is-accent' : ''}" id="ne-pin" aria-label="Закрепить" title="Закрепить">${I.get('pin', 18)}</button>
          <button type="button" class="btn btn-icon btn-ghost ${isFav ? 'is-accent' : ''}" id="ne-fav" aria-label="Избранное" title="В избранное">${I.get(isFav ? 'starFilled' : 'star', 18)}</button>
        </div>
      </div>

      <div class="ne-meta-row">
        <button type="button" class="picker-trigger picker-trigger-sm" id="ne-project-btn">
          <span class="picker-trigger-lead" id="ne-project-lead"></span>
          <span class="picker-trigger-text" id="ne-project-label"></span>
        </button>
        <div class="note-color-row" data-colors>${colorSwatches}</div>
      </div>

      <div class="ne-checklist-block">
        <div class="ne-section-head">
          <span class="ne-section-title">${I.get('listChecks', 15)}<span>Чек-лист</span></span>
          <span class="ne-check-progress" id="ne-check-progress"></span>
        </div>
        <div id="ne-checklist"></div>
        <div class="subtask-add-row">
          <input class="input" id="ne-check-input" placeholder="Добавить пункт (Enter)…">
          <button type="button" class="btn btn-icon btn-secondary" id="ne-check-add" aria-label="Добавить пункт">${I.get('plus', 18)}</button>
        </div>
      </div>

      <div class="ne-body-block">
        <div class="ne-section-head">
          <span class="ne-section-title">${I.get('file-text', 15)}<span>Текст заметки</span></span>
        </div>
        <div class="editor-toolbar" data-toolbar></div>
        <div class="editor-content" contenteditable="true" id="ne-content" data-placeholder="Запишите идею, детали, важные мысли…"></div>
      </div>

      ${fieldRow('Теги', `<div id="ne-tags"></div>`)}
    `;

    const footer = `
      <div class="modal-footer-row">
        ${note ? `<button type="button" class="btn btn-danger-soft btn-icon" id="ne-delete" aria-label="Удалить заметку" title="В корзину">${I.get('trash', 20)}</button>` : ''}
        <button type="button" class="btn btn-primary btn-block" id="ne-save">${I.get('check', 18)}<span>Сохранить</span></button>
      </div>`;

    let currentNoteId = note?.id || null;
    let deleted = false;
    let explicitlySaved = false;
    let persistQueue = Promise.resolve();
    let getLatestRefs = () => null;

    function buildPayload() {
      const refs = getLatestRefs();
      const title = refs ? refs.titleInput.value.trim() : (note?.title || defaults.title || '');
      const body = refs ? U.sanitizeHTML(refs.editor.innerHTML.trim()) : (note?.content || '');
      return {
        title: title || (checklist.length ? 'Список' : 'Без названия'),
        content: body,
        checklist: checklist.map((i) => ({ ...i })),
        color,
        projectId: projectId || null,
        tags: [...currentTags],
        isPinned,
        isFavorite: isFav
      };
    }

    function hasContent() {
      const refs = getLatestRefs();
      const title = refs ? refs.titleInput.value.trim() : '';
      const plainBody = refs ? U.stripHTML(U.sanitizeHTML(refs.editor.innerHTML.trim())) : '';
      return Boolean(title || plainBody || checklist.length > 0);
    }

    function persistNow() {
      if (deleted) return persistQueue;
      persistQueue = persistQueue.then(async () => {
        if (deleted) return;
        if (!currentNoteId && !hasContent()) return;
        const payload = buildPayload();
        if (currentNoteId) {
          await S.NoteService.update(currentNoteId, payload);
        } else {
          const created = await S.NoteService.create(payload);
          currentNoteId = created.id;
        }
      }).catch((err) => console.error('[NoteEditor] persist failed:', err));
      return persistQueue;
    }

    C.Modal.open({
      title: note ? 'Заметка' : (checklistFirst ? 'Новый чек-лист' : 'Новая заметка'),
      content,
      footer,
      size: 'wide',
      autoFocus: !note && !checklistFirst,
      onClose() {
        if (!deleted && !explicitlySaved) {
          persistNow();
        }
      },
      onMount(sheet, close) {
        const $ = (sel) => sheet.querySelector(sel);
        const modalBody = sheet.querySelector('.modal-body');
        const titleInput = $('#ne-title');
        const editor = $('#ne-content');
        const pinBtn = $('#ne-pin');
        const favBtn = $('#ne-fav');
        getLatestRefs = () => ({ titleInput, editor });

        titleInput.value = note?.title || defaults.title || '';
        editor.innerHTML = U.sanitizeHTML(note?.content || '');

        if (!note && checklistFirst) {
          requestAnimationFrame(() => $('#ne-check-input')?.focus());
        }

        function syncProject() {
          const proj = Store.state.projects.find((p) => p.id === projectId);
          $('#ne-project-lead').innerHTML = proj
            ? `<span class="project-dot" style="background:${esc(proj.color)}"></span>`
            : I.get('folder', 15);
          $('#ne-project-label').textContent = proj ? proj.name : 'Без проекта';
        }

        $('#ne-project-btn').addEventListener('click', () => {
          const opts = [
            { value: '', label: 'Без проекта', icon: 'inbox' },
            ...Store.state.projects.map((p) => ({ value: p.id, label: p.name, color: p.color }))
          ];
          C.SelectPicker.open({
            title: 'Проект для заметки',
            options: opts,
            value: projectId,
            onSelect: (val) => {
              projectId = val;
              syncProject();
              if (currentNoteId) persistNow();
            }
          });
        });
        syncProject();

        pinBtn.addEventListener('click', () => {
          isPinned = !isPinned;
          pinBtn.classList.toggle('is-accent', isPinned);
          U.haptic(6);
          if (currentNoteId) persistNow();
        });

        favBtn.addEventListener('click', () => {
          isFav = !isFav;
          favBtn.classList.toggle('is-accent', isFav);
          favBtn.innerHTML = I.get(isFav ? 'starFilled' : 'star', 18);
          U.haptic(6);
          if (currentNoteId) persistNow();
        });

        sheet.querySelectorAll('.note-color-dot').forEach((btn) => {
          btn.addEventListener('click', () => {
            color = btn.dataset.color;
            sheet.querySelectorAll('.note-color-dot').forEach((b) => b.classList.toggle('active', b === btn));
            U.haptic(5);
            if (currentNoteId) persistNow();
          });
        });

        // Checklist rendering (remaining first, checked below, scroll preserved)
        const checklistWrap = $('#ne-checklist');
        const progressEl = $('#ne-check-progress');

        function createCheckRow(item) {
          const row = el(`
            <div class="ne-check-row ${item.done ? 'done' : ''}" role="checkbox" aria-checked="${item.done ? 'true' : 'false'}" tabindex="0">
              <button type="button" class="task-check${item.done ? ' checked' : ''}" aria-label="${item.done ? 'Снять отметку' : 'Отметить'}">${I.get('check', 12)}</button>
              <span class="ne-check-text">${esc(item.text)}</span>
              <button type="button" class="subtask-remove" aria-label="Удалить пункт">${I.get('x', 14)}</button>
            </div>`);

          const toggle = () => {
            item.done = !item.done;
            U.haptic(5);
            renderChecklist();
            if (currentNoteId) persistNow();
          };

          row.addEventListener('click', toggle);
          row.addEventListener('keydown', (e) => {
            if (e.target.closest('.subtask-remove')) return;
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              toggle();
            }
          });
          row.querySelector('.task-check').addEventListener('click', (e) => {
            e.stopPropagation();
            toggle();
          });
          row.querySelector('.subtask-remove').addEventListener('click', (e) => {
            e.stopPropagation();
            checklist = checklist.filter((x) => x.id !== item.id);
            renderChecklist();
            if (currentNoteId) persistNow();
          });
          return row;
        }

        function renderChecklist() {
          const prevScroll = modalBody ? modalBody.scrollTop : 0;
          checklistWrap.innerHTML = '';

          const pendingItems = checklist.filter((i) => !i.done);
          const doneItems = checklist.filter((i) => i.done);

          progressEl.textContent = checklist.length ? `${doneItems.length} из ${checklist.length}` : '';

          pendingItems.forEach((item) => checklistWrap.appendChild(createCheckRow(item)));

          if (doneItems.length > 0) {
            const divider = el(`
              <div class="ne-done-divider">
                <span>Отмечено · ${doneItems.length}</span>
                <button type="button" class="ne-uncheck-all">Снять все</button>
              </div>`);
            divider.querySelector('.ne-uncheck-all').addEventListener('click', () => {
              checklist.forEach((i) => { i.done = false; });
              U.haptic(6);
              renderChecklist();
              if (currentNoteId) persistNow();
            });
            checklistWrap.appendChild(divider);
            doneItems.forEach((item) => checklistWrap.appendChild(createCheckRow(item)));
          }

          if (modalBody) modalBody.scrollTop = prevScroll;
        }

        function addCheckItem() {
          const inp = $('#ne-check-input');
          const text = inp.value.trim();
          if (!text) return;
          checklist.push({ id: U.uuid(), text, done: false });
          inp.value = '';
          renderChecklist();
          if (currentNoteId) persistNow();
          inp.focus();
        }

        $('#ne-check-add').addEventListener('click', addCheckItem);
        $('#ne-check-input').addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            e.stopPropagation();
            addCheckItem();
          }
        });
        renderChecklist();

        // Rich editor toolbar
        const tools = [
          ['bold', 'Жирный', () => document.execCommand('bold')],
          ['italic', 'Курсив', () => document.execCommand('italic')],
          ['strikethrough', 'Зачёркнутый', () => document.execCommand('strikeThrough')],
          ['heading', 'Заголовок', () => document.execCommand('formatBlock', false, 'H2')],
          ['listUl', 'Маркированный список', () => document.execCommand('insertUnorderedList')],
          ['listOl', 'Нумерованный список', () => document.execCommand('insertOrderedList')],
          ['quote', 'Цитата', () => document.execCommand('formatBlock', false, 'BLOCKQUOTE')],
          ['code', 'Код', () => document.execCommand('formatBlock', false, 'PRE')],
          ['minus', 'Разделитель', () => document.execCommand('insertHorizontalRule')]
        ];

        const toolbar = sheet.querySelector('[data-toolbar]');
        tools.forEach(([icon, label, cmd]) => {
          const btn = el(`<button type="button" aria-label="${label}" title="${label}">${I.get(icon, 17)}</button>`);
          btn.addEventListener('mousedown', (e) => e.preventDefault());
          btn.addEventListener('click', () => {
            editor.focus();
            cmd();
          });
          toolbar.appendChild(btn);
        });

        // Tags
        $('#ne-tags').appendChild(C.tagInput({
          tags: currentTags,
          suggestions: Store.state.tags.map((t) => t.name),
          onChange(tags) { currentTags = tags; }
        }));

        async function saveNote() {
          if (deleted) return;
          if (!hasContent()) {
            Toast.info('Добавьте заголовок, текст или пункт списка');
            return;
          }
          const wasExisting = Boolean(currentNoteId);
          explicitlySaved = true;
          await persistNow();
          Toast.success(wasExisting ? 'Заметка сохранена' : 'Заметка создана');
          U.haptic(10);
          close();
        }

        $('#ne-save').addEventListener('click', saveNote);
        $('#ne-delete')?.addEventListener('click', async () => {
          deleted = true;
          await S.NoteService.softDelete(currentNoteId || note.id);
          close();
        });
      }
    });
  }

  /* ==================== Project Create / Edit Modal ==================== */

  function openProjectModal(projectId = null) {
    const project = projectId ? Store.state.projects.find((p) => p.id === projectId) : null;
    let color = project?.color || S.PROJECT_COLORS[0];

    const content = `
      ${fieldRow('Название списка / проекта', `<input class="input" id="pf-name" placeholder="Например: Работа, Покупки, Дом" maxlength="60">`)}
      ${fieldRow('Цвет', `<div class="project-color-grid" data-colors></div>`)}
    `;

    const footer = `
      <div class="modal-footer-row">
        ${project ? `<button type="button" class="btn btn-danger-soft btn-icon" id="pf-delete" aria-label="Удалить проект" title="Удалить проект">${I.get('trash', 20)}</button>` : ''}
        <button type="button" class="btn btn-primary btn-block" id="pf-save">${I.get('check', 18)}<span>${project ? 'Сохранить' : 'Создать проект'}</span></button>
      </div>`;

    C.Modal.open({
      title: project ? 'Редактировать проект' : 'Новый проект',
      size: 'compact',
      content,
      footer,
      onMount(sheet, close) {
        const input = sheet.querySelector('#pf-name');
        input.value = project?.name || '';

        const colorsWrap = sheet.querySelector('[data-colors]');
        S.PROJECT_COLORS.forEach((c) => {
          const sw = el(`<button type="button" class="color-swatch-btn${color === c ? ' active' : ''}" style="--swatch:${c}" aria-label="Цвет ${c}">${color === c ? I.get('check', 16) : ''}</button>`);
          sw.addEventListener('click', () => {
            color = c;
            colorsWrap.querySelectorAll('.color-swatch-btn').forEach((b) => {
              b.classList.remove('active');
              b.innerHTML = '';
            });
            sw.classList.add('active');
            sw.innerHTML = I.get('check', 16);
          });
          colorsWrap.appendChild(sw);
        });

        async function save() {
          const name = input.value.trim();
          if (!name) {
            Toast.error('Введите название проекта');
            input.focus();
            return;
          }
          if (project) {
            await S.ProjectService.update(project.id, { name, color });
            Toast.success('Проект обновлён');
          } else {
            await S.ProjectService.create({ name, color });
            Toast.success('Проект создан');
          }
          close();
        }

        input.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            save();
          }
        });
        sheet.querySelector('#pf-save').addEventListener('click', save);

        sheet.querySelector('#pf-delete')?.addEventListener('click', () => {
          C.Confirm.open({
            title: 'Удалить проект?',
            message: `Проект «${project.name}» будет удалён. Связанные задачи и заметки сохранятся без проекта.`,
            confirmLabel: 'Удалить',
            danger: true,
            onConfirm: async () => {
              await S.ProjectService.remove(project.id);
              Toast.info('Проект удалён');
              close();
            }
          });
        });
      }
    });
  }

  /* ==================== Dashboard (Сегодня) ==================== */

  let showCompletedToday = false;

  Views.dashboard = function (container) {
    const today = U.todayISO();
    const stats = S.StatsService.compute('today');
    const overdue = Store.state.tasks
      .filter((t) => t.status === 'active' && t.dueDate && t.dueDate < today)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const todayTasks = S.TaskService.byDate(today);
    const completedTodayList = Store.state.tasks
      .filter((t) => t.status === 'completed' && t.completedAt && U.toISODate(new Date(t.completedAt)) === today)
      .sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
    const upcoming = Store.state.tasks
      .filter((t) => t.status === 'active' && t.dueDate && t.dueDate > today)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
      .slice(0, 4);
    const pinnedNotes = Store.state.notes
      .filter((n) => n.status !== 'deleted' && n.isPinned)
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      .slice(0, 4);

    const completedCount = completedTodayList.length;
    const totalToday = todayTasks.length + completedCount;
    const progressPct = totalToday ? Math.round((completedCount / totalToday) * 100) : 0;

    container.innerHTML = `
      <div class="ptr-indicator">${I.get('refresh', 16)}<span>Обновление…</span></div>
      <div class="page-head">
        <div>
          <h1 class="greeting">${U.greeting()}</h1>
          <p class="date-line">${U.formatFullDate(new Date())}</p>
        </div>
        ${stats.streak > 0 ? `<div class="streak-pill" title="Серия дней подряд">${I.get('flame', 16)}<span>${stats.streak} ${U.plural(stats.streak, ['день', 'дня', 'дней'])}</span></div>` : ''}
      </div>

      <section class="dashboard-hero">
        <div data-ring></div>
        <div class="hero-copy">
          <div class="hero-label">Фокус на сегодня</div>
          <div class="hero-value">${completedCount} / ${totalToday}</div>
          <div class="hero-sub">
            ${overdue.length
              ? `Просрочено: ${overdue.length}`
              : (totalToday === 0
                  ? 'Свободный день — запишите главное дело'
                  : (todayTasks.length === 0 ? 'Все задачи дня выполнены' : `Осталось дел: ${todayTasks.length}`))}
          </div>
        </div>
      </section>

      <div data-quick-add></div>

      <div class="quick-actions">
        <button type="button" class="quick-action" data-qa="task">${I.get('check-square', 20)}<span>Задача</span></button>
        <button type="button" class="quick-action" data-qa="note">${I.get('note', 20)}<span>Заметка</span></button>
        <button type="button" class="quick-action" data-qa="checklist">${I.get('listChecks', 20)}<span>Чек-лист</span></button>
        <button type="button" class="quick-action" data-qa="calendar">${I.get('calendar', 20)}<span>Календарь</span></button>
      </div>

      ${overdue.length ? `
        <section class="overdue-section">
          <div class="section-header-row">
            <h2 class="section-title section-title-danger">${I.get('alertTriangle', 18)}<span>Просрочено (${overdue.length})</span></h2>
            <button type="button" class="btn btn-sm btn-ghost" data-reschedule>${I.get('calendar', 14)}<span>На сегодня</span></button>
          </div>
          <div data-overdue-list></div>
        </section>` : ''}

      <section>
        <div class="section-header-row">
          <h2 class="section-title">План на сегодня</h2>
          <span class="section-counter">${todayTasks.length}</span>
        </div>
        <div data-today-list></div>
      </section>

      ${completedTodayList.length ? `
        <section class="completed-section">
          <button type="button" class="collapse-toggle" data-toggle-done>
            <span>Выполнено сегодня (${completedTodayList.length})</span>
            ${I.get(showCompletedToday ? 'chevronUp' : 'chevronDown', 16)}
          </button>
          <div data-done-list ${showCompletedToday ? '' : 'hidden'}></div>
        </section>` : ''}

      ${pinnedNotes.length ? `
        <section>
          <div class="section-header-row">
            <h2 class="section-title">Закреплённые заметки</h2>
            <button type="button" class="btn btn-sm btn-ghost" data-go-notes>Все заметки</button>
          </div>
          <div class="notes-grid notes-grid-compact" data-pinned-notes></div>
        </section>` : ''}

      <section>
        <div class="section-header-row">
          <h2 class="section-title">Скоро</h2>
          <button type="button" class="btn btn-sm btn-ghost" data-go-upcoming>Все дела</button>
        </div>
        <div data-upcoming-list></div>
      </section>
    `;

    container.querySelector('[data-ring]').appendChild(C.progressRing(progressPct));

    container.querySelector('[data-quick-add]').appendChild(C.quickAddBar({
      placeholder: 'Добавить задачу на сегодня…',
      defaultDueDate: today,
      onSubmit: async ({ title, dueDate, priority }) => {
        await S.TaskService.create({ title, dueDate, priority });
        Toast.success('Добавлено');
      },
      onExpand: (draft) => openTaskModal(null, draft)
    }));

    container.querySelector('[data-qa="task"]').addEventListener('click', () => openTaskModal(null, { dueDate: today }));
    container.querySelector('[data-qa="note"]').addEventListener('click', () => openNoteEditor());
    container.querySelector('[data-qa="checklist"]').addEventListener('click', () => openNoteEditor(null, { checklistMode: true }));
    container.querySelector('[data-qa="calendar"]').addEventListener('click', () => Store.navigate('calendar'));

    container.querySelector('[data-reschedule]')?.addEventListener('click', () => {
      S.TaskService.rescheduleOverdueToToday();
    });
    container.querySelector('[data-go-notes]')?.addEventListener('click', () => Store.navigate('notes'));
    container.querySelector('[data-go-upcoming]')?.addEventListener('click', () => {
      Store.state.taskFilter.tab = 'upcoming';
      Store.navigate('tasks');
    });

    const overdueWrap = container.querySelector('[data-overdue-list]');
    if (overdueWrap) {
      overdue.forEach((t) => overdueWrap.appendChild(C.taskItem(t, {
        projects: Store.state.projects,
        onToggle: (task) => S.TaskService.toggleComplete(task.id),
        onOpen: (task) => openTaskModal(task.id),
        onDelete: (task) => S.TaskService.softDelete(task.id)
      })));
    }

    const todayList = container.querySelector('[data-today-list]');
    if (!todayTasks.length) {
      todayList.appendChild(C.emptyState('check-square', 'На сегодня пока нет задач', 'Создать задачу', () => openTaskModal(null, { dueDate: today })));
    } else {
      todayTasks.forEach((t) => todayList.appendChild(C.taskItem(t, {
        projects: Store.state.projects,
        onToggle: (task) => S.TaskService.toggleComplete(task.id),
        onOpen: (task) => openTaskModal(task.id),
        onDelete: (task) => S.TaskService.softDelete(task.id)
      })));
    }

    const toggleDoneBtn = container.querySelector('[data-toggle-done]');
    const doneList = container.querySelector('[data-done-list]');
    if (toggleDoneBtn && doneList) {
      completedTodayList.forEach((t) => doneList.appendChild(C.taskItem(t, {
        projects: Store.state.projects,
        onToggle: (task) => S.TaskService.toggleComplete(task.id),
        onOpen: (task) => openTaskModal(task.id),
        onDelete: (task) => S.TaskService.softDelete(task.id)
      })));
      toggleDoneBtn.addEventListener('click', () => {
        showCompletedToday = !showCompletedToday;
        doneList.hidden = !showCompletedToday;
        toggleDoneBtn.querySelector('svg').outerHTML = I.get(showCompletedToday ? 'chevronUp' : 'chevronDown', 16);
      });
    }

    const pinnedWrap = container.querySelector('[data-pinned-notes]');
    if (pinnedWrap) {
      pinnedNotes.forEach((n) => pinnedWrap.appendChild(C.noteCard(n, {
        projects: Store.state.projects,
        onOpen: (note) => openNoteEditor(note.id),
        onTogglePin: (note) => S.NoteService.togglePin(note.id),
        onToggleFavorite: (note) => S.NoteService.toggleFavorite(note.id),
        onToggleCheck: (note, item) => S.NoteService.toggleChecklistItem(note.id, item.id)
      })));
    }

    const upList = container.querySelector('[data-upcoming-list]');
    if (!upcoming.length) {
      upList.appendChild(C.emptyState('calendar', 'Ближайших запланированных дел нет'));
    } else {
      upcoming.forEach((t) => upList.appendChild(C.taskItem(t, {
        projects: Store.state.projects,
        onToggle: (task) => S.TaskService.toggleComplete(task.id),
        onOpen: (task) => openTaskModal(task.id),
        onDelete: (task) => S.TaskService.softDelete(task.id)
      })));
    }

    const cleanupPtr = U.attachPullToRefresh(container, async () => {
      await Promise.all([S.TaskService.loadAll(), S.NoteService.loadAll()]);
      Toast.success('Обновлено');
    });

    return cleanupPtr;
  };

  /* ==================== Tasks (Дела) ==================== */

  Views.tasks = function (container, params = {}) {
    if (params.project) Store.state.taskFilter.projectId = params.project;
    if (params.tab) Store.state.taskFilter.tab = params.tab;

    const counts = S.TaskService.counts();

    container.innerHTML = `
      <div class="page-head">
        <h1 class="greeting">Дела</h1>
        <button type="button" class="btn btn-sm ${Store.state.bulkMode ? 'btn-primary' : 'btn-secondary'}" data-bulk-toggle>
          ${I.get('selectAll', 16)}<span>${Store.state.bulkMode ? 'Готово' : 'Выбрать'}</span>
        </button>
      </div>

      <div data-quick-add></div>

      <div class="toolbar-row">
        <div data-search style="flex:1;min-width:0"></div>
        <button type="button" class="btn btn-secondary btn-sort" data-sort-btn aria-label="Сортировка">
          ${I.get('sort', 18)}
        </button>
      </div>

      <div class="tabs" role="tablist">
        <button type="button" data-tab="inbox">Входящие <span class="tab-count">${counts.inbox}</span></button>
        <button type="button" data-tab="today">Сегодня <span class="tab-count">${counts.today}</span></button>
        <button type="button" data-tab="upcoming">Скоро <span class="tab-count">${counts.upcoming}</span></button>
        <button type="button" data-tab="all">Все <span class="tab-count">${counts.all}</span></button>
        <button type="button" data-tab="completed">Готово <span class="tab-count">${counts.completed}</span></button>
      </div>

      <div class="chips-row" data-chips></div>
      <div data-list></div>
    `;

    const defaultQuickDate = Store.state.taskFilter.tab === 'today'
      ? U.todayISO()
      : (Store.state.taskFilter.tab === 'upcoming' ? U.toISODate(U.addDays(new Date(), 1)) : null);

    container.querySelector('[data-quick-add]').appendChild(C.quickAddBar({
      placeholder: 'Новая задача…',
      defaultDueDate: defaultQuickDate,
      onSubmit: async ({ title, dueDate, priority }) => {
        await S.TaskService.create({
          title,
          dueDate,
          priority,
          projectId: Store.state.taskFilter.projectId || null
        });
        Toast.success('Задача добавлена');
      },
      onExpand: (draft) => openTaskModal(null, {
        ...draft,
        projectId: Store.state.taskFilter.projectId || ''
      })
    }));

    container.querySelector('[data-bulk-toggle]').addEventListener('click', () => {
      Store.toggleBulkMode();
      Views.tasks(container);
    });

    container.querySelector('[data-search]').appendChild(C.searchBar({
      value: Store.state.taskFilter.search,
      placeholder: 'Поиск по названию, описанию, тегу…',
      onInput: U.debounce((v) => {
        Store.state.taskFilter.search = v;
        renderList();
      }, 220)
    }));

    container.querySelector('[data-sort-btn]').addEventListener('click', () => {
      C.SelectPicker.open({
        title: 'Сортировка задач',
        options: SORT_OPTIONS,
        value: Store.state.taskFilter.sort,
        onSelect: (val) => {
          Store.state.taskFilter.sort = val || 'date';
          renderList();
        }
      });
    });

    const tabsEl = container.querySelector('.tabs');
    tabsEl.querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === Store.state.taskFilter.tab);
      btn.addEventListener('click', () => {
        tabsEl.querySelectorAll('button').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        Store.state.taskFilter.tab = btn.dataset.tab;
        renderList();
      });
    });

    function renderChips() {
      const chips = container.querySelector('[data-chips]');
      chips.innerHTML = '';

      const hasFilter = Boolean(
        Store.state.taskFilter.priority ||
        Store.state.taskFilter.projectId ||
        Store.state.taskFilter.tag
      );

      if (hasFilter) {
        const reset = el(`<button type="button" class="chip chip-reset">${I.get('x', 13)}<span>Сбросить</span></button>`);
        reset.addEventListener('click', () => {
          Store.state.taskFilter.priority = null;
          Store.state.taskFilter.projectId = null;
          Store.state.taskFilter.tag = null;
          renderChips();
          renderList();
        });
        chips.appendChild(reset);
      }

      Object.entries(I.PRIORITY).forEach(([key, p]) => {
        const active = Store.state.taskFilter.priority === key;
        const chip = el(`<button type="button" class="chip ${active ? 'active' : ''}"><span class="project-dot" style="background:${p.color}"></span><span>${p.label}</span></button>`);
        chip.addEventListener('click', () => {
          Store.state.taskFilter.priority = active ? null : key;
          renderChips();
          renderList();
        });
        chips.appendChild(chip);
      });

      Store.state.projects.forEach((pr) => {
        const active = Store.state.taskFilter.projectId === pr.id;
        const chip = el(`<button type="button" class="chip ${active ? 'active' : ''}"><span class="project-dot" style="background:${esc(pr.color)}"></span><span>${esc(pr.name)}</span></button>`);
        chip.addEventListener('click', () => {
          Store.state.taskFilter.projectId = active ? null : pr.id;
          renderChips();
          renderList();
        });
        chips.appendChild(chip);
      });
    }

    function renderList() {
      const list = container.querySelector('[data-list]');
      list.innerHTML = '';
      const tasks = S.TaskService.filtered();
      if (!tasks.length) {
        const msg = Store.state.taskFilter.tab === 'completed'
          ? 'Выполненных задач пока нет'
          : 'По текущим фильтрам задач нет';
        list.appendChild(C.emptyState(
          'check-square',
          msg,
          Store.state.taskFilter.tab === 'completed' ? '' : 'Новая задача',
          () => openTaskModal(null, { dueDate: defaultQuickDate })
        ));
        return;
      }

      // Group upcoming tasks by date for effortless scanning
      if (Store.state.taskFilter.tab === 'upcoming' && Store.state.taskFilter.sort === 'date') {
        let lastDate = null;
        tasks.forEach((t) => {
          if (t.dueDate !== lastDate) {
            lastDate = t.dueDate;
            list.appendChild(el(`<h3 class="day-group-header">${esc(U.formatRelativeDate(t.dueDate))}</h3>`));
          }
          list.appendChild(C.taskItem(t, {
            projects: Store.state.projects,
            onToggle: (task) => S.TaskService.toggleComplete(task.id),
            onOpen: (task) => openTaskModal(task.id),
            onDelete: (task) => S.TaskService.softDelete(task.id)
          }));
        });
        return;
      }

      tasks.forEach((t) => list.appendChild(C.taskItem(t, {
        projects: Store.state.projects,
        onToggle: (task) => S.TaskService.toggleComplete(task.id),
        onOpen: (task) => openTaskModal(task.id),
        onDelete: (task) => S.TaskService.softDelete(task.id)
      })));
    }

    renderChips();
    renderList();
  };

  /* ==================== Calendar ==================== */

  let calYear = new Date().getFullYear();
  let calMonth = new Date().getMonth();
  let showTimeline = false;

  Views.calendar = function (container) {
    if (!Store.state.selectedDate) Store.state.selectedDate = U.todayISO();

    container.innerHTML = `
      <div class="page-head">
        <h1 class="greeting">Календарь</h1>
        <button type="button" class="btn btn-sm btn-secondary" data-jump-today>Сегодня</button>
      </div>
      <div class="cal-mode-wrap" data-mode></div>
      <div data-cal></div>
      <div data-day class="cal-day-panel"></div>
    `;

    container.querySelector('[data-mode]').appendChild(C.segmented(
      [{ value: 'month', label: 'Месяц' }, { value: 'week', label: 'Неделя' }],
      Store.state.calendarMode,
      (val) => {
        Store.state.calendarMode = val;
        renderCal();
      }
    ));

    container.querySelector('[data-jump-today]').addEventListener('click', () => {
      const today = new Date();
      calYear = today.getFullYear();
      calMonth = today.getMonth();
      Store.state.selectedDate = U.todayISO();
      renderCal();
      renderDay();
    });

    function getTasksByDate() {
      const map = {};
      Store.state.tasks.filter((t) => t.status === 'active' && t.dueDate).forEach((t) => {
        (map[t.dueDate] ||= []).push(t);
      });
      return map;
    }

    function renderCal() {
      const calWrap = container.querySelector('[data-cal]');
      calWrap.innerHTML = '';
      const tasksByDate = getTasksByDate();

      if (Store.state.calendarMode === 'week') {
        calWrap.appendChild(C.weekStrip(Store.state.selectedDate, {
          tasksByDate,
          onSelectDay: (iso) => {
            Store.state.selectedDate = iso;
            const d = U.fromISODate(iso);
            calYear = d.getFullYear();
            calMonth = d.getMonth();
            renderCal();
            renderDay();
          },
          onPrevWeek: () => {
            const d = U.addDays(U.fromISODate(Store.state.selectedDate), -7);
            Store.state.selectedDate = U.toISODate(d);
            calYear = d.getFullYear();
            calMonth = d.getMonth();
            renderCal();
            renderDay();
          },
          onNextWeek: () => {
            const d = U.addDays(U.fromISODate(Store.state.selectedDate), 7);
            Store.state.selectedDate = U.toISODate(d);
            calYear = d.getFullYear();
            calMonth = d.getMonth();
            renderCal();
            renderDay();
          }
        }));
      } else {
        calWrap.appendChild(C.calendarGrid(calYear, calMonth, {
          selectedISO: Store.state.selectedDate,
          tasksByDate,
          onSelectDay: (iso) => {
            Store.state.selectedDate = iso;
            renderCal();
            renderDay();
          },
          onPrevMonth: () => {
            const d = U.addMonths(new Date(calYear, calMonth, 1), -1);
            calYear = d.getFullYear();
            calMonth = d.getMonth();
            renderCal();
          },
          onNextMonth: () => {
            const d = U.addMonths(new Date(calYear, calMonth, 1), 1);
            calYear = d.getFullYear();
            calMonth = d.getMonth();
            renderCal();
          }
        }));
      }
    }

    function renderDay() {
      const dayWrap = container.querySelector('[data-day]');
      dayWrap.innerHTML = '';
      const iso = Store.state.selectedDate || U.todayISO();
      const date = U.fromISODate(iso);
      const dayTasks = S.TaskService.byDate(iso);
      const withTime = dayTasks.filter((t) => t.startTime);
      const withoutTime = dayTasks.filter((t) => !t.startTime);

      const header = el(`
        <div class="section-header-row">
          <h2 class="section-title" style="margin:0">${esc(iso === U.todayISO() ? 'Сегодня' : U.formatFullDate(date))}</h2>
          <div style="display:flex;gap:6px">
            <button type="button" class="btn btn-sm ${showTimeline || withTime.length ? 'btn-primary' : 'btn-secondary'}" data-tl-toggle>${I.get('clock', 14)}<span>Таймлайн</span></button>
            <button type="button" class="btn btn-icon btn-primary btn-icon-sm" data-add-day aria-label="Добавить задачу на этот день">${I.get('plus', 18)}</button>
          </div>
        </div>`);

      header.querySelector('[data-add-day]').addEventListener('click', () => openTaskModal(null, { dueDate: iso }));
      header.querySelector('[data-tl-toggle]').addEventListener('click', () => {
        showTimeline = !showTimeline;
        renderDay();
      });
      dayWrap.appendChild(header);

      if (showTimeline || withTime.length) {
        dayWrap.appendChild(C.timeline(withTime, iso, {
          onOpenTask: (t) => openTaskModal(t.id),
          onAddAtHour: (h) => openTaskModal(null, {
            dueDate: iso,
            startTime: `${String(h).padStart(2, '0')}:00`,
            endTime: `${String(Math.min(23, h + 1)).padStart(2, '0')}:00`
          })
        }));
      }

      const list = el('<div style="margin-top:12px"></div>');
      if (!dayTasks.length) {
        list.appendChild(C.emptyState('calendar', 'На этот день ничего не запланировано', 'Добавить задачу', () => openTaskModal(null, { dueDate: iso })));
      } else {
        withoutTime.forEach((t) => list.appendChild(C.taskItem(t, {
          projects: Store.state.projects,
          onToggle: (task) => S.TaskService.toggleComplete(task.id),
          onOpen: (task) => openTaskModal(task.id),
          onDelete: (task) => S.TaskService.softDelete(task.id)
        })));
      }
      dayWrap.appendChild(list);
    }

    renderCal();
    renderDay();
  };

  /* ==================== Notes (Заметки и чек-листы) ==================== */

  Views.notes = function (container) {
    container.innerHTML = `
      <div class="page-head">
        <h1 class="greeting">Заметки</h1>
        <div style="display:flex;gap:6px">
          <button type="button" class="btn btn-sm btn-secondary" data-new-check>${I.get('listChecks', 15)}<span>Чек-лист</span></button>
          <button type="button" class="btn btn-icon btn-secondary btn-icon-sm" data-view-mode aria-label="Вид списка"></button>
        </div>
      </div>
      <div data-search style="margin-bottom:12px"></div>
      <div class="chips-row" data-chips></div>
      <div class="notes-grid ${Store.state.notesView.mode === 'list' ? 'notes-list' : ''}" data-grid></div>
    `;

    const modeBtn = container.querySelector('[data-view-mode]');
    function syncModeBtn() {
      modeBtn.innerHTML = I.get(Store.state.notesView.mode === 'grid' ? 'list' : 'grid', 18);
      container.querySelector('[data-grid]').classList.toggle('notes-list', Store.state.notesView.mode === 'list');
    }
    modeBtn.addEventListener('click', () => {
      Store.state.notesView.mode = Store.state.notesView.mode === 'grid' ? 'list' : 'grid';
      syncModeBtn();
    });
    syncModeBtn();

    container.querySelector('[data-new-check]').addEventListener('click', () => openNoteEditor(null, { checklistMode: true }));

    container.querySelector('[data-search]').appendChild(C.searchBar({
      value: Store.state.notesView.search,
      placeholder: 'Поиск по заметкам и чек-листам…',
      onInput: U.debounce((v) => {
        Store.state.notesView.search = v;
        renderGrid();
      }, 220)
    }));

    function renderChips() {
      const chips = container.querySelector('[data-chips]');
      chips.innerHTML = '';

      const filters = [
        ['all', 'Все'],
        ['pinned', 'Закреплённые'],
        ['favorites', 'Избранные'],
        ['checklists', 'Чек-листы']
      ];

      filters.forEach(([key, label]) => {
        const active = Store.state.notesView.filter === key;
        const btn = el(`<button type="button" class="chip ${active ? 'active' : ''}">${label}</button>`);
        btn.addEventListener('click', () => {
          Store.state.notesView.filter = key;
          renderChips();
          renderGrid();
        });
        chips.appendChild(btn);
      });

      Store.state.projects.forEach((p) => {
        const active = Store.state.notesView.projectId === p.id;
        const btn = el(`<button type="button" class="chip ${active ? 'active' : ''}"><span class="project-dot" style="background:${esc(p.color)}"></span><span>${esc(p.name)}</span></button>`);
        btn.addEventListener('click', () => {
          Store.state.notesView.projectId = active ? null : p.id;
          renderChips();
          renderGrid();
        });
        chips.appendChild(btn);
      });
    }

    function renderGrid() {
      const grid = container.querySelector('[data-grid]');
      grid.innerHTML = '';
      const notes = S.NoteService.search(Store.state.notesView.search, {
        filter: Store.state.notesView.filter,
        projectId: Store.state.notesView.projectId
      });
      if (!notes.length) {
        grid.appendChild(C.emptyState('note', 'Заметок пока нет — сохраните идею или список', 'Новая заметка', () => openNoteEditor()));
        return;
      }
      notes.forEach((n) => grid.appendChild(C.noteCard(n, {
        projects: Store.state.projects,
        onOpen: (note) => openNoteEditor(note.id),
        onTogglePin: (note) => S.NoteService.togglePin(note.id),
        onToggleFavorite: (note) => S.NoteService.toggleFavorite(note.id),
        onDelete: (note) => S.NoteService.softDelete(note.id),
        onToggleCheck: (note, item) => S.NoteService.toggleChecklistItem(note.id, item.id)
      })));
    }

    renderChips();
    renderGrid();
  };

  /* ==================== Projects (Списки и проекты) ==================== */

  Views.projects = function (container) {
    container.innerHTML = `
      <div class="page-head">
        <h1 class="greeting">Проекты</h1>
        <button type="button" class="btn btn-sm btn-primary" data-add-proj>${I.get('plus', 16)}<span>Создать</span></button>
      </div>
      <div data-list></div>
    `;

    container.querySelector('[data-add-proj]').addEventListener('click', () => openProjectModal());

    const list = container.querySelector('[data-list]');
    if (!Store.state.projects.length) {
      list.appendChild(C.emptyState('folder', 'Создайте списки для работы, дома, покупок или идей', 'Новый проект', () => openProjectModal()));
      return;
    }

    Store.state.projects.forEach((p) => {
      const activeTasks = Store.state.tasks.filter((t) => t.projectId === p.id && t.status === 'active').length;
      const doneTasks = Store.state.tasks.filter((t) => t.projectId === p.id && t.status === 'completed').length;
      const notesCount = Store.state.notes.filter((n) => n.projectId === p.id && n.status !== 'deleted').length;
      const total = activeTasks + doneTasks;
      const pct = total ? Math.round((doneTasks / total) * 100) : 0;

      const item = el(`
        <div class="project-item">
          <span class="project-color-badge" style="background:${esc(p.color)}"></span>
          <div class="project-item-body">
            <strong class="project-item-name">${esc(p.name)}</strong>
            <div class="project-progress"><div class="project-progress-bar" style="width:${pct}%;background:${esc(p.color)}"></div></div>
            <small class="project-item-meta">Задач: ${activeTasks} акт. / ${doneTasks} гот. · Заметок: ${notesCount}</small>
          </div>
          <div class="project-item-actions">
            <button type="button" class="btn btn-icon btn-ghost btn-icon-sm" data-edit-proj aria-label="Редактировать проект" title="Настроить">${I.get('edit', 16)}</button>
            <span class="project-chevron">${I.get('chevronRight', 18)}</span>
          </div>
        </div>`);

      item.querySelector('[data-edit-proj]').addEventListener('click', (e) => {
        e.stopPropagation();
        openProjectModal(p.id);
      });

      item.addEventListener('click', () => {
        Store.state.taskFilter.tab = 'all';
        Store.state.taskFilter.projectId = p.id;
        Store.navigate('tasks', { project: p.id, tab: 'all' });
      });

      list.appendChild(item);
    });
  };

  /* ==================== Stats (with pure SVG bar chart) ==================== */

  Views.stats = function (container) {
    container.innerHTML = `
      <h1 class="greeting">Статистика</h1>
      <div class="tabs" data-period>
        <button type="button" data-p="today">День</button>
        <button type="button" data-p="week">Неделя</button>
        <button type="button" data-p="month">Месяц</button>
        <button type="button" data-p="all">Всё время</button>
      </div>
      <div data-body></div>
    `;

    const periodTabs = container.querySelector('[data-period]');
    periodTabs.querySelectorAll('button').forEach((b) => {
      b.classList.toggle('active', b.dataset.p === Store.state.statsPeriod);
      b.addEventListener('click', () => {
        periodTabs.querySelectorAll('button').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
        Store.state.statsPeriod = b.dataset.p;
        renderBody();
      });
    });

    function renderBarChart(days) {
      const maxVal = Math.max(1, ...days.map((d) => d.count));
      const bars = days.map((d, i) => {
        const barH = Math.max(4, Math.round((d.count / maxVal) * 86));
        const x = i * 44 + 14;
        const y = 104 - barH;
        return `
          <g>
            <rect x="${x}" y="${y}" width="26" height="${barH}" rx="7" class="svg-bar ${d.count > 0 ? 'has-val' : ''}"/>
            ${d.count > 0 ? `<text x="${x + 13}" y="${y - 6}" text-anchor="middle" class="svg-bar-val">${d.count}</text>` : ''}
            <text x="${x + 13}" y="124" text-anchor="middle" class="svg-bar-lbl">${d.label}</text>
          </g>`;
      }).join('');
      return `<svg class="svg-bar-chart" viewBox="0 0 320 134" role="img" aria-label="Выполненные задачи за 7 дней">${bars}</svg>`;
    }

    function renderBody() {
      const s = S.StatsService.compute(Store.state.statsPeriod);
      const body = container.querySelector('[data-body]');

      const projectRows = Object.entries(s.byProject)
        .sort((a, b) => b[1] - a[1])
        .map(([id, cnt]) => {
          const p = Store.state.projects.find((x) => x.id === id);
          const name = p ? p.name : 'Без проекта';
          const color = p ? p.color : 'var(--text-tertiary)';
          return `<div class="legend-item"><span class="legend-dot" style="background:${esc(color)}"></span><span>${esc(name)}</span><strong style="margin-left:auto">${cnt}</strong></div>`;
        }).join('');

      body.innerHTML = `
        <div class="stats-cards">
          <div class="card stat-card"><span class="stat-value">${s.completedCount}</span><span class="stat-label">выполнено</span></div>
          <div class="card stat-card"><span class="stat-value">${s.createdCount}</span><span class="stat-label">создано</span></div>
          <div class="card stat-card"><span class="stat-value">${s.rate}%</span><span class="stat-label">успешность</span></div>
          <div class="card stat-card"><span class="stat-value">${s.streak}</span><span class="stat-label">дней подряд</span></div>
        </div>

        <h2 class="section-title">Последние 7 дней</h2>
        <div class="card">${renderBarChart(s.last7Days)}</div>

        <h2 class="section-title">Карта активности</h2>
        <div class="card"><div class="heatmap" data-heatmap></div></div>

        <div class="stats-split">
          <div>
            <h2 class="section-title">По приоритетам</h2>
            <div class="card"><div class="legend">
              ${Object.entries(I.PRIORITY).map(([k, p]) =>
                `<div class="legend-item"><span class="legend-dot" style="background:${p.color}"></span><span>${p.label}</span><strong style="margin-left:auto">${s.byPriority[k]}</strong></div>`
              ).join('')}
            </div></div>
          </div>
          <div>
            <h2 class="section-title">По проектам</h2>
            <div class="card"><div class="legend">
              ${projectRows || '<div class="legend-item">Данных пока нет</div>'}
            </div></div>
          </div>
        </div>
      `;

      const hm = body.querySelector('[data-heatmap]');
      for (let i = 181; i >= 0; i--) {
        const iso = U.toISODate(U.addDays(new Date(), -i));
        const count = s.heatmap[iso] || 0;
        const lvl = count === 0 ? 0 : count < 2 ? 1 : count < 4 ? 2 : count < 7 ? 3 : 4;
        hm.appendChild(el(`<div class="heatmap-cell lvl${lvl}" title="${iso}: ${count}"></div>`));
      }
    }

    renderBody();
  };

  /* ==================== Settings ==================== */

  Views.settings = function (container) {
    const st = Store.state.settings;
    const updaterStatus = window.PlannerUpdater?.getStatus?.() || {
      status: 'unknown',
      online: navigator.onLine,
      appVersion: window.APP_VERSION
    };
    const startViewLabel = START_VIEW_OPTIONS.find((o) => o.value === st.startView)?.label || 'Сегодня';
    const trashCount = Store.state.tasks.filter((t) => t.status === 'deleted').length +
      Store.state.notes.filter((n) => n.status === 'deleted').length;

    container.innerHTML = `
      <h1 class="greeting">Настройки</h1>

      <div class="settings-group">
        <h2>Оформление</h2>
        <div class="theme-swatches" data-themes></div>
        <div class="theme-mode-toggle" style="margin-top:8px">
          <span class="settings-inline-label">${I.get(st.mode === 'dark' ? 'moon' : 'sun', 18)}<span>Тёмная тема</span></span>
          <label class="switch"><input type="checkbox" data-mode ${st.mode === 'dark' ? 'checked' : ''}><span class="switch-track"></span><span class="switch-thumb"></span></label>
        </div>
        <div class="theme-mode-toggle" style="margin-top:8px">
          <span class="settings-inline-label">${I.get('list', 18)}<span>Компактные списки</span></span>
          <label class="switch"><input type="checkbox" data-compact ${st.compact ? 'checked' : ''}><span class="switch-track"></span><span class="switch-thumb"></span></label>
        </div>
      </div>

      <div class="settings-group">
        <h2>Планировщик</h2>
        <button type="button" class="settings-item" data-act="start-view">
          ${I.get('home', 20)}
          <span>Стартовый экран</span>
          <span class="settings-item-value">${esc(startViewLabel)}</span>
          ${I.get('chevronRight', 16, 1.8).replace('<svg', '<svg class="chevron"')}
        </button>
      </div>

      <div class="settings-group">
        <h2>Данные и резервные копии</h2>
        <button type="button" class="settings-item" data-act="export">${I.get('download', 20)}<span>Экспорт в файл JSON</span>${I.get('chevronRight', 16, 1.8).replace('<svg', '<svg class="chevron"')}</button>
        <button type="button" class="settings-item" data-act="import">${I.get('upload', 20)}<span>Импорт из файла JSON</span>${I.get('chevronRight', 16, 1.8).replace('<svg', '<svg class="chevron"')}</button>
        <button type="button" class="settings-item" data-act="backups">${I.get('history', 20)}<span>Авто-бэкапы на устройстве</span>${I.get('chevronRight', 16, 1.8).replace('<svg', '<svg class="chevron"')}</button>
        <button type="button" class="settings-item" data-act="trash">${I.get('trash', 20)}<span>Корзина</span>${trashCount ? `<span class="badge-count">${trashCount}</span>` : ''}${I.get('chevronRight', 16, 1.8).replace('<svg', '<svg class="chevron"')}</button>
        <button type="button" class="settings-item settings-item-danger" data-act="wipe">${I.get('alertCircle', 20)}<span>Удалить все данные</span></button>
      </div>

      <div class="settings-group">
        <h2>Обновление и офлайн</h2>
        <div class="settings-status-card">
          <div class="status-row">
            <span class="settings-inline-label">${I.get(updaterStatus.online ? 'wifi' : 'wifiOff', 18)}<span>Сеть</span></span>
            <span class="status-pill ${updaterStatus.online ? 'ok' : 'warn'}">${updaterStatus.online ? 'Онлайн' : 'Офлайн'}</span>
          </div>
          <div class="status-row">
            <span class="settings-inline-label">${I.get('shieldCheck', 18)}<span>Офлайн-кэш</span></span>
            <span class="status-pill ${updaterStatus.status === 'ready' || updaterStatus.status === 'registered' ? 'ok' : ''}">${updaterStatus.status === 'ready' || updaterStatus.status === 'registered' ? 'Готов к работе без сети' : 'Инициализация'}</span>
          </div>
        </div>
        <button type="button" class="settings-item" data-act="check-update">${I.get('refresh', 20)}<span>Проверить обновления</span>${I.get('chevronRight', 16, 1.8).replace('<svg', '<svg class="chevron"')}</button>
        <button type="button" class="settings-item" data-act="changelog">${I.get('sparkles', 20)}<span>Что нового в v${esc(window.APP_VERSION)}</span>${I.get('chevronRight', 16, 1.8).replace('<svg', '<svg class="chevron"')}</button>
        <button type="button" class="settings-item" data-act="install" ${Store.state.installPromptEvent ? '' : 'disabled'}>
          ${I.get('smartphone', 20)}<span>Установить приложение</span>
        </button>
      </div>

      <p class="settings-footer-note">
        Planner Pro v${esc(window.APP_VERSION)} · сборка ${esc(window.APP_BUILD || '')}<br>
        Все данные хранятся локально и доступны без интернета
      </p>
      <input type="file" accept=".json,application/json" hidden data-file>
    `;

    // Themes
    const themesWrap = container.querySelector('[data-themes]');
    const themeMeta = [
      ['ocean', 'linear-gradient(135deg,#667eea,#764ba2)', 'Океан'],
      ['sunset', 'linear-gradient(135deg,#fa709a,#f59e0b)', 'Закат'],
      ['forest', 'linear-gradient(135deg,#11998e,#38ef7d)', 'Лес'],
      ['neon', 'linear-gradient(135deg,#b721ff,#21d4fd)', 'Неон']
    ];
    themeMeta.forEach(([key, grad, label]) => {
      const sw = el(`<button type="button" class="theme-swatch ${st.theme === key ? 'active' : ''}">
        <span class="theme-swatch-preview" style="background:${grad}"></span><span>${label}</span></button>`);
      sw.addEventListener('click', () => {
        Store.updateSettings({ theme: key });
        U.applyTheme(key, Store.state.settings.mode);
        themesWrap.querySelectorAll('.theme-swatch').forEach((x) => x.classList.remove('active'));
        sw.classList.add('active');
      });
      themesWrap.appendChild(sw);
    });

    container.querySelector('[data-mode]').addEventListener('change', (e) => {
      const mode = e.target.checked ? 'dark' : 'light';
      Store.updateSettings({ mode });
      U.applyTheme(Store.state.settings.theme, mode);
    });

    container.querySelector('[data-compact]').addEventListener('change', (e) => {
      const compact = e.target.checked;
      Store.updateSettings({ compact });
      document.body.classList.toggle('compact-mode', compact);
    });

    container.querySelector('[data-act="start-view"]').addEventListener('click', () => {
      C.SelectPicker.open({
        title: 'Стартовый экран',
        options: START_VIEW_OPTIONS,
        value: Store.state.settings.startView,
        onSelect: (val) => {
          Store.updateSettings({ startView: val || 'dashboard' });
          Views.settings(container);
        }
      });
    });

    container.querySelector('[data-act="export"]').addEventListener('click', () => S.BackupService.export());
    container.querySelector('[data-act="import"]').addEventListener('click', () => {
      const fileInput = container.querySelector('[data-file]');
      fileInput.onchange = () => {
        if (fileInput.files[0]) S.BackupService.import(fileInput.files[0]);
        fileInput.value = '';
      };
      fileInput.click();
    });

    container.querySelector('[data-act="backups"]').addEventListener('click', async () => {
      const backups = await S.BackupService.listAutoBackups();
      C.Modal.open({
        title: 'Авто-бэкапы',
        size: 'compact',
        autoFocus: false,
        content: backups.length
          ? `<div class="select-list">${backups.map((b) => {
              const tCount = b.data?.tasks?.length || 0;
              const nCount = b.data?.notes?.length || 0;
              return `
                <button type="button" class="select-option" data-restore="${b.at}">
                  ${I.get('history', 18)}
                  <span class="select-opt-label">
                    <strong>${esc(U.formatDateTimeStamp(b.at))}</strong>
                    <small class="backup-sub">Задач: ${tCount}, заметок: ${nCount}</small>
                  </span>
                </button>`;
            }).join('')}</div>`
          : '<p class="confirm-message">Автоматические резервные копии ещё не созданы.</p>',
        onMount(sheet, close) {
          sheet.querySelectorAll('[data-restore]').forEach((btn) => {
            btn.addEventListener('click', () => {
              const at = Number(btn.dataset.restore);
              C.Confirm.open({
                title: 'Восстановить копию?',
                message: 'Текущие задачи, заметки и проекты будут заменены данными из выбранного бэкапа.',
                confirmLabel: 'Восстановить',
                onConfirm: async () => {
                  await S.BackupService.restoreAutoBackup(at);
                  close();
                }
              });
            });
          });
        }
      });
    });

    container.querySelector('[data-act="trash"]').addEventListener('click', () => Store.navigate('trash'));

    container.querySelector('[data-act="wipe"]').addEventListener('click', () => {
      C.Confirm.open({
        title: 'Удалить все данные?',
        message: 'Это действие необратимо. Все задачи, заметки и проекты будут удалены с устройства.',
        confirmLabel: 'Да, удалить всё',
        danger: true,
        onConfirm: () => S.BackupService.wipe()
      });
    });

    container.querySelector('[data-act="check-update"]').addEventListener('click', () => {
      window.PlannerUpdater?.checkForUpdates(true);
    });

    container.querySelector('[data-act="changelog"]').addEventListener('click', async () => {
      const info = await window.PlannerUpdater?.fetchVersionInfo?.();
      const changes = info?.changes || ['Обновление версии и улучшения стабильности'];
      C.Modal.open({
        title: `Planner Pro v${info?.version || window.APP_VERSION}`,
        size: 'compact',
        autoFocus: false,
        content: `<ul class="changelog-list">${changes.map((line) => `<li>${I.get('check', 15)}<span>${esc(line)}</span></li>`).join('')}</ul>`
      });
    });

    container.querySelector('[data-act="install"]').addEventListener('click', async () => {
      const ev = Store.state.installPromptEvent;
      if (!ev) return;
      ev.prompt();
      await ev.userChoice;
      Store.state.installPromptEvent = null;
    });
  };

  /* ==================== Trash ==================== */

  Views.trash = function (container) {
    const deleted = [
      ...Store.state.tasks.filter((t) => t.status === 'deleted').map((t) => ({ item: t, isTask: true })),
      ...Store.state.notes.filter((n) => n.status === 'deleted').map((n) => ({ item: n, isTask: false }))
    ].sort((a, b) => (b.item.deletedAt || 0) - (a.item.deletedAt || 0));

    container.innerHTML = `
      <div class="page-head">
        <h1 class="greeting">Корзина</h1>
        ${deleted.length ? `<button type="button" class="btn btn-sm btn-danger-soft" data-empty>${I.get('trash', 15)}<span>Очистить</span></button>` : ''}
      </div>
      <div data-list></div>
    `;

    container.querySelector('[data-empty]')?.addEventListener('click', () => {
      C.Confirm.open({
        title: 'Очистить корзину?',
        message: 'Все удалённые задачи и заметки будут удалены навсегда.',
        confirmLabel: 'Очистить',
        danger: true,
        onConfirm: async () => {
          await S.TaskService.emptyTrash();
          Toast.success('Корзина очищена');
        }
      });
    });

    const list = container.querySelector('[data-list]');
    if (!deleted.length) {
      list.appendChild(C.emptyState('trash', 'Корзина пуста'));
      return;
    }

    deleted.forEach(({ item, isTask }) => {
      const daysLeft = Math.max(0, 30 - Math.floor((Date.now() - (item.deletedAt || 0)) / 86400000));
      const row = el(`
        <div class="project-item">
          <div class="project-item-body">
            <strong class="trash-title">${isTask ? I.get('check-square', 15) : I.get('note', 15)}<span>${esc(item.title || 'Без названия')}</span></strong>
            <small class="trash-expire">удалится через ${daysLeft} ${U.plural(daysLeft, ['день', 'дня', 'дней'])}</small>
          </div>
          <div class="project-item-actions">
            <button type="button" class="btn btn-icon btn-ghost btn-icon-sm" data-restore aria-label="Восстановить" title="Восстановить">${I.get('restore', 18)}</button>
            <button type="button" class="btn btn-icon btn-ghost btn-icon-sm trash-hard-del" data-del aria-label="Удалить навсегда" title="Удалить навсегда">${I.get('x', 18)}</button>
          </div>
        </div>`);

      row.querySelector('[data-restore]').addEventListener('click', async () => {
        if (isTask) await S.TaskService.restore(item.id);
        else await S.NoteService.restore(item.id);
        Toast.success('Восстановлено');
      });

      row.querySelector('[data-del]').addEventListener('click', () => {
        C.Confirm.open({
          title: 'Удалить навсегда?',
          message: `«${item.title || 'Без названия'}» нельзя будет восстановить.`,
          confirmLabel: 'Удалить',
          danger: true,
          onConfirm: async () => {
            if (isTask) await S.TaskService.hardDelete(item.id);
            else await S.NoteService.hardDelete(item.id);
            Toast.info('Удалено навсегда');
          }
        });
      });

      list.appendChild(row);
    });
  };

  window.PlannerViews = { Views, openTaskModal, openNoteEditor, openProjectModal };
})();
