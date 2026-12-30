const ACCESS_TOKEN_KEY = 'bizflow_token';
const SELECTION_STATE_KEY = 'bizflow_company_selection';

export function getAccessToken() {
  return localStorage.getItem(ACCESS_TOKEN_KEY) || sessionStorage.getItem(ACCESS_TOKEN_KEY);
}

export function setAccessToken(token, { rememberMe = true } = {}) {
  clearAccessToken();
  if (!token) return;
  const storage = rememberMe ? localStorage : sessionStorage;
  storage.setItem(ACCESS_TOKEN_KEY, token);
}

export function clearAccessToken() {
  localStorage.removeItem(ACCESS_TOKEN_KEY);
  sessionStorage.removeItem(ACCESS_TOKEN_KEY);
}

export function getSelectionState() {
  try {
    const raw = sessionStorage.getItem(SELECTION_STATE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed?.selectionToken || !Array.isArray(parsed?.companies)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function setSelectionState({ selectionToken, user, companies, rememberMe = true }) {
  if (!selectionToken || !Array.isArray(companies)) {
    clearSelectionState();
    return;
  }
  sessionStorage.setItem(
    SELECTION_STATE_KEY,
    JSON.stringify({
      selectionToken,
      user: user || null,
      companies,
      rememberMe: Boolean(rememberMe),
    }),
  );
}

export function clearSelectionState() {
  sessionStorage.removeItem(SELECTION_STATE_KEY);
}

export function clearAllAuthStorage() {
  clearAccessToken();
  clearSelectionState();
}
