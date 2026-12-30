/**
 * THE PUSTAKALAYA — Public Frontend API Bridge
 * --------------------------------------------------------------------
 * Talks to the public server (`server.js`) so:
 *  - Books load live from the backend database (`/api/books`).
 *  - Reader Sign Up, Login, Logout & Email Password Reset use real
 *    server-side HttpOnly sessions and Nodemailer SMTP OTPs.
 */

(() => {
  let cachedBooks = [];
  let cachedAchievements =
    (window.PUSTAKALAYA_DATA && window.PUSTAKALAYA_DATA.achievements) || [];
  let cachedSession = null;

  async function api(url, options = {}) {
    const res = await fetch(url, {
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(options.headers || {}) },
      ...options,
    });
    const json = await res.json().catch(() => ({}));
    return { status: res.status, ok: res.ok && json.ok !== false, data: json };
  }

  async function refresh() {
    if (window.location.protocol === "file:") {
      return false;
    }
    const [booksRes, achievementsRes, meRes] = await Promise.all([
      api("/api/books", { cache: "no-store" }),
      api("/api/achievements", { cache: "no-store" }),
      api("/api/auth/me", { cache: "no-store" }),
    ]);
    if (booksRes.ok && Array.isArray(booksRes.data.books)) {
      cachedBooks = booksRes.data.books;
    } else if (booksRes.status === 401) {
      cachedBooks = [];
    }
    if (achievementsRes.ok && Array.isArray(achievementsRes.data.achievements)) {
      cachedAchievements = achievementsRes.data.achievements;
    }
    if (meRes.ok) {
      cachedSession = meRes.data.session || null;
    }
    return true;
  }

  async function init() {
    try {
      await refresh();
    } catch {
      // Keep the current cached data if the server is temporarily unreachable.
    }
  }

  async function registerUser({ name, email, password }) {
    try {
      const res = await api("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      if (!res.ok) return { ok: false, error: res.data.error || "Sign up failed." };
      cachedSession = res.data.session;
      return { ok: true, session: cachedSession };
    } catch {
      return { ok: false, error: "Server unavailable. Please run `npm start`." };
    }
  }

  async function login({ email, password }) {
    try {
      const res = await api("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (!res.ok) return { ok: false, error: res.data.error || "Invalid email or password." };
      cachedSession = res.data.session;
      return { ok: true, session: cachedSession };
    } catch {
      return { ok: false, error: "Server unavailable. Please run `npm start`." };
    }
  }

  async function logout() {
    cachedSession = null;
    try {
      await api("/api/auth/logout", { method: "POST" });
    } catch {
      // Ignore network errors on logout
    }
  }

  async function requestPasswordReset(email) {
    try {
      const res = await api("/api/auth/request-reset", {
        method: "POST",
        body: JSON.stringify({ email }),
      });
      if (!res.ok) return { ok: false, error: res.data.error || "Could not send reset code." };
      return {
        ok: true,
        viaEmail: true,
        mode: res.data.mode || "smtp",
        message: res.data.message,
        expiresInMinutes: res.data.expiresInMinutes || 10,
      };
    } catch {
      return { ok: false, error: "Server unavailable. Please run `npm start`." };
    }
  }

  async function completePasswordReset({ email, code, newPassword }) {
    try {
      const res = await api("/api/auth/verify-and-reset", {
        method: "POST",
        body: JSON.stringify({ email, code, newPassword }),
      });
      if (!res.ok) return { ok: false, error: res.data.error || "Password reset failed." };
      return { ok: true };
    } catch {
      return { ok: false, error: "Server unavailable. Please run `npm start`." };
    }
  }

  async function changePassword({ currentPassword, newPassword }) {
    try {
      const res = await api("/api/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      if (!res.ok) return { ok: false, error: res.data.error || "Password update failed." };
      return { ok: true };
    } catch {
      return { ok: false, error: "Server unavailable. Please run `npm start`." };
    }
  }

  window.PustakalayaStore = {
    ready: init(),
    refresh,
    getSession: () => cachedSession,
    getBooks: () => cachedBooks,
    getAchievements: () => cachedAchievements,
    registerUser,
    login,
    logout,
    requestPasswordReset,
    completePasswordReset,
    changePassword,
  };
})();
