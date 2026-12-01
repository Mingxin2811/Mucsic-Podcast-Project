const hour = 60 * 60 * 1000;

export function scheduleRegistrationOtpCleanup(deleteOldChallenges) {
  let pending;
  const timer = setInterval(() => {
    if (pending) return;
    pending = deleteOldChallenges()
      .catch(() => console.error('Could not clean up expired registration OTP history.'))
      .finally(() => { pending = undefined; });
  }, hour);
  timer.unref();

  return () => {
    clearInterval(timer);
    return pending;
  };
}
