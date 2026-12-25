const copyTimers = new WeakMap<HTMLElement, number>();
let lastAnnouncement = '';

/**
 * Writes text to the clipboard and reports outcome through an external
 * role="status" element without disabling the triggering button.
 */
export async function copyTextWithStatus(text: string, statusEl: HTMLElement): Promise<boolean> {
  if (!text) return false;
  let ok = false;
  try {
    await navigator.clipboard.writeText(text);
    ok = true;
  } catch {
    ok = false;
  }

  const prev = copyTimers.get(statusEl);
  if (prev !== undefined) window.clearTimeout(prev);

  let message = ok ? 'Copied' : 'Copy failed';
  if (message === lastAnnouncement) {
    message += '\u00A0';
  }
  lastAnnouncement = message;

  statusEl.textContent = '';
  statusEl.classList.remove('opacity-0');
  requestAnimationFrame(() => {
    statusEl.textContent = message;
  });

  const timer = window.setTimeout(() => {
    statusEl.classList.add('opacity-0');
    statusEl.textContent = '';
  }, 1800);
  copyTimers.set(statusEl, timer);
  return ok;
}
