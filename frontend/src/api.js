export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || "http://127.0.0.1:8000").replace(
  /\/$/,
  "",
);

const TOKEN_KEY = "estateflow.access_token";

export const getToken = () => window.localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => window.localStorage.setItem(TOKEN_KEY, token);
export const clearToken = () => window.localStorage.removeItem(TOKEN_KEY);

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  headers.set("Accept", "application/json");
  if (options.body !== undefined) headers.set("Content-Type", "application/json");
  const token = getToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch (error) {
    if (error.name === "AbortError") throw error;
    throw new Error(`Cannot reach the API at ${API_BASE_URL}. Check that the backend is running.`);
  }

  if (response.status === 204) return null;
  const raw = await response.text();
  let payload = null;
  if (raw) {
    try {
      payload = JSON.parse(raw);
    } catch {
      payload = { detail: raw };
    }
  }

  if (!response.ok) {
    if (response.status === 401 && path !== "/api/auth/login") {
      clearToken();
      window.dispatchEvent(new Event("auth:expired"));
    }
    const detail = payload?.detail;
    const message = Array.isArray(detail)
      ? detail.map((item) => item.msg).join(", ")
      : detail || `Request failed (${response.status})`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }
  return payload;
}

const json = (method, body) => ({
  method,
  body: JSON.stringify(body),
});

export const api = {
  auth: {
    register: (body) => request("/api/auth/register", json("POST", body)),
    login: (body) => request("/api/auth/login", json("POST", body)),
    me: () => request("/api/auth/me"),
    updateMe: (body) => request("/api/auth/me", json("PATCH", body)),
  },
  properties: {
    list: (signal) => request("/api/properties?limit=200", { signal }),
    create: (body) => request("/api/properties", json("POST", body)),
    update: (id, body) => request(`/api/properties/${id}`, json("PATCH", body)),
    remove: (id) => request(`/api/properties/${id}`, { method: "DELETE" }),
    toggleReminders: (id) => request(`/api/properties/${id}/reminder-pause`, json("POST", {})),
    reminderLinks: (id, month) =>
      request(`/api/properties/${id}/reminder-links?billing_month=${encodeURIComponent(month)}`),
    vacate: (id, body) => request(`/api/properties/${id}/vacate`, json("POST", body)),
  },
rentLogs: {
    list: (month, signal) => {
      const params = new URLSearchParams({ limit: "200" });
      if (month) params.set("billing_month", month);
      return request(`/api/rent-logs?${params.toString()}`, { signal });
    },
    create: (body) => request("/api/rent-logs", json("POST", body)),
    pay: (id, body) => request(`/api/rent-logs/${id}/payments`, json("POST", body)),
    update: (id, body) => request(`/api/rent-logs/${id}`, json("PATCH", body)),
    remove: (id) => request(`/api/rent-logs/${id}`, { method: "DELETE" }),
  },
  expenses: {
    list: () => request("/api/expenses-transfers?limit=200"),
    create: (body) => request("/api/expenses-transfers", json("POST", body)),
    update: (id, body) => request(`/api/expenses-transfers/${id}`, json("PATCH", body)),
    remove: (id) => request(`/api/expenses-transfers/${id}`, { method: "DELETE" }),
  },
  notifications: {
    list: () => request("/api/notification-logs?limit=200"),
    run: () => request("/api/reminders/run", json("POST", {})),
  },
  archive: {
    list: () => request("/api/past-tenants?limit=200"),
  },
  dashboard: {
    summary: (month, signal) =>
      request(`/api/dashboard/summary?billing_month=${encodeURIComponent(month)}`, { signal }),
  },
};
