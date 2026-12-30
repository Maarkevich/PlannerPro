/* ============================================================
   Planner Pro — Утилиты (v2.0.0)
   UUID, даты, жесты (с cleanup), анимации, темы, sanitize.
============================================================ */
(function () {
  'use strict';

  function uuid() {
    if (crypto.randomUUID) return crypto.randomUUID();
    return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    });
  }

  function debounce(fn, ms = 300) {
    let t;
    return function (...args) {
      clearTimeout(t);
      t = setTimeout(() => fn.apply(this, args), ms);
    };
  }

  function throttle(fn, ms = 100) {
    let last = 0;
    let timer;
    return function (...args) {
      const now = Date.now();
      if (now - last >= ms) {
        last = now;
        fn.apply(this, args);
      } else {
        clearTimeout(timer);
        timer = setTimeout(() => {
          last = Date.now();
          fn.apply(this, args);
        }, ms - (now - last));
      }
    };
  }

  /* ---------- Dates ---------- */

  const WEEKDAYS_SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
  const WEEKDAYS_FULL = [
    'Воскресенье', 'Понедельник', 'Вторник', 'Среда',
    'Четверг', 'Пятница', 'Суббота'
  ];
  const MONTHS_NOM = [
    'Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь',
    'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'
  ];
  const MONTHS_GEN = [
    'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
    'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'
  ];
  const MONTHS_SHORT = [
    'янв', 'фев', 'мар', 'апр', 'май', 'июн',
    'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'
  ];

  function toISODate(date) {
    const d = new Date(date);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function fromISODate(iso) {
    if (!iso) return null;
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function todayISO() {
    return toISODate(new Date());
  }

  function addDays(date, n) {
    const d = new Date(date);
    d.setDate(d.getDate() + n);
    return d;
  }

  function addMonths(date, n) {
    return new Date(date.getFullYear(), date.getMonth() + n, 1);
  }

  function isSameDay(a, b) {
    return toISODate(a) === toISODate(b);
  }

  function isToday(date) {
    return isSameDay(date, new Date());
  }

  function isPast(iso) {
    return !!iso && iso < todayISO();
  }

  function formatFullDate(date) {
    const d = new Date(date);
    return `${WEEKDAYS_FULL[d.getDay()]}, ${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`;
  }

  function formatShortDate(date) {
    const d = new Date(date);
    return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
  }

  function formatRelativeDate(iso) {
    if (!iso) return '';
    const today = todayISO();
    if (iso === today) return 'Сегодня';
    if (iso === toISODate(addDays(new Date(), 1))) return 'Завтра';
    if (iso === toISODate(addDays(new Date(), -1))) return 'Вчера';
    const d = fromISODate(iso);
    const diffDays = Math.round((d - fromISODate(today)) / 86400000);
    if (diffDays > 1 && diffDays < 7) {
      return `${WEEKDAYS_FULL[d.getDay()]}, ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;
    }
    return `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`;
  }

  function formatDateTimeStamp(ts) {
    const d = new Date(ts);
    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    return `${formatShortDate(d)} в ${h}:${m}`;
  }

  function formatTime(hhmm) {
    return hhmm || '';
  }

  function greeting() {
    const h = new Date().getHours();
    if (h < 5) return 'Доброй ночи';
    if (h < 12) return 'Доброе утро';
    if (h < 18) return 'Добрый день';
    return 'Добрый вечер';
  }

  function monthMatrix(year, month) {
    const first = new Date(year, month, 1);
    const startOffset = (first.getDay() + 6) % 7; // Пн = 0
    const cells = [];
    const start = addDays(first, -startOffset);
    for (let i = 0; i < 42; i++) {
      const d = addDays(start, i);
      cells.push({
        date: d,
        iso: toISODate(d),
        inMonth: d.getMonth() === month,
        isToday: isToday(d)
      });
    }
    return cells;
  }

  function weekMatrix(iso) {
    const d = iso ? fromISODate(iso) : new Date();
    const offset = (d.getDay() + 6) % 7; // Пн = 0
    const monday = addDays(d, -offset);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const cur = addDays(monday, i);
      days.push({
        date: cur,
        iso: toISODate(cur),
        weekday: WEEKDAYS_SHORT[i],
        isToday: isToday(cur)
      });
    }
    return days;
  }

  /* ---------- Sanitize & HTML helpers ---------- */

  const ALLOWED_TAGS = new Set([
    'P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'DEL', 'H1', 'H2', 'H3', 'H4',
    'UL', 'OL', 'LI', 'BLOCKQUOTE', 'PRE', 'CODE', 'HR', 'A', 'DIV', 'SPAN'
  ]);
  const ALLOWED_ATTRS = new Set(['href', 'class', 'data-checked', 'rel', 'target']);

  function sanitizeHTML(html) {
    const template = document.createElement('template');
    template.innerHTML = String(html || '');
    walk(template.content);
    return template.innerHTML;

    function walk(node) {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === Node.ELEMENT_NODE) {
          if (!ALLOWED_TAGS.has(child.tagName)) {
            if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'BUTTON', 'INPUT', 'SVG', 'IMG'].includes(child.tagName)) {
              child.remove();
              return;
            }
            const span = document.createElement('span');
            [...child.childNodes].forEach((c) => span.appendChild(c));
            child.replaceWith(span);
            walk(span);
            return;
          }
          [...child.attributes].forEach((attr) => {
            const name = attr.name.toLowerCase();
            const val = attr.value.trim().toLowerCase();
            if (!ALLOWED_ATTRS.has(name)) {
              child.removeAttribute(attr.name);
              return;
            }
            if (name === 'href' && (val.startsWith('javascript:') || val.startsWith('data:') || val.startsWith('vbscript:'))) {
              child.removeAttribute(attr.name);
            }
          });
          if (child.tagName === 'A' && child.getAttribute('target') === '_blank') {
            child.setAttribute('rel', 'noopener noreferrer');
          }
          walk(child);
        } else if (child.nodeType === Node.COMMENT_NODE) {
          child.remove();
        }
      });
    }
  }

  function stripHTML(html) {
    const raw = sanitizeHTML(html || '').replace(/<(br\s*\/?|\/(p|div|li|h[1-6]|blockquote|pre))>/gi, ' ');
    const div = document.createElement('div');
    div.innerHTML = raw;
    return (div.textContent || div.innerText || '').replace(/\s+/g, ' ').trim();
  }

  function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = String(str ?? '');
    return div.innerHTML;
  }

  /* ---------- Theme ---------- */

  function applyTheme(theme, mode) {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.setAttribute('data-mode', mode);
    const metaLight = document.querySelector('meta[name="theme-color"][media*="light"]');
    const metaDark = document.querySelector('meta[name="theme-color"][media*="dark"]');
    const colors = {
      ocean: ['#667eea', '#141625'],
      sunset: ['#fa709a', '#261717'],
      forest: ['#11998e', '#0d1f14'],
      neon: ['#b721ff', '#170d1f']
    };
    const [light, dark] = colors[theme] || colors.ocean;
    if (metaLight) metaLight.content = light;
    if (metaDark) metaDark.content = dark;
  }

  /* ---------- Haptics ---------- */

  function haptic(pattern = 10) {
    try {
      if ('vibrate' in navigator && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        navigator.vibrate(pattern);
      }
    } catch (_) { /* ignore */ }
  }

  /* ---------- Gestures ---------- */

  function attachSwipe(el, { onComplete, onDelete, threshold = 88 }) {
    let startX = 0;
    let startY = 0;
    let dx = 0;
    let tracking = false;

    el.addEventListener('touchstart', (e) => {
      if (e.target.closest('button')) return;
      startX = e.touches[0].clientX;
      startY = e.touches[0].clientY;
      dx = 0;
      tracking = true;
    }, { passive: true });

    el.addEventListener('touchmove', (e) => {
      if (!tracking) return;
      const mx = e.touches[0].clientX - startX;
      const my = e.touches[0].clientY - startY;
      if (Math.abs(my) > Math.abs(mx)) {
        tracking = false;
        el.style.transform = '';
        return;
      }
      dx = mx;
      const limited = Math.sign(dx) * Math.min(Math.abs(dx), threshold + 32);
      el.style.transition = 'none';
      el.style.transform = `translateX(${limited}px)`;
    }, { passive: true });

    el.addEventListener('touchend', () => {
      if (!tracking) return;
      tracking = false;
      el.style.transition = '';
      el.style.transform = '';
      if (dx > threshold && onComplete) {
        haptic(15);
        onComplete();
      } else if (dx < -threshold && onDelete) {
        haptic([10, 25, 10]);
        onDelete();
      }
      dx = 0;
    }, { passive: true });
  }

  function attachLongPress(el, onLongPress, ms = 500) {
    let timer = null;
    let moved = false;

    el.addEventListener('touchstart', (e) => {
      if (e.target.closest('button')) return;
      moved = false;
      timer = setTimeout(() => {
        if (!moved) {
          haptic(20);
          onLongPress(e);
        }
      }, ms);
    }, { passive: true });

    ['touchmove', 'touchend', 'touchcancel'].forEach((ev) => {
      el.addEventListener(ev, () => { clearTimeout(timer); }, { passive: true });
    });
    el.addEventListener('touchmove', () => { moved = true; }, { passive: true });
  }

  function attachPullToRefresh(container, onRefresh) {
    let startY = 0;
    let pulling = false;
    const indicator = container.querySelector('.ptr-indicator');

    const onStart = (e) => {
      if (window.scrollY <= 0) {
        startY = e.touches[0].clientY;
        pulling = true;
      }
    };

    const onMove = (e) => {
      if (!pulling) return;
      const dy = e.touches[0].clientY - startY;
      if (dy > 0 && window.scrollY <= 0 && indicator) {
        indicator.classList.toggle('visible', dy > 64);
      }
    };

    const onEnd = async (e) => {
      if (!pulling) return;
      pulling = false;
      const dy = e.changedTouches[0].clientY - startY;
      if (dy > 64 && indicator) {
        indicator.classList.add('visible');
        await onRefresh?.();
        setTimeout(() => indicator.classList.remove('visible'), 350);
      } else if (indicator) {
        indicator.classList.remove('visible');
      }
    };

    container.addEventListener('touchstart', onStart, { passive: true });
    container.addEventListener('touchmove', onMove, { passive: true });
    container.addEventListener('touchend', onEnd, { passive: true });

    return () => {
      container.removeEventListener('touchstart', onStart);
      container.removeEventListener('touchmove', onMove);
      container.removeEventListener('touchend', onEnd);
    };
  }

  /* ---------- Confetti ---------- */

  function confetti(count = 48) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const colors = ['#667eea', '#764ba2', '#4facfe', '#fa709a', '#f59e0b', '#10b981', '#21d4fd'];
    for (let i = 0; i < count; i++) {
      const piece = document.createElement('div');
      piece.className = 'confetti-piece';
      piece.style.left = `${Math.random() * 100}vw`;
      piece.style.background = colors[(Math.random() * colors.length) | 0];
      piece.style.animationDuration = `${1.4 + Math.random() * 0.9}s`;
      piece.style.animationDelay = `${Math.random() * 0.25}s`;
      piece.style.transform = `rotate(${Math.random() * 360}deg)`;
      document.body.appendChild(piece);
      setTimeout(() => piece.remove(), 2800);
    }
  }

  /* ---------- Number animation (preserves suffix like '%') ---------- */

  function animateNumber(el, target, duration = 650, suffix = '') {
    if (!el) return;
    const start = performance.now();
    const from = parseInt(el.textContent, 10) || 0;
    function frame(now) {
      const p = Math.min((now - start) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = `${Math.round(from + (target - from) * eased)}${suffix}`;
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  /* ---------- Misc helpers ---------- */

  function plural(n, forms) {
    const abs = Math.abs(n) % 100;
    const n1 = abs % 10;
    if (abs > 10 && abs < 20) return forms[2];
    if (n1 > 1 && n1 < 5) return forms[1];
    if (n1 === 1) return forms[0];
    return forms[2];
  }

  function downloadFile(filename, content, mime = 'application/json') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.PlannerUtils = {
    uuid, debounce, throttle,
    WEEKDAYS_SHORT, WEEKDAYS_FULL, MONTHS_NOM, MONTHS_GEN, MONTHS_SHORT,
    toISODate, fromISODate, todayISO, addDays, addMonths,
    isSameDay, isToday, isPast,
    formatFullDate, formatShortDate, formatRelativeDate, formatDateTimeStamp, formatTime,
    greeting, monthMatrix, weekMatrix,
    sanitizeHTML, stripHTML, escapeHTML,
    applyTheme, haptic,
    attachSwipe, attachLongPress, attachPullToRefresh,
    confetti, animateNumber, plural, downloadFile
  };
})();
