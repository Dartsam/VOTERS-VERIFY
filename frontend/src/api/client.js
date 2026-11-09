// src/api/client.js
// ─────────────────────────────────────────────────────────
//  Axios instance used by every API module.
//  Two interceptors:
//  1. REQUEST  — attaches JWT token from localStorage automatically
//  2. RESPONSE — normalises errors so every catch block gets
//                a plain { message } object, not an axios blob
// ─────────────────────────────────────────────────────────
import axios from 'axios';

const client = axios.create({
  // In dev, Vite proxies /api → http://localhost:5000
  // In production, set VITE_API_URL in your .env
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000, // 15s — fingerprint ops can be slow
});

// ── REQUEST interceptor — attach token ───────────────────
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('vv_admin_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ── RESPONSE interceptor — normalise errors ───────────────
client.interceptors.response.use(
  // Success — return the data payload directly
  (response) => response.data,

  // Error — extract message and re-throw a plain Error
  (error) => {
    const message =
      error.response?.data?.message ||
      error.response?.data?.errors?.[0]?.msg ||
      error.message ||
      'Something went wrong. Please try again.';

    // If 401 and we have a token stored → it expired, clear it
    if (error.response?.status === 401) {
      const token = localStorage.getItem('vv_admin_token');
      if (token) {
        localStorage.removeItem('vv_admin_token');
        // Redirect to login — but only if we're on an admin page
        if (window.location.pathname.startsWith('/admin')) {
          window.location.href = '/admin/login';
        }
      }
    }

    const err = new Error(message);
    err.status = error.response?.status;
    err.data   = error.response?.data;
    return Promise.reject(err);
  }
);

export default client;
