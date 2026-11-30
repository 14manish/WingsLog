async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const api = {
  getAuthMe: () => request('/api/auth/me'),
  login: (password) =>
    request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ password }),
    }),
  logout: () => request('/api/auth/logout', { method: 'POST' }),
  changePassword: (currentPassword, newPassword) =>
    request('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  listEmployees: (includeInactive = false) =>
    request(`/api/employees?includeInactive=${includeInactive ? 'true' : 'false'}`),
  createEmployee: (payload) =>
    request('/api/employees', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateEmployee: (id, payload) =>
    request(`/api/employees/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteEmployee: (id) =>
    request(`/api/employees/${id}`, {
      method: 'DELETE',
    }),

  listLogs: (params = {}) => {
    const qs = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') qs.set(k, String(v));
    }
    return request(`/api/logs?${qs.toString()}`);
  },
  upsertLog: (payload) =>
    request('/api/logs', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  checkIn: (payload) =>
    request('/api/logs/check-in', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  checkOut: (payload) =>
    request('/api/logs/check-out', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateLog: (id, payload) =>
    request(`/api/logs/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteLog: (id) =>
    request(`/api/logs/${id}`, {
      method: 'DELETE',
    }),

  getWeeklyReview: (employeeId, weekStarting) => {
    const qs = new URLSearchParams();
    if (employeeId) qs.set('employeeId', String(employeeId));
    if (weekStarting) qs.set('weekStarting', weekStarting);
    return request(`/api/weekly-review?${qs.toString()}`);
  },
  getTeamWeekly: (weekStarting) => {
    const qs = new URLSearchParams();
    if (weekStarting) qs.set('weekStarting', weekStarting);
    return request(`/api/team-weekly?${qs.toString()}`);
  },

  getSettings: () => request('/api/settings'),
  updateSettings: (payload) =>
    request('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  seedSampleWeek: (weekStarting) =>
    request('/api/seed-sample', {
      method: 'POST',
      body: JSON.stringify({ weekStarting }),
    }),
};
