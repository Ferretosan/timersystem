(() => {
  const display = document.getElementById('display');
  const statusEl = document.getElementById('status');
  const hoursInput = document.getElementById('hours');
  const minutesInput = document.getElementById('minutes');
  const secondsInput = document.getElementById('seconds');
  const startBtn = document.getElementById('start-btn');
  const pauseBtn = document.getElementById('pause-btn');
  const resetBtn = document.getElementById('reset-btn');
  const themeToggle = document.getElementById('theme-toggle');
  const themeToggleText = themeToggle ? themeToggle.querySelector('.theme-toggle-text') : null;

  const THEME_KEY = 'timersystem-theme';
  const media = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  let totalSeconds = 5 * 60;
  let remainingSeconds = totalSeconds;
  let timerId = null;
  let running = false;
  let endAt = null; // timestamp ms when running

  const tauri = window.__TAURI__ || null;
  const invoke = tauri?.core?.invoke || null;
  const listen = tauri?.event?.listen || null;

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function getStoredTheme() {
    try {
      const value = localStorage.getItem(THEME_KEY);
      return value === 'dark' || value === 'light' ? value : null;
    } catch {
      return null;
    }
  }

  function systemTheme() {
    return media && media.matches ? 'dark' : 'light';
  }

  function applyTheme(theme, persist) {
    const resolved = theme === 'dark' || theme === 'light' ? theme : systemTheme();
    document.documentElement.setAttribute('data-theme', resolved);
    if (themeToggle) {
      const isDark = resolved === 'dark';
      themeToggle.setAttribute('aria-pressed', String(isDark));
      themeToggle.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
      themeToggle.title = isDark ? 'Switch to light mode' : 'Switch to dark mode';
      if (themeToggleText) themeToggleText.textContent = isDark ? 'Dark' : 'Light';
    }
    if (persist) {
      try {
        localStorage.setItem(THEME_KEY, resolved);
      } catch {
        // ignore storage failures
      }
    }
  }

  function initTheme() {
    const stored = getStoredTheme();
    applyTheme(stored || systemTheme(), false);
    if (media) {
      const onChange = () => {
        if (!getStoredTheme()) applyTheme(systemTheme(), false);
      };
      if (media.addEventListener) media.addEventListener('change', onChange);
      else if (media.addListener) media.addListener(onChange);
    }
    if (themeToggle) {
      themeToggle.addEventListener('click', () => {
        const current = document.documentElement.getAttribute('data-theme') || systemTheme();
        applyTheme(current === 'dark' ? 'light' : 'dark', true);
      });
    }
  }

  function readInputs() {
    const h = clamp(parseInt(hoursInput.value || '0', 10) || 0, 0, 99);
    const m = clamp(parseInt(minutesInput.value || '0', 10) || 0, 0, 59);
    const s = clamp(parseInt(secondsInput.value || '0', 10) || 0, 0, 59);
    hoursInput.value = String(h);
    minutesInput.value = String(m);
    secondsInput.value = String(s);
    return h * 3600 + m * 60 + s;
  }

  function formatTime(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(r).padStart(2, '0');
  }

  function render() {
    display.textContent = formatTime(remainingSeconds);
    document.title = (running ? formatTime(remainingSeconds) + ' - ' : '') + 'Timersystem';
  }

  function setStatus(text) {
    statusEl.textContent = text;
  }

  function setInputsDisabled(disabled) {
    hoursInput.disabled = disabled;
    minutesInput.disabled = disabled;
    secondsInput.disabled = disabled;
  }

  function stopTick() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function syncRemainingFromEnd() {
    if (!endAt) return;
    remainingSeconds = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  }

  async function notifyFinished() {
    // Tell the Tauri backend to show the full-screen popup (works even if window hidden)
    if (invoke) {
      try {
        await invoke('timer_finished');
        return;
      } catch (err) {
        console.error('timer_finished invoke failed', err);
      }
    }
    // Browser fallback: show an in-page overlay
    showBrowserPopup();
  }

  function showBrowserPopup() {
    if (document.getElementById('fallback-popup')) return;
    const overlay = document.createElement('div');
    overlay.id = 'fallback-popup';
    overlay.style.cssText = 'position:fixed;inset:0;background:rgba(15,23,36,0.72);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);color:#fff;display:flex;align-items:center;justify-content:center;padding:24px;z-index:9999;font-family:system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;';
    overlay.innerHTML = '<div style="width:min(560px,100%);background:#182232;border:1px solid rgba(255,255,255,0.12);border-radius:28px;padding:32px 28px;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.35);">'
      + '<div style="font-size:13px;letter-spacing:0.04em;font-weight:700;color:#8fb7ff;margin-bottom:10px;">Timersystem</div>'
      + '<div style="font-size:52px;font-weight:700;line-height:1;letter-spacing:-0.03em;">Time\'s up</div>'
      + '<div style="font-size:17px;color:#c3d2e8;margin-top:16px;">Your timer has finished.</div>'
      + '<button id="fallback-dismiss" style="margin-top:24px;padding:14px 24px;font-size:15px;font-weight:700;border:none;border-radius:16px;background:#2f7df4;color:#fff;cursor:pointer;">Dismiss</button>'
      + '</div>';
    document.body.appendChild(overlay);
    document.getElementById('fallback-dismiss').addEventListener('click', () => overlay.remove());
  }

  async function finish() {
    stopTick();
    running = false;
    endAt = null;
    remainingSeconds = 0;
    render();
    setInputsDisabled(false);
    startBtn.disabled = false;
    pauseBtn.disabled = true;
    pauseBtn.textContent = 'Pause';
    setStatus("Time's up.");
    await notifyFinished();
  }

  function tick() {
    syncRemainingFromEnd();
    if (remainingSeconds <= 0) {
      finish();
      return;
    }
    render();
  }

  function start(fromInputs) {
    if (running) return;
    if (fromInputs) {
      totalSeconds = readInputs();
      remainingSeconds = totalSeconds;
    }
    if (remainingSeconds <= 0) {
      setStatus('Pick a time greater than zero.');
      render();
      return;
    }
    running = true;
    endAt = Date.now() + remainingSeconds * 1000;
    setInputsDisabled(true);
    startBtn.disabled = true;
    pauseBtn.disabled = false;
    pauseBtn.textContent = 'Pause';
    setStatus('Timer running. Closing this window keeps it running in the background.');
    render();
    stopTick();
    timerId = setInterval(tick, 250);
    tick();
  }

  function pause() {
    if (!running) return;
    syncRemainingFromEnd();
    stopTick();
    running = false;
    endAt = null;
    startBtn.disabled = false;
    pauseBtn.textContent = 'Resume';
    setStatus('Paused.');
    render();
  }

  function resume() {
    if (running || remainingSeconds <= 0) return;
    running = true;
    endAt = Date.now() + remainingSeconds * 1000;
    startBtn.disabled = true;
    pauseBtn.textContent = 'Pause';
    setStatus('Timer running. Closing this window keeps it running in the background.');
    stopTick();
    timerId = setInterval(tick, 250);
    tick();
  }

  function reset() {
    stopTick();
    running = false;
    endAt = null;
    totalSeconds = readInputs();
    remainingSeconds = totalSeconds;
    setInputsDisabled(false);
    startBtn.disabled = false;
    pauseBtn.disabled = true;
    pauseBtn.textContent = 'Pause';
    setStatus('Set a time and press Start.');
    render();
  }

  startBtn.addEventListener('click', () => {
    if (!running && pauseBtn.textContent === 'Resume' && remainingSeconds > 0) {
      resume();
      return;
    }
    start(true);
  });

  pauseBtn.addEventListener('click', () => {
    if (running) pause();
    else resume();
  });

  resetBtn.addEventListener('click', reset);

  // When inputs change while idle, update display
  function onInputChange() {
    if (running) return;
    if (pauseBtn.textContent === 'Resume') {
      // paused; don't auto-reset display
      return;
    }
    totalSeconds = readInputs();
    remainingSeconds = totalSeconds;
    render();
  }
  hoursInput.addEventListener('input', onInputChange);
  minutesInput.addEventListener('input', onInputChange);
  secondsInput.addEventListener('input', onInputChange);

  // If backend tells us to reset (e.g. popup dismissed), handle it
  if (listen) {
    listen('timer-reset', () => {
      reset();
    });
  }

  // Initialize
  initTheme();
  totalSeconds = readInputs();
  remainingSeconds = totalSeconds;
  render();
})();
