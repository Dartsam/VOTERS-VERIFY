// shared/api/client.js — single Axios instance used by all modules
import axios from 'axios';

const client = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api/v1',
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

// Attach admin JWT on every request automatically
client.interceptors.request.use((config) => {
  const token = localStorage.getItem('vv_admin_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// Normalise errors — every catch block gets a plain Error with .message and .status
client.interceptors.response.use(
  (response) => response.data,
  (error) => {
    const message =
      error.response?.data?.message ||
      error.response?.data?.errors?.[0]?.msg ||
      error.message ||
      'Something went wrong.';
    if (error.response?.status === 401 && localStorage.getItem('vv_admin_token')) {
      localStorage.removeItem('vv_admin_token');
      if (window.location.pathname.startsWith('/admin')) window.location.href = '/admin/login';
    }
    const err = new Error(message);
    err.status = error.response?.status;
    return Promise.reject(err);
  }
);

export default client;
