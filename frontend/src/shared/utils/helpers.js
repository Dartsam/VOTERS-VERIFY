// shared/utils/helpers.js
export const formatDate = (iso) => iso ? new Date(iso).toLocaleString('en-NG', { day:'2-digit', month:'short', year:'numeric', hour:'2-digit', minute:'2-digit' }) : '—';
export const formatDateOnly = (iso) => iso ? new Date(iso).toLocaleDateString('en-NG', { day:'2-digit', month:'short', year:'numeric' }) : '—';
export const cap = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
export const truncate = (s, n=40) => (!s || s.length <= n) ? s : s.slice(0, n) + '…';
export const statusColor = (s) => ({ active:'text-green-700 bg-green-100', closed:'text-gray-700 bg-gray-100', pending:'text-yellow-700 bg-yellow-100' }[s] || 'text-gray-500 bg-gray-50');
