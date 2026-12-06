export async function registerListener({ username, email, password }) {
  return requestAuth('/api/auth/register', { username: username.trim(), email: email.trim().toLowerCase(), password });
}

export async function verifyRegistrationEmail({ email, otp, password }) {
  return requestAuth('/api/auth/verify-email', { email: email.trim().toLowerCase(), otp, password });
}

export async function resendRegistrationOtp({ email, password }) {
  return requestAuth('/api/auth/resend-verification', { email: email.trim().toLowerCase(), password });
}

async function requestAuth(url, payload) {
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(payload),
    });

    let body = null;
    try {
      body = await response.json();
    } catch {
      // Keep the HTTP status available when the service returns no JSON body.
    }

    return {
      ok: response.ok,
      status: response.status,
      data: body?.data,
      error: body?.error,
      retryAfter: response.headers.get('Retry-After'),
    };
  } catch {
    return { ok: false, status: 0, error: { code: 'NETWORK_ERROR' } };
  }
}
