window.__ModuleLoader__.load({
  id: 'dsh-desktop-task-notifier',
  factory(require) {
    const NS = 'dsh.taskNotifier';
    const SOUND_KEY = 'dsh.taskNotifier.sound';
    const SOUND_CHANGED = 'dsh-task-notifier:sound-change';
    const React = require('react');
    const zh = {
      completed: '「{title}」任务已完成',
      completedBody: '点击打开对应会话',
      failed: '「{title}」任务失败',
      failedBody: '点击查看失败详情',
      unnamed: '未命名任务',
      soundTitle: '声音提示',
      soundHint: '任务完成时播放系统提示音。关闭后，通知仍然会弹出，但保持静音。',
      soundSummary: '任务完成时播放系统提示音，可在配置中关闭。',
      eyebrowDone: 'TASK COMPLETE',
      eyebrowFailed: 'TASK FAILED',
      overlayDone: '任务已完成  ·  点击查看会话',
      overlayFailed: '任务失败  ·  点击查看失败详情',
    };
    const en = {
      completed: '“{title}” finished',
      completedBody: 'Click to open the session',
      failed: '“{title}” failed',
      failedBody: 'Click to see what went wrong',
      unnamed: 'Untitled task',
      soundTitle: 'Sound',
      soundHint: 'Play the system notification sound when a task finishes. When off, notifications still appear, but silently.',
      soundSummary: 'Play a system sound when a task finishes; turn it off in the configuration.',
      eyebrowDone: 'TASK COMPLETE',
      eyebrowFailed: 'TASK FAILED',
      overlayDone: 'Completed  ·  Click to view session',
      overlayFailed: 'Failed  ·  Click to see what went wrong',
    };
    const FALLBACK_DELAY = 1500;
    const OVERLAY_NOTIFY = '/dsh-task-notifier-api/notify';
    const OVERLAY_EVENTS = '/dsh-task-notifier-api/events';
    const OVERLAY_TIMEOUT = 2200;
    const STYLES = `
.dsh-task-notifier-sound {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  box-sizing: border-box;
  padding: 14px 16px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
}
.dsh-task-notifier-sound-copy { min-width: 0; }
.dsh-task-notifier-sound-title { font-size: 14px; font-weight: 600; line-height: 20px; }
.dsh-task-notifier-sound-hint { margin-top: 4px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.dsh-task-notifier-switch {
  box-sizing: border-box;
  position: relative;
  flex: 0 0 auto;
  width: 36px;
  height: 20px;
  padding: 2px;
  border: 0;
  border-radius: 999px;
  background: var(--dsw-alias-border-l2, var(--dsw-alias-state-idle-primary));
  cursor: pointer;
  transition: background 120ms ease;
  appearance: none;
  -webkit-appearance: none;
}
.dsh-task-notifier-switch[aria-checked='true'] { background: var(--dsw-alias-brand-primary); }
.dsh-task-notifier-switch:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.dsh-task-notifier-thumb {
  display: block;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--dsw-alias-label-primary-foreground, #fff);
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.2);
  transition: transform 120ms ease;
}
.dsh-task-notifier-switch[aria-checked='true'] .dsh-task-notifier-thumb { transform: translateX(16px); }
@media (prefers-reduced-motion: reduce) {
  .dsh-task-notifier-switch, .dsh-task-notifier-thumb { transition: none; }
}
`;

    function readSoundEnabled() {
      try {
        if (window.localStorage && window.localStorage.getItem(SOUND_KEY) === 'off') return false;
      } catch {
        // Storage can be unavailable; sound is on by default.
      }
      return true;
    }

    let soundEnabled = readSoundEnabled();

    function setSoundEnabled(next) {
      soundEnabled = next;
      try {
        if (window.localStorage) window.localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
      } catch {
        // Keep the in-memory preference working for this window.
      }
      try {
        if (typeof Event === 'function') window.dispatchEvent(new Event(SOUND_CHANGED));
      } catch {
        // The page state still updates through React.
      }
    }

    function SoundSetting({ t, view }) {
      const [enabled, setEnabled] = React.useState(() => {
        soundEnabled = readSoundEnabled();
        return soundEnabled;
      });
      React.useEffect(() => {
        const sync = () => {
          soundEnabled = readSoundEnabled();
          setEnabled(soundEnabled);
        };
        window.addEventListener(SOUND_CHANGED, sync);
        window.addEventListener('storage', sync);
        return () => {
          window.removeEventListener(SOUND_CHANGED, sync);
          window.removeEventListener('storage', sync);
        };
      }, []);
      if (view === 'summary') return t('soundSummary');
      return React.createElement(React.Fragment, null,
        React.createElement('style', { key: 'style' }, STYLES),
        React.createElement('div', { key: 'control', className: 'dsh-task-notifier-sound' },
          React.createElement('div', { className: 'dsh-task-notifier-sound-copy' },
            React.createElement('div', { className: 'dsh-task-notifier-sound-title' }, t('soundTitle')),
            React.createElement('div', { className: 'dsh-task-notifier-sound-hint' }, t('soundHint'))),
          React.createElement('button', {
            type: 'button',
            role: 'switch',
            className: 'dsh-task-notifier-switch',
            'aria-checked': enabled,
            'aria-label': t('soundTitle'),
            title: t('soundHint'),
            onClick: () => setSoundEnabled(!enabled),
          }, React.createElement('span', { className: 'dsh-task-notifier-thumb' }))));
    }

    function isWindowFocused() {
      return typeof document !== 'undefined'
        && document.visibilityState === 'visible'
        && document.hasFocus();
    }

    return {
      inject: ['slots', 'locale', 'sessions', 'uiSession', 'uiSession.sessionStatus', 'uiWorkspace'],
      apply(ctx) {
        const status = ctx.uiSession.sessionStatus;
        const t = ctx.locale.bind(NS);
        let disposed = false;
        let warnedUnavailable = false;
        const lastRunning = new Map();
        const pending = new Map();
        const active = new Set();
        let overlayEvents = null;

        function closeOverlayEvents() {
          if (overlayEvents === null) return;
          try {
            overlayEvents.close();
          } catch {
            // Already closed.
          }
          overlayEvents = null;
        }

        function ensureOverlayEvents() {
          if (overlayEvents !== null) return true;
          if (typeof EventSource !== 'function') return false;
          try {
            const source = new EventSource(OVERLAY_EVENTS);
            source.addEventListener('open-session', (event) => {
              let data;
              try {
                data = JSON.parse(event.data);
              } catch {
                return;
              }
              if (typeof data?.sessionId !== 'string') return;
              try {
                ctx.uiWorkspace.openSession(data.sessionId);
                window.focus();
              } catch (error) {
                console.warn('[dsh-task-notifier] could not open the session from the desktop card', error);
              }
            });
            overlayEvents = source;
            return true;
          } catch (error) {
            console.warn('[dsh-task-notifier] could not subscribe to desktop card clicks', error);
            return false;
          }
        }

        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'task-notifier: dictionary');
        ctx.effect(() => ctx.slots.inject('plugins.row.config', () => ctx.slots.register({
          name: 'plugins.row.config',
          key: 'dsh-desktop-task-notifier#dsh-task-notifier',
          locale: NS,
        }, SoundSetting)), 'task-notifier: sound setting');

        function sessionTitle(sessionId) {
          const row = ctx.sessions.list.getSnapshot().byId[sessionId];
          const title = row?.displayTitle ?? row?.title;
          return typeof title === 'string' && title.trim().length > 0 ? title : t('unnamed');
        }

        // Every agent (including delegated subagents) emits a session status
        // event. Only surface tasks the user started, not each child finishing
        // while its parent task is still working.
        function isSubagent(sessionId) {
          const row = ctx.sessions.list.getSnapshot().byId[sessionId];
          return row?.origin === 'subagent';
        }

        function ensurePermission() {
          if (typeof Notification === 'undefined') return Promise.resolve(false);
          if (Notification.permission === 'granted') return Promise.resolve(true);
          if (Notification.permission === 'denied') return Promise.resolve(false);
          try {
            return Promise.resolve(Notification.requestPermission())
              .then(permission => permission === 'granted');
          } catch (error) {
            console.warn('[dsh-task-notifier] permission request failed', error);
            return Promise.resolve(false);
          }
        }

        function showNative(sessionId, current) {
          if (disposed || isWindowFocused() || isSubagent(sessionId)) {
            return;
          }
          const title = sessionTitle(sessionId);
          const failed = current?.completionFailed === true;
          const heading = failed ? 'failed' : 'completed';
          const body = failed ? 'failedBody' : 'completedBody';

          ensurePermission().then((granted) => {
            if (disposed || isWindowFocused()) return;
            if (!granted) {
              if (!warnedUnavailable) {
                warnedUnavailable = true;
                console.warn('[dsh-task-notifier] system notifications are unavailable or denied');
              }
              return;
            }
            let notification;
            try {
              notification = new Notification(t(heading, { title }), {
                body: t(body),
                silent: !soundEnabled,
              });
            } catch (error) {
              console.warn('[dsh-task-notifier] could not create the notification', error);
              return;
            }
            active.add(notification);
            notification.onclick = () => {
              active.delete(notification);
              try {
                ctx.uiWorkspace.openSession(sessionId);
                window.focus();
              } catch (error) {
                console.warn('[dsh-task-notifier] could not open the session', error);
              }
              try {
                notification.close();
              } catch {
                // The notification may already be closed by the operating system.
              }
            };
            notification.onclose = () => active.delete(notification);
            notification.onerror = (event) => {
              active.delete(notification);
              console.warn('[dsh-task-notifier] notification failed', event);
            };
          }).catch((error) => {
            console.warn('[dsh-task-notifier] could not show the notification', error);
          });
        }

        function showOverlay(sessionId, current) {
          if (typeof fetch !== 'function' || !ensureOverlayEvents()) return false;
          const title = sessionTitle(sessionId);
          const failed = current?.completionFailed === true;
          const payload = {
            sessionId,
            title,
            status: failed ? 'failed' : 'completed',
            eyebrow: `DEEPSEEK HARNESS  /  ${t(failed ? 'eyebrowFailed' : 'eyebrowDone')}`,
            message: t(failed ? 'overlayFailed' : 'overlayDone'),
            sound: soundEnabled,
          };
          const controller = typeof AbortController === 'function' ? new AbortController() : null;
          const timeout = setTimeout(() => {
            try {
              controller?.abort();
            } catch {
              // Already settled.
            }
          }, OVERLAY_TIMEOUT);
          let request;
          try {
            request = fetch(OVERLAY_NOTIFY, {
              method: 'POST',
              credentials: 'same-origin',
              headers: { 'content-type': 'application/json' },
              body: JSON.stringify(payload),
              signal: controller?.signal,
            });
          } catch (error) {
            clearTimeout(timeout);
            closeOverlayEvents();
            console.warn('[dsh-task-notifier] desktop card unavailable, using the system notification', error);
            return false;
          }
          Promise.resolve(request).then((response) => (response.ok ? response.json() : null)).then((result) => {
            clearTimeout(timeout);
            if (result?.shown === true) return;
            closeOverlayEvents();
            if (disposed || isWindowFocused()) return;
            showNative(sessionId, current);
          }).catch((error) => {
            clearTimeout(timeout);
            closeOverlayEvents();
            if (disposed || isWindowFocused()) return;
            console.warn('[dsh-task-notifier] desktop card unavailable, using the system notification', error);
            showNative(sessionId, current);
          });
          return true;
        }

        function show(sessionId, current) {
          if (disposed || isWindowFocused() || isSubagent(sessionId)) return;
          if (!showOverlay(sessionId, current)) showNative(sessionId, current);
        }

        function clearPending(sessionId) {
          const entry = pending.get(sessionId);
          if (entry === undefined) return;
          pending.delete(sessionId);
          clearTimeout(entry.timer);
        }

        function clearAllPending() {
          for (const entry of pending.values()) clearTimeout(entry.timer);
          pending.clear();
        }

        function armFallback(sessionId) {
          clearPending(sessionId);
          const timer = setTimeout(() => {
            const entry = pending.get(sessionId);
            if (entry === undefined || entry.timer !== timer) return;
            pending.delete(sessionId);
            if (disposed || isWindowFocused() || isSubagent(sessionId)) return;
            const latest = status.getSnapshot().get(sessionId);
            if (latest === undefined || latest.running !== false) return;
            show(sessionId, latest);
          }, FALLBACK_DELAY);
          pending.set(sessionId, { timer });
        }

        function onStatusChange() {
          const next = status.getSnapshot();

          // The reading record usually arrives in a separate stream update just after
          // the running flag clears. Wait for that update (not a timer) so failures
          // are classified correctly even in a hidden window.
          for (const sessionId of Array.from(pending.keys())) {
            const current = next.get(sessionId);
            if (current === undefined || current.running !== false || isSubagent(sessionId)) {
              clearPending(sessionId);
              continue;
            }
            if (current.completionUnread) {
              clearPending(sessionId);
              show(sessionId, current);
            }
          }

          for (const [sessionId, current] of next) {
            const previous = lastRunning.get(sessionId);
            if (current.running === undefined) lastRunning.delete(sessionId);
            else lastRunning.set(sessionId, current.running);
            if (previous !== true || current.running !== false) continue;
            if (isSubagent(sessionId)) continue;
            if (isWindowFocused()) continue;
            if (current.completionUnread) {
              clearPending(sessionId);
              show(sessionId, current);
            } else {
              armFallback(sessionId);
            }
          }
          for (const sessionId of Array.from(lastRunning.keys())) {
            if (!next.has(sessionId)) lastRunning.delete(sessionId);
          }
        }

        function onFocusChange() {
          if (isWindowFocused()) clearAllPending();
        }

        for (const [sessionId, current] of status.getSnapshot()) {
          if (current.running !== undefined) lastRunning.set(sessionId, current.running);
        }

        ctx.effect(() => {
          const unsubscribe = status.subscribe(onStatusChange);
          window.addEventListener('focus', onFocusChange);
          document.addEventListener('visibilitychange', onFocusChange);
          return () => {
            disposed = true;
            unsubscribe();
            closeOverlayEvents();
            window.removeEventListener('focus', onFocusChange);
            document.removeEventListener('visibilitychange', onFocusChange);
            clearAllPending();
            for (const notification of active) {
              try {
                notification.close();
              } catch {
                // Already closed.
              }
            }
            active.clear();
          };
        }, 'task-notifier: completion notifications');
      },
    };
  },
});
