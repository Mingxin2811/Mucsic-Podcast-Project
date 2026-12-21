export async function registerListener({ username, email, password }) {
  return requestJson('/api/auth/register', {
    method: 'POST',
    body: { username: username.trim(), email: email.trim().toLowerCase(), password },
  });
}

export async function verifyRegistrationEmail({ email, otp, password }) {
  return requestJson('/api/auth/verify-email', {
    method: 'POST',
    body: { email: email.trim().toLowerCase(), otp, password },
  });
}

export async function resendRegistrationOtp({ email, password }) {
  return requestJson('/api/auth/resend-verification', {
    method: 'POST',
    body: { email: email.trim().toLowerCase(), password },
  });
}

export async function requestPasswordReset({ email }) {
  return requestJson('/api/auth/forgot-password', {
    method: 'POST',
    body: { email: email.trim().toLowerCase() },
  });
}

export async function resetPasswordWithOtp({ email, otp, newPassword }) {
  return requestJson('/api/auth/reset-password', {
    method: 'POST',
    body: { email: email.trim().toLowerCase(), otp, newPassword },
  });
}

export async function loginAccount({ email, password }) {
  return requestJson('/api/auth/login', {
    method: 'POST',
    body: { email: email.trim().toLowerCase(), password },
  });
}

export async function fetchCurrentUser() {
  return requestJson('/api/auth/me', {
    method: 'GET',
    cache: 'no-store',
  });
}

export async function fetchCsrfToken() {
  return requestJson('/api/auth/csrf', {
    method: 'GET',
    cache: 'no-store',
  });
}

export async function changePassword({ currentPassword, newPassword }, csrfToken) {
  return requestJson('/api/auth/change-password', {
    method: 'POST',
    headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : {},
    body: { currentPassword, newPassword },
  });
}

export async function logoutSession(csrfToken) {
  return requestJson('/api/auth/logout', {
    method: 'POST',
    headers: csrfToken ? { 'X-CSRF-Token': csrfToken } : {},
  });
}

export async function uploadCurrentUserAvatar(authorizedFetch, file) {
  const formData = new FormData();
  formData.append('avatar', file);
  return authorizedFetch('/api/auth/me/avatar', {
    method: 'PATCH',
    body: formData,
  });
}

export async function resetCurrentUserAvatar(authorizedFetch) {
  return authorizedFetch('/api/auth/me/avatar', {
    method: 'PATCH',
    body: { avatar: null },
  });
}

export async function requestJson(url, { method = 'GET', headers = {}, body, cache, signal } = {}) {
  try {
    const requestHeaders = { ...headers };
    let serializedBody;
    if (body !== undefined) {
      if (typeof FormData !== 'undefined' && body instanceof FormData) {
        delete requestHeaders['Content-Type'];
        serializedBody = body;
      } else {
        if (!requestHeaders['Content-Type']) {
          requestHeaders['Content-Type'] = 'application/json';
        }
        serializedBody = typeof body === 'string' ? body : JSON.stringify(body);
      }
    }

    const response = await fetch(url, {
      method,
      headers: requestHeaders,
      credentials: 'same-origin',
      ...(cache ? { cache } : {}),
      ...(signal ? { signal } : {}),
      ...(serializedBody !== undefined ? { body: serializedBody } : {}),
    });

    let parsed = null;
    if (response.status !== 204) {
      try {
        parsed = await response.json();
      } catch {
        // Keep the HTTP status available when the service returns no JSON body.
      }
    }

    return {
      ok: response.ok,
      status: response.status,
      data: parsed?.data ?? null,
      pagination: parsed?.pagination ?? null,
      error: parsed?.error ?? null,
      message: parsed?.message ?? null,
      retryAfter: response.headers.get('Retry-After'),
    };
  } catch {
    return { ok: false, status: 0, data: null, pagination: null, error: { code: 'NETWORK_ERROR' }, message: null, retryAfter: null };
  }
}
