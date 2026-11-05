import { API_URL } from "../constants/config";

async function request(path, body) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
  } catch (error) {
    throw new Error(
      error.name === "AbortError"
        ? `Unable to reach the RideGo API at ${API_URL}`
        : "Network error. Check that the backend is running and reachable."
    );
  } finally {
    clearTimeout(timeout);
  }
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.error || "Authentication request failed");
  }
  return payload.data;
}

export function login(email, password) {
  return request("/auth/login", { email, password });
}

export function register(name, email, password, role, phone) {
  return request("/auth/register", { name, email, password, role, phone });
}

export function requestPasswordReset(email) {
  return request("/auth/forgot-password", { email });
}

export function resetPassword(email, otp, newPassword) {
  return request("/auth/reset-password", { email, otp, newPassword });
}

export async function getCurrentUser(token) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);
  let response;
  try {
    response = await fetch(`${API_URL}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
  } catch (error) {
    throw new Error(
      error.name === "AbortError"
        ? `Unable to reach the RideGo API at ${API_URL}`
        : "Network error. Check that the backend is running and reachable."
    );
  } finally {
    clearTimeout(timeout);
  }
  const payload = await response.json();

  if (!response.ok) {
    throw new Error(payload.error || "Unable to load current user");
  }

  return payload.data.user;
}

export async function changePassword(token, currentPassword, newPassword) {
  const response = await fetch(`${API_URL}/auth/password`, {
    method: "PATCH",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error || "Unable to change password");
  }
  return payload.data;
}
