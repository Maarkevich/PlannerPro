/* ============================================================
   Planner Pro — Global state store (v2.0.0)
   Proxy + pub/sub без зависимостей.
============================================================ */
(function () {
  'use strict';

  const listeners = new Map();

  const rawState = {
    route: { view: 'dashboard', params: {} },

    tasks: [],
    notes: [],
    projects: [],
    tags: [],

    loading: true,
    selectedDate: null,
    calendarMode: 'month', // month | week

    taskFilter: {
      tab: 'today',        // inbox | today | upcoming | all | completed
      projectId: null,
      priority: null,
      tag: null,
      search: '',
      sort: 'date'         // date | priority | created
    },

    notesView: {
      search: '',
      filter: 'all',       // all | pinned | favorites | checklists
      projectId: null,
      mode: 'grid'         // grid | list
    },

    statsPeriod: 'week',   // today | week | month | all
    bulkSelection: new Set(),
    bulkMode: false,

    settings: {
      theme: 'ocean',
      mode: 'light',
      language: 'ru',
      startView: 'dashboard',
      compact: false
    },

    installPromptEvent: null,
    isUpdateAvailable: false,
    online: navigator.onLine
  };

  const state = new Proxy(rawState, {
    set(target, prop, value) {
      const oldValue = target[prop];
      target[prop] = value;
      if (oldValue !== value) {
        emit(prop, value, oldValue);
        if (['tasks', 'notes', 'projects', 'tags'].includes(prop)) {
          emit('data', prop);
        }
      }
      return true;
    }
  });

  function on(keyOrKeys, fn) {
    const keys = Array.isArray(keyOrKeys) ? keyOrKeys : [keyOrKeys];
    keys.forEach((k) => {
      if (!listeners.has(k)) listeners.set(k, new Set());
      listeners.get(k).add(fn);
    });
    return () => off(keys, fn);
  }

  function off(keys, fn) {
    keys.forEach((k) => {
      const set = listeners.get(k);
      if (set) set.delete(fn);
    });
  }

  function emit(key, ...args) {
    const set = listeners.get(key);
    if (set) {
      set.forEach((fn) => {
        try {
          fn(...args);
        } catch (err) {
          console.error('[store]', err);
        }
      });
    }
  }

  function navigate(view, params = {}) {
    location.hash = buildHash(view, params);
  }

  function buildHash(view, params = {}) {
    let hash = `#/${view}`;
    const entries = Object.entries(params).filter(([, v]) => v != null && v !== '');
    if (entries.length) {
      hash += '?' + entries.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
    }
    return hash;
  }

  function setState(patch) {
    Object.entries(patch).forEach(([k, v]) => { state[k] = v; });
  }

  function updateSettings(patch) {
    Object.assign(state.settings, patch);
    emit('settings', state.settings);
  }

  function toggleBulkMode(force) {
    state.bulkMode = force !== undefined ? force : !state.bulkMode;
    if (!state.bulkMode) state.bulkSelection.clear();
    emit('bulkMode', state.bulkMode);
    emit('bulkSelection');
  }

  function toggleBulkItem(id) {
    if (state.bulkSelection.has(id)) state.bulkSelection.delete(id);
    else state.bulkSelection.add(id);
    emit('bulkSelection');
  }

  window.addEventListener('online', () => { state.online = true; });
  window.addEventListener('offline', () => { state.online = false; });

  window.PlannerStore = {
    state,
    on,
    off,
    emit,
    navigate,
    buildHash,
    setState,
    updateSettings,
    toggleBulkMode,
    toggleBulkItem,
    get selectedIds() {
      return [...state.bulkSelection];
    }
  };
})();
