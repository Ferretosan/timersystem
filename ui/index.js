(() => {
  const display = document.getElementById('display');
  const statusEl = document.getElementById('status');
  const hoursInput = document.getElementById('hours');
  const minutesInput = document.getElementById('minutes');
  const secondsInput = document.getElementById('seconds');
  const startBtn = document.getElementById('start-btn');
  const pauseBtn = document.getElementById('pause-btn');
  const resetBtn = document.getElementById('reset-btn');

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
    overlay.style.cssText = 'position:fixed;inset:0;background:#0f2e52;color:#fff;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:18px;z-index:9999;font-family:"Segoe UI","Helvetica Neue",Arial,sans-serif;text-align:center;padding:24px;';
    overlay.innerHTML = '<div style="font-size:14px;letter-spacing:0.16em;text-transform:uppercase;color:#9ec9f5;">Timersystem</div>'
      + '<div style="font-size:72px;font-weight:300;line-height:1;">TIME\'S UP</div>'
      + '<div style="font-size:18px;color:#d7e8f8;max-width:520px;">Your timer has finished.</div>'
      + '<button id="fallback-dismiss" style="margin-top:16px;padding:14px 28px;font-size:14px;font-weight:700;letter-spacing:0.06em;border:none;border-radius:0;background:#0078d4;color:#fff;cursor:pointer;">DISMISS</button>';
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
    pauseBtn.textContent = 'PAUSE';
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
    pauseBtn.textContent = 'PAUSE';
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
    pauseBtn.textContent = 'RESUME';
    setStatus('Paused.');
    render();
  }

  function resume() {
    if (running || remainingSeconds <= 0) return;
    running = true;
    endAt = Date.now() + remainingSeconds * 1000;
    startBtn.disabled = true;
    pauseBtn.textContent = 'PAUSE';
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
    pauseBtn.textContent = 'PAUSE';
    setStatus('Set a time and press Start.');
    render();
  }

  startBtn.addEventListener('click', () => {
    if (!running && pauseBtn.textContent === 'RESUME' && remainingSeconds > 0) {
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
    if (pauseBtn.textContent === 'RESUME') {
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
  totalSeconds = readInputs();
  remainingSeconds = totalSeconds;
  render();
})();
