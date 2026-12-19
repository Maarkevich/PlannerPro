/* ============================================================
   Planner Pro — Бизнес-логика / сервисы (v2.0.0)
   Tasks, Notes, Projects, Tags, Stats, Backup
============================================================ */
(function () {
  'use strict';

  const DB = window.PlannerDB;
  const U = window.PlannerUtils;
  const Store = window.PlannerStore;

  function toast() {
    return window.PlannerToast;
  }

  /* ==================== Palettes ==================== */

  const PROJECT_COLORS = [
    '#667eea', '#fa709a', '#10b981', '#8b5cf6',
    '#f59e0b', '#0ea5e9', '#ef4444', '#14b8a6',
    '#f97316', '#06b6d4', '#84cc16', '#ec4899'
  ];

  const NOTE_COLORS = [
    { key: 'default', label: 'Без цвета', value: '' },
    { key: 'blue', label: 'Небо', value: '#3b82f6' },
    { key: 'purple', label: 'Лаванда', value: '#8b5cf6' },
    { key: 'green', label: 'Мята', value: '#10b981' },
    { key: 'amber', label: 'Янтарь', value: '#f59e0b' },
    { key: 'rose', label: 'Роза', value: '#f43f5e' },
    { key: 'teal', label: 'Бирюза', value: '#14b8a6' }
  ];

  /* ==================== Projects ==================== */

  const ProjectService = {
    async loadAll() {
      const projects = await DB.getAll(DB.STORES.PROJECTS);
      Store.state.projects = projects
        .filter((p) => !p.isArchived)
        .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
      return Store.state.projects;
    },

    async create({ name, color }) {
      const project = {
        id: U.uuid(),
        name: name.trim(),
        description: '',
        icon: '',
        color: color || PROJECT_COLORS[0],
        isArchived: false,
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      await DB.put(DB.STORES.PROJECTS, project);
      await this.loadAll();
      return project;
    },

    async update(id, patch) {
      const project = await DB.get(DB.STORES.PROJECTS, id);
      if (!project) return null;
      Object.assign(project, patch, { updatedAt: Date.now() });
      await DB.put(DB.STORES.PROJECTS, project);
      await this.loadAll();
      return project;
    },

    async remove(id) {
      // Clear projectId on linked tasks and notes so nothing becomes orphaned
      const affectedTasks = Store.state.tasks.filter((t) => t.projectId === id);
      for (const t of affectedTasks) {
        await DB.put(DB.STORES.TASKS, { ...t, projectId: null, updatedAt: Date.now() });
      }
      const affectedNotes = Store.state.notes.filter((n) => n.projectId === id);
      for (const n of affectedNotes) {
        await DB.put(DB.STORES.NOTES, { ...n, projectId: null, updatedAt: Date.now() });
      }
      await DB.remove(DB.STORES.PROJECTS, id);
      if (Store.state.taskFilter.projectId === id) Store.state.taskFilter.projectId = null;
      if (Store.state.notesView.projectId === id) Store.state.notesView.projectId = null;
      await Promise.all([this.loadAll(), TaskService.loadAll(), NoteService.loadAll()]);
    },

    async archive(id) {
      return this.update(id, { isArchived: true });
    }
  };

  /* ==================== Tags ==================== */

  const TagService = {
    async loadAll() {
      Store.state.tags = await DB.getAll(DB.STORES.TAGS);
      return Store.state.tags;
    },

    async ensure(name) {
      const clean = String(name || '').trim().toLowerCase().replace(/^#/, '');
      if (!clean) return null;
      let tag = Store.state.tags.find((t) => t.name === clean);
      if (tag) {
        tag.count = (tag.count || 0) + 1;
      } else {
        tag = { id: U.uuid(), name: clean, count: 1 };
        Store.state.tags.push(tag);
      }
      await DB.put(DB.STORES.TAGS, tag);
      return clean;
    },

    async release(name) {
      const clean = String(name || '').toLowerCase();
      const tag = Store.state.tags.find((t) => t.name === clean);
      if (!tag) return;
      tag.count = Math.max(0, (tag.count || 1) - 1);
      if (tag.count <= 0) {
        await DB.remove(DB.STORES.TAGS, tag.id);
        Store.state.tags = Store.state.tags.filter((t) => t !== tag);
      } else {
        await DB.put(DB.STORES.TAGS, tag);
      }
    }
  };

  /* ==================== Tasks ==================== */

  const TaskService = {
    async loadAll() {
      Store.state.tasks = await DB.getAll(DB.STORES.TASKS);
      return Store.state.tasks;
    },

    async create(data) {
      const task = {
        id: U.uuid(),
        title: String(data.title || '').trim(),
        notes: data.notes || '',
        status: 'active',
        priority: data.priority || 'medium',
        projectId: data.projectId || null,
        dueDate: data.dueDate || null,
        startTime: data.startTime || '',
        endTime: data.endTime || '',
        repeat: data.repeat || 'none',
        subtasks: Array.isArray(data.subtasks) ? data.subtasks : [],
        tags: [],
        completedAt: null,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        deletedAt: null
      };

      const uniqueTags = [...new Set((data.tags || []).map((t) => String(t).trim().toLowerCase().replace(/^#/, '')).filter(Boolean))];
      for (const raw of uniqueTags) {
        const name = await TagService.ensure(raw);
        if (name) task.tags.push(name);
      }

      await DB.put(DB.STORES.TASKS, task);
      await this.loadAll();
      return task;
    },

    async update(id, patch) {
      const task = await DB.get(DB.STORES.TASKS, id);
      if (!task) return null;

      if (patch.tags) {
        const uniquePatch = [...new Set(patch.tags.map((t) => String(t).trim().toLowerCase().replace(/^#/, '')).filter(Boolean))];
        for (const old of task.tags || []) {
          if (!uniquePatch.includes(old)) await TagService.release(old);
        }
        const newTags = [];
        for (const raw of uniquePatch) {
          if ((task.tags || []).includes(raw)) {
            newTags.push(raw);
          } else {
            const ensured = await TagService.ensure(raw);
            if (ensured) newTags.push(ensured);
          }
        }
        patch.tags = newTags;
      }

      Object.assign(task, patch, { updatedAt: Date.now() });
      await DB.put(DB.STORES.TASKS, task);
      await this.loadAll();
      return task;
    },

    async toggleComplete(id, { silent = false } = {}) {
      const task = await DB.get(DB.STORES.TASKS, id);
      if (!task) return;

      if (task.status === 'completed') {
        await this.update(id, { status: 'active', completedAt: null });
        if (!silent) toast()?.info('Задача возвращена в работу');
        return;
      }

      if (task.repeat && task.repeat !== 'none' && task.dueDate) {
        const nextDue = this.nextOccurrence(task.dueDate, task.repeat);
        if (nextDue) {
          const nextTask = await this.create({
            title: task.title,
            notes: task.notes,
            priority: task.priority,
            projectId: task.projectId,
            dueDate: nextDue,
            startTime: task.startTime,
            endTime: task.endTime,
            repeat: task.repeat,
            subtasks: (task.subtasks || []).map((s) => ({ ...s, id: U.uuid(), completed: false })),
            tags: [...(task.tags || [])]
          });
          await this.update(id, { status: 'completed', completedAt: Date.now() });
          U.haptic(15);
          if (!silent) {
            toast()?.show({
              message: 'Выполнено, создан следующий повтор',
              type: 'success',
              duration: 4500,
              actionLabel: 'Отменить',
              onAction: async () => {
                await this.hardDelete(nextTask.id);
                await this.update(id, { status: 'active', completedAt: null });
              }
            });
          }
          return;
        }
      }

      await this.update(id, { status: 'completed', completedAt: Date.now() });
      U.haptic(15);

      const today = U.todayISO();
      const remainingToday = Store.state.tasks.filter((t) => t.status === 'active' && t.dueDate === today);
      const completedToday = Store.state.tasks.some(
        (t) => t.status === 'completed' && t.completedAt && U.toISODate(new Date(t.completedAt)) === today
      );

      if (remainingToday.length === 0 && completedToday && task.dueDate === today) {
        U.confetti();
        if (!silent) {
          toast()?.show({
            message: 'Все задачи на сегодня выполнены',
            type: 'success',
            duration: 4500,
            actionLabel: 'Отменить',
            onAction: () => this.update(id, { status: 'active', completedAt: null })
          });
        }
      } else if (!silent) {
        toast()?.show({
          message: 'Задача выполнена',
          type: 'success',
          duration: 4000,
          actionLabel: 'Отменить',
          onAction: () => this.update(id, { status: 'active', completedAt: null })
        });
      }
    },

    nextOccurrence(iso, repeat) {
      const d = U.fromISODate(iso);
      if (!d) return null;
      switch (repeat) {
        case 'daily':
          return U.toISODate(U.addDays(d, 1));
        case 'weekly':
          return U.toISODate(U.addDays(d, 7));
        case 'monthly': {
          const y = d.getFullYear();
          const m = d.getMonth() + 1;
          const lastDay = new Date(y, m + 1, 0).getDate();
          const day = Math.min(d.getDate(), lastDay);
          return U.toISODate(new Date(y, m, day));
        }
        case 'weekdays': {
          let next = U.addDays(d, 1);
          while ([0, 6].includes(next.getDay())) next = U.addDays(next, 1);
          return U.toISODate(next);
        }
        default:
          return null;
      }
    },

    async rescheduleOverdueToToday() {
      const today = U.todayISO();
      const overdue = Store.state.tasks.filter(
        (t) => t.status === 'active' && t.dueDate && t.dueDate < today
      );
      for (const t of overdue) {
        await DB.put(DB.STORES.TASKS, { ...t, dueDate: today, updatedAt: Date.now() });
      }
      await this.loadAll();
      if (overdue.length) {
        toast()?.success(`Перенесено на сегодня: ${overdue.length}`);
      }
      return overdue.length;
    },

    async softDelete(id, { silent = false } = {}) {
      const task = await this.update(id, { status: 'deleted', deletedAt: Date.now() });
      if (!task) return;
      if (!silent) {
        toast()?.show({
          message: 'Перемещено в корзину',
          type: 'info',
          duration: 4500,
          actionLabel: 'Отменить',
          onAction: () => this.restore(id)
        });
      }
    },

    async restore(id) {
      await this.update(id, { status: 'active', deletedAt: null });
    },

    async hardDelete(id) {
      const task = await DB.get(DB.STORES.TASKS, id);
      if (task && Array.isArray(task.tags)) {
        for (const tag of task.tags) await TagService.release(tag);
      }
      await DB.remove(DB.STORES.TASKS, id);
      await this.loadAll();
    },

    async emptyTrash() {
      const deletedTasks = Store.state.tasks.filter((t) => t.status === 'deleted');
      for (const t of deletedTasks) {
        await this.hardDelete(t.id);
      }
      const deletedNotes = Store.state.notes.filter((n) => n.status === 'deleted');
      for (const n of deletedNotes) {
        await NoteService.hardDelete(n.id);
      }
    },

    async purgeExpired() {
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const expired = Store.state.tasks.filter(
        (t) => t.status === 'deleted' && t.deletedAt && t.deletedAt < cutoff
      );
      for (const t of expired) await DB.remove(DB.STORES.TASKS, t.id);
      if (expired.length) await this.loadAll();
      return expired.length;
    },

    async bulkAction(ids, action) {
      for (const id of ids) {
        if (action === 'complete') await this.toggleComplete(id, { silent: true });
        else if (action === 'delete') await this.softDelete(id, { silent: true });
        else if (action === 'archive') await this.update(id, { status: 'archived' });
      }
    },

    counts() {
      const today = U.todayISO();
      const active = Store.state.tasks.filter((t) => t.status === 'active');
      return {
        inbox: active.filter((t) => !t.dueDate).length,
        today: active.filter((t) => t.dueDate && t.dueDate <= today).length,
        overdue: active.filter((t) => t.dueDate && t.dueDate < today).length,
        upcoming: active.filter((t) => t.dueDate && t.dueDate > today).length,
        all: active.length,
        completed: Store.state.tasks.filter((t) => t.status === 'completed').length
      };
    },

    filtered() {
      const { tab, projectId, priority, tag, search, sort } = Store.state.taskFilter;
      const today = U.todayISO();

      let list;
      if (tab === 'completed') {
        list = Store.state.tasks.filter((t) => t.status === 'completed');
      } else {
        list = Store.state.tasks.filter((t) => t.status === 'active');
        if (tab === 'inbox') list = list.filter((t) => !t.dueDate);
        else if (tab === 'today') list = list.filter((t) => t.dueDate && t.dueDate <= today);
        else if (tab === 'upcoming') list = list.filter((t) => t.dueDate && t.dueDate > today);
      }

      if (projectId) list = list.filter((t) => t.projectId === projectId);
      if (priority) list = list.filter((t) => t.priority === priority);
      if (tag) list = list.filter((t) => (t.tags || []).includes(tag));

      if (search) {
        const q = search.toLowerCase();
        list = list.filter(
          (t) =>
            (t.title || '').toLowerCase().includes(q) ||
            (t.notes || '').toLowerCase().includes(q) ||
            (t.tags || []).some((tg) => tg.includes(q))
        );
      }

      if (tab === 'completed') {
        return list.sort((a, b) => (b.completedAt || 0) - (a.completedAt || 0));
      }

      const prioOrder = { high: 0, medium: 1, low: 2 };
      return list.sort((a, b) => {
        if (sort === 'priority') {
          const pd = (prioOrder[a.priority] ?? 1) - (prioOrder[b.priority] ?? 1);
          if (pd !== 0) return pd;
          if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
          return (b.createdAt || 0) - (a.createdAt || 0);
        }
        if (sort === 'created') {
          return (b.createdAt || 0) - (a.createdAt || 0);
        }
        // Default: date -> time -> priority
        if (a.dueDate && b.dueDate && a.dueDate !== b.dueDate) return a.dueDate < b.dueDate ? -1 : 1;
        if (a.dueDate && !b.dueDate) return -1;
        if (!a.dueDate && b.dueDate) return 1;
        if (a.startTime && b.startTime && a.startTime !== b.startTime) return a.startTime < b.startTime ? -1 : 1;
        if (a.startTime && !b.startTime) return -1;
        if (!a.startTime && b.startTime) return 1;
        return (prioOrder[a.priority] ?? 1) - (prioOrder[b.priority] ?? 1);
      });
    },

    byDate(iso) {
      const prioOrder = { high: 0, medium: 1, low: 2 };
      return Store.state.tasks
        .filter((t) => t.status === 'active' && t.dueDate === iso)
        .sort((a, b) => {
          if (a.startTime && b.startTime && a.startTime !== b.startTime) return a.startTime < b.startTime ? -1 : 1;
          if (a.startTime && !b.startTime) return -1;
          if (!a.startTime && b.startTime) return 1;
          return (prioOrder[a.priority] ?? 1) - (prioOrder[b.priority] ?? 1);
        });
    }
  };

  /* ==================== Notes ==================== */

  const NoteService = {
    async loadAll() {
      Store.state.notes = await DB.getAll(DB.STORES.NOTES);
      return Store.state.notes;
    },

    async create(data = {}) {
      const note = {
        id: U.uuid(),
        title: String(data.title || '').trim(),
        content: data.content || '',
        checklist: Array.isArray(data.checklist) ? data.checklist : [],
        color: data.color || 'default',
        projectId: data.projectId || null,
        tags: Array.isArray(data.tags) ? data.tags : [],
        isPinned: Boolean(data.isPinned),
        isFavorite: Boolean(data.isFavorite),
        status: 'active',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        deletedAt: null
      };
      await DB.put(DB.STORES.NOTES, note);
      await this.loadAll();
      return note;
    },

    async update(id, patch) {
      const note = await DB.get(DB.STORES.NOTES, id);
      if (!note) return null;
      Object.assign(note, patch, { updatedAt: Date.now() });
      await DB.put(DB.STORES.NOTES, note);
      await this.loadAll();
      return note;
    },

    async togglePin(id) {
      const note = await DB.get(DB.STORES.NOTES, id);
      if (!note) return;
      await this.update(id, { isPinned: !note.isPinned });
    },

    async toggleFavorite(id) {
      const note = await DB.get(DB.STORES.NOTES, id);
      if (!note) return;
      await this.update(id, { isFavorite: !note.isFavorite });
    },

    async toggleChecklistItem(noteId, itemId) {
      const note = await DB.get(DB.STORES.NOTES, noteId);
      if (!note || !Array.isArray(note.checklist)) return;
      const updated = note.checklist.map((it) =>
        it.id === itemId ? { ...it, done: !it.done } : it
      );
      await this.update(noteId, { checklist: updated });
    },

    async softDelete(id, { silent = false } = {}) {
      const note = await this.update(id, { status: 'deleted', deletedAt: Date.now() });
      if (!note) return;
      if (!silent) {
        toast()?.show({
          message: 'Заметка перемещена в корзину',
          type: 'info',
          duration: 4500,
          actionLabel: 'Отменить',
          onAction: () => this.restore(id)
        });
      }
    },

    async restore(id) {
      return this.update(id, { status: 'active', deletedAt: null });
    },

    async hardDelete(id) {
      await DB.remove(DB.STORES.NOTES, id);
      await this.loadAll();
    },

    async purgeExpired() {
      const cutoff = Date.now() - 30 * 24 * 60 * 60 * 1000;
      const expired = Store.state.notes.filter(
        (n) => n.status === 'deleted' && n.deletedAt && n.deletedAt < cutoff
      );
      for (const n of expired) await DB.remove(DB.STORES.NOTES, n.id);
      if (expired.length) await this.loadAll();
      return expired.length;
    },

    search(query = '', { filter = 'all', projectId = null } = {}) {
      let list = Store.state.notes.filter((n) => n.status !== 'deleted');

      if (filter === 'pinned') list = list.filter((n) => n.isPinned);
      else if (filter === 'favorites') list = list.filter((n) => n.isFavorite);
      else if (filter === 'checklists') list = list.filter((n) => Array.isArray(n.checklist) && n.checklist.length > 0);

      if (projectId) list = list.filter((n) => n.projectId === projectId);

      const q = String(query || '').trim().toLowerCase();
      if (q) {
        list = list.filter((n) => {
          const plain = U.stripHTML(n.content || '').toLowerCase();
          const checklistText = (n.checklist || []).map((i) => i.text || '').join(' ').toLowerCase();
          return (
            (n.title || '').toLowerCase().includes(q) ||
            plain.includes(q) ||
            checklistText.includes(q) ||
            (n.tags || []).some((t) => t.toLowerCase().includes(q))
          );
        });
      }

      return list.sort(
        (a, b) => Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned)) || (b.updatedAt || 0) - (a.updatedAt || 0)
      );
    }
  };

  /* ==================== Stats ==================== */

  const StatsService = {
    compute(period = 'week') {
      const now = new Date();
      let start;
      switch (period) {
        case 'today': start = new Date(now.getFullYear(), now.getMonth(), now.getDate()); break;
        case 'week': start = U.addDays(new Date(now.getFullYear(), now.getMonth(), now.getDate()), -6); break;
        case 'month': start = new Date(now.getFullYear(), now.getMonth(), 1); break;
        default: start = new Date(0);
      }

      const startTs = start.getTime();
      const inPeriod = (ts) => ts >= startTs;

      const completed = Store.state.tasks.filter(
        (t) => t.status === 'completed' && t.completedAt && inPeriod(t.completedAt)
      );
      const created = Store.state.tasks.filter((t) => inPeriod(t.createdAt));

      const byDay = {};
      completed.forEach((t) => {
        const iso = U.toISODate(new Date(t.completedAt));
        byDay[iso] = (byDay[iso] || 0) + 1;
      });

      const byPriority = { high: 0, medium: 0, low: 0 };
      completed.forEach((t) => {
        if (byPriority[t.priority] !== undefined) byPriority[t.priority]++;
      });

      const byProject = {};
      completed.forEach((t) => {
        const key = t.projectId || '_none';
        byProject[key] = (byProject[key] || 0) + 1;
      });

      const today = U.todayISO();
      const activeNow = Store.state.tasks.filter((t) => t.status === 'active');
      const overdue = activeNow.filter((t) => t.dueDate && t.dueDate < today);
      const dueToday = activeNow.filter((t) => t.dueDate === today);

      const total = created.length;
      const rate = total ? Math.min(100, Math.round((completed.length / total) * 100)) : 0;

      const heatmap = {};
      Store.state.tasks.filter((t) => t.status === 'completed' && t.completedAt).forEach((t) => {
        const iso = U.toISODate(new Date(t.completedAt));
        heatmap[iso] = (heatmap[iso] || 0) + 1;
      });

      // Streak calculation
      let streak = 0;
      let cursor = new Date();
      if (!heatmap[U.toISODate(cursor)]) {
        cursor = U.addDays(cursor, -1);
      }
      while (heatmap[U.toISODate(cursor)]) {
        streak++;
        cursor = U.addDays(cursor, -1);
      }

      // Last 7 days bar chart data
      const last7Days = [];
      for (let i = 6; i >= 0; i--) {
        const d = U.addDays(new Date(), -i);
        const iso = U.toISODate(d);
        last7Days.push({
          iso,
          label: U.WEEKDAYS_SHORT[(d.getDay() + 6) % 7],
          count: heatmap[iso] || 0
        });
      }

      return {
        completedCount: completed.length,
        createdCount: total,
        rate,
        streak,
        last7Days,
        byDay,
        byPriority,
        byProject,
        activeCount: activeNow.length,
        overdueCount: overdue.length,
        dueTodayCount: dueToday.length,
        notesCount: Store.state.notes.filter((n) => n.status !== 'deleted').length,
        heatmap
      };
    }
  };

  /* ==================== Backup / Restore ==================== */

  const BackupService = {
    export() {
      return DB.exportAll().then((data) => {
        const payload = {
          app: 'PlannerPro',
          version: window.APP_VERSION,
          exportedAt: new Date().toISOString(),
          ...data
        };
        U.downloadFile(`planner-backup-${U.todayISO()}.json`, JSON.stringify(payload, null, 2));
        toast()?.success('Резервная копия сохранена');
      }).catch(() => toast()?.error('Ошибка экспорта'));
    },

    import(file) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const data = JSON.parse(reader.result);
            if (data.app !== 'PlannerPro') throw new Error('Неверный формат файла');

            await DB.createBackup();
            await DB.wipeAll();
            await DB.importAll(data);

            await Promise.all([
              TaskService.loadAll(),
              NoteService.loadAll(),
              ProjectService.loadAll(),
              TagService.loadAll()
            ]);
            toast()?.success('Данные восстановлены');
            resolve(true);
          } catch (err) {
            toast()?.error(err.message || 'Ошибка импорта');
            reject(err);
          }
        };
        reader.onerror = () => reject(reader.error);
        reader.readAsText(file);
      });
    },

    listAutoBackups() {
      return DB.getBackups();
    },

    async restoreAutoBackup(at) {
      await DB.restoreBackup(at);
      await Promise.all([
        TaskService.loadAll(),
        NoteService.loadAll(),
        ProjectService.loadAll(),
        TagService.loadAll()
      ]);
      toast()?.success('Резервная копия восстановлена');
    },

    wipe() {
      return DB.wipeAll().then(async () => {
        await Promise.all([
          TaskService.loadAll(),
          NoteService.loadAll(),
          ProjectService.loadAll(),
          TagService.loadAll()
        ]);
        toast()?.success('Все данные удалены');
      });
    }
  };

  window.PlannerServices = {
    ProjectService,
    TagService,
    TaskService,
    NoteService,
    StatsService,
    BackupService,
    PROJECT_COLORS,
    NOTE_COLORS
  };
})();
