// Tells a player who has tabbed away that the table is waiting on them: a tab badge, plus a
// silent desktop notification if they ask for one.
const KEY = 'wayfarer-turn-alerts';
const ALERT_ICON = 'assets/wayfarer-alert.svg';

export function createTurnNudge({doc = document, win = window} = {}) {
  let waiting = null, seen = '', notice = null, plainIcon = null;
  const wanted = () => win.localStorage.getItem(KEY) === 'on' && win.Notification?.permission === 'granted';
  const dismiss = () => {notice?.close(); notice = null;};

  function badge() {
    const away = Boolean(waiting && doc.hidden);
    const base = doc.title.replace(/^● .*? \| /, '');
    const title = away ? '● ' + waiting.title + ' | ' + base : base;
    if (doc.title !== title) doc.title = title;
    const icon = doc.querySelector('link[rel="icon"]');
    if (icon) {
      plainIcon ??= icon.getAttribute('href');
      const href = away ? ALERT_ICON : plainIcon;
      if (icon.getAttribute('href') !== href) icon.setAttribute('href', href);
    }
    if (!away) dismiss();
  }

  doc.addEventListener('visibilitychange', badge);
  return {
    /** waiting: {title, body} while the player owes the table something, otherwise null. */
    update(next) {
      waiting = next;
      const key = next ? next.title + '|' + next.body : '';
      const fresh = key && key !== seen;
      seen = key;
      badge();
      // Only news that arrives while away; tabbing out mid-turn needs no popup.
      if (!fresh || !doc.hidden || !wanted()) return;
      try {
        dismiss();
        notice = new win.Notification(next.title, {body: next.body, tag: 'wayfarer-turn', silent: true});
        notice.onclick = () => {win.focus(); dismiss();};
      } catch { /* Some browsers only allow notifications from a service worker; the badge still shows. */ }
    },
    get on() {return wanted();},
    /** Call from a click. Resolves to 'on', 'off' or 'blocked'. */
    async toggle() {
      if (wanted()) {
        win.localStorage.setItem(KEY, 'off');
        dismiss();
        return 'off';
      }
      const permission = win.Notification ? await win.Notification.requestPermission() : 'denied';
      if (permission !== 'granted') return 'blocked';
      win.localStorage.setItem(KEY, 'on');
      return 'on';
    },
  };
}
