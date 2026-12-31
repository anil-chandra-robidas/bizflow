function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasText(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

export function parseLoginResponse(responseBody) {
  if (!isRecord(responseBody)) {
    throw new Error('The sign-in service returned an invalid response. Please try again.');
  }

  if (responseBody.success === false) {
    const message =
      typeof responseBody.message === 'string' && responseBody.message.trim()
        ? responseBody.message
        : 'Sign in failed. Please try again.';
    throw new Error(message);
  }
  if (responseBody.success !== true) {
    throw new Error('The sign-in service returned an invalid response. Please try again.');
  }

  const payload = responseBody.data;
  if (
    !isRecord(payload) ||
    typeof payload.requiresCompanySelection !== 'boolean' ||
    !isRecord(payload.user)
  ) {
    throw new Error('The sign-in service returned an incomplete response. Please try again.');
  }

  if (payload.requiresCompanySelection) {
    if (
      !hasText(payload.selectionToken) ||
      !Array.isArray(payload.companies) ||
      payload.companies.length === 0 ||
      !payload.companies.every(isRecord)
    ) {
      throw new Error('The sign-in service returned an incomplete company selection. Please try again.');
    }
  } else if (
    !hasText(payload.token) ||
    !isRecord(payload.company) ||
    !isRecord(payload.membership) ||
    !Array.isArray(payload.permissions)
  ) {
    throw new Error('The sign-in service returned an incomplete session. Please try again.');
  }

  return payload;
}
