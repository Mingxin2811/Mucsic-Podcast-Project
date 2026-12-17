export const LISTEN_COOLDOWN_CLEANUP_INTERVAL_MS = 60 * 60 * 1000;

export function runListenCooldownCleanupOnce({ tracksRepository }) {
  return tracksRepository.deleteOldListenCooldowns();
}

export function scheduleListenCooldownCleanup(
  runCleanup,
  intervalMs = LISTEN_COOLDOWN_CLEANUP_INTERVAL_MS,
) {
  let stopped = false;
  let running = null;

  function trigger() {
    if (stopped || running) return;
    running = Promise.resolve()
      .then(() => runCleanup())
      .catch(() => console.error('Listen cooldown cleanup run failed.'))
      .finally(() => {
        running = null;
      });
  }

  const timer = setInterval(trigger, intervalMs);
  timer.unref?.();
  trigger();

  return async function stop() {
    stopped = true;
    clearInterval(timer);
    if (running) await running;
  };
}
