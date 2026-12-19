/* ============================================================
   Planner Pro — Service Worker registration & Updater (v2.0.0)
   Регистрация без ?v=, повторные попытки, проверка version.json,
   анти-наггинг по удалённой версии, window.PlannerUpdater API.
============================================================ */
(function () {
  'use strict';

  const DISMISSED_KEY = 'planner_update_dismissed_version';
  const CHECK_INTERVAL = 30 * 60 * 1000;
  const MAX_RETRIES = 3;

  let registration = null;
  let reloading = false;
  let updateBannerVisible = false;
  let swStatus = 'unsupported';
  let activeSwVersion = null;
  let latestVersionInfo = null;

  function isSecureContextAllowed() {
    return (
      location.protocol === 'https:' ||
      location.hostname === 'localhost' ||
      location.hostname === '127.0.0.1'
    );
  }

  function compareVersions(a, b) {
    const pa = String(a || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
    const pb = String(b || '0.0.0').split('.').map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const da = pa[i] || 0;
      const db = pb[i] || 0;
      if (da > db) return 1;
      if (da < db) return -1;
    }
    return 0;
  }

  async function fetchVersionInfo() {
    try {
      const res = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return null;
      const info = await res.json();
      latestVersionInfo = info;
      return info;
    } catch (_) {
      return null;
    }
  }

  function askWorkerVersion(worker) {
    return new Promise((resolve) => {
      if (!worker) return resolve(null);
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, 1500);
      try {
        const channel = new MessageChannel();
        channel.port1.onmessage = (e) => {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(e.data || null);
          }
        };
        worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
      } catch (_) {
        clearTimeout(timer);
        resolve(null);
      }
    });
  }

  async function registerSW() {
    if (!('serviceWorker' in navigator)) {
      swStatus = 'unsupported';
      return null;
    }
    if (!isSecureContextAllowed()) {
      swStatus = 'insecure';
      return null;
    }

    swStatus = 'registering';
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      try {
        registration = await navigator.serviceWorker.register('./sw.js', {
          scope: './',
          updateViaCache: 'none'
        });
        swStatus = 'registered';
        bindRegistrationEvents(registration);

        const active = registration.active || navigator.serviceWorker.controller;
        if (active) {
          const info = await askWorkerVersion(active);
          if (info && info.version) activeSwVersion = info.version;
          swStatus = 'ready';
        }

        if (registration.waiting && navigator.serviceWorker.controller) {
          const info = await fetchVersionInfo();
          notifyUpdate(registration.waiting, info?.version);
        }

        // Check freshness right after load
        setTimeout(() => { verifyCacheFreshness(false); }, 2500);
        // Periodic check
        setInterval(() => { verifyCacheFreshness(false); }, CHECK_INTERVAL);

        return registration;
      } catch (err) {
        swStatus = 'error';
        console.warn(`[SW] Registration attempt ${attempt} failed:`, err);
        if (attempt < MAX_RETRIES) {
          await new Promise((r) => setTimeout(r, 1000 * attempt));
        }
      }
    }
    return null;
  }

  function bindRegistrationEvents(reg) {
    reg.addEventListener('updatefound', () => {
      const installing = reg.installing;
      if (!installing) return;
      installing.addEventListener('statechange', async () => {
        if (installing.state === 'activated') {
          swStatus = 'ready';
          const info = await askWorkerVersion(installing);
          if (info && info.version) activeSwVersion = info.version;
        }
        if (installing.state === 'installed' && navigator.serviceWorker.controller) {
          const info = await fetchVersionInfo();
          notifyUpdate(installing, info?.version);
        }
      });
    });

    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (reloading) return;
      reloading = true;
      window.location.reload();
    });
  }

  function getDismissedVersion() {
    try {
      return localStorage.getItem(DISMISSED_KEY) || '';
    } catch (_) {
      return '';
    }
  }

  function setDismissedVersion(version) {
    try {
      if (version) localStorage.setItem(DISMISSED_KEY, String(version));
      else localStorage.removeItem(DISMISSED_KEY);
    } catch (_) { /* ignore */ }
  }

  function notifyUpdate(worker, remoteVersion, force = false) {
    if (updateBannerVisible && !force) return;

    const targetVersion = remoteVersion || 'new';
    if (!force && targetVersion !== 'new' && getDismissedVersion() === targetVersion) {
      return;
    }

    if (window.PlannerStore) {
      window.PlannerStore.state.isUpdateAvailable = true;
    }

    const show = () => {
      if (window.PlannerToast && typeof window.PlannerToast.update === 'function') {
        updateBannerVisible = true;
        const label = remoteVersion ? `Доступна версия v${remoteVersion}` : 'Доступно обновление приложения';
        window.PlannerToast.update({
          message: label,
          actionLabel: 'Обновить',
          dismissible: true,
          onAction: () => {
            updateBannerVisible = false;
            setDismissedVersion('');
            applyUpdate(worker);
          },
          onDismiss: () => {
            updateBannerVisible = false;
            if (remoteVersion) setDismissedVersion(remoteVersion);
          }
        });
      }
    };

    setTimeout(show, 600);
  }

  function applyUpdate(worker) {
    const target = worker || registration?.waiting;
    if (target) {
      target.postMessage({ type: 'SKIP_WAITING' });
      // Fallback reload if controllerchange doesn't fire within 2s
      setTimeout(() => {
        if (!reloading) {
          reloading = true;
          window.location.reload();
        }
      }, 2000);
    } else {
      window.location.reload();
    }
  }

  async function verifyCacheFreshness(manual = false) {
    if (!navigator.onLine) {
      if (manual && window.PlannerToast) {
        window.PlannerToast.info('Нет подключения к сети — проверка недоступна');
      }
      return { status: 'offline', currentVersion: window.APP_VERSION };
    }

    const remote = await fetchVersionInfo();
    if (registration) {
      try {
        await registration.update();
      } catch (_) { /* ignore */ }
    }

    if (registration?.waiting && navigator.serviceWorker.controller) {
      notifyUpdate(registration.waiting, remote?.version, manual);
      return { status: 'update-waiting', currentVersion: window.APP_VERSION, remote };
    }

    if (remote && remote.version) {
      const isNewer = compareVersions(remote.version, window.APP_VERSION) > 0;
      const cacheMismatch = remote.cache && window.APP_CACHE && remote.cache !== window.APP_CACHE;
      if (isNewer || cacheMismatch) {
        if (registration?.waiting) {
          notifyUpdate(registration.waiting, remote.version, manual);
        } else if (manual && window.PlannerToast) {
          window.PlannerToast.update({
            message: `Доступна версия v${remote.version}`,
            actionLabel: 'Обновить',
            dismissible: true,
            onAction: () => window.location.reload()
          });
        }
        return { status: 'update-available', currentVersion: window.APP_VERSION, remote };
      }
    }

    if (manual && window.PlannerToast) {
      window.PlannerToast.success(`Установлена актуальная версия v${window.APP_VERSION}`);
    }
    return { status: 'up-to-date', currentVersion: window.APP_VERSION, remote };
  }

  function getStatus() {
    return {
      status: swStatus,
      online: navigator.onLine,
      appVersion: window.APP_VERSION,
      appCache: window.APP_CACHE,
      swVersion: activeSwVersion,
      hasWaiting: Boolean(registration?.waiting),
      latestVersionInfo
    };
  }

  window.PlannerUpdater = {
    checkForUpdates: verifyCacheFreshness,
    applyUpdate,
    getStatus,
    fetchVersionInfo
  };

  window.addEventListener('load', () => {
    registerSW();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && navigator.onLine) {
      verifyCacheFreshness(false);
    }
  });
})();
