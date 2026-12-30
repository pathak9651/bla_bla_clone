const SESSION_STORAGE_KEY = "ridego.web.session";

export function loadStoredSession() {
  if (typeof window === "undefined") {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_error) {
    return null;
  }
}

export function saveStoredSession(session) {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch (_error) {
    // Ignore storage quota errors in restricted browsing modes.
  }
}

export function clearStoredSession() {
  if (typeof window === "undefined") {
    return;
  }
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch (_error) {
    // Ignore storage errors.
  }
}
