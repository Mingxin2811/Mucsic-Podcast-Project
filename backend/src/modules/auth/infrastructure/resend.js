export function createVerificationSender({ resendApiKey, resendFrom }, fetchEmail) {
  if (!resendApiKey || !resendFrom) return undefined;

  return async (email, otp) => {
    try {
      const response = await fetchEmail('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: resendFrom,
          to: [email],
          subject: 'Mã xác minh email Soundwave',
          text: `Mã xác minh email của bạn là ${otp}. Mã có hiệu lực trong 5 phút.`,
        }),
        signal: AbortSignal.timeout(5000),
        redirect: 'manual',
      });

      if (response.ok) {
        const result = await response.json();
        return typeof result?.id === 'string' && result.id.length > 0 ? 'accepted' : 'unknown';
      }

      // A lost response or an upstream server error may follow acceptance of the email.
      const rejected = response.status >= 400 && response.status < 500 && response.status !== 408;
      await response.body?.cancel().catch(() => {});
      return rejected ? 'failed' : 'unknown';
    } catch {
      return 'unknown';
    }
  };
}
