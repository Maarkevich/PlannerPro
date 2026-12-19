/* ============================================================
   Planner Pro — Конфигурация и версия приложения (v2.0.0)
   Вынесено в отдельный файл для строгого соблюдения CSP.
============================================================ */
(function () {
  'use strict';

  window.APP_VERSION = '2.0.0';
  window.APP_BUILD = '20261219';
  window.APP_CACHE = 'planner-pro-v2.0.0';

  try {
    window.APP_BASE = new URL('./', document.baseURI).pathname;
  } catch (_) {
    window.APP_BASE = '/PlannerPro/';
  }
})();
