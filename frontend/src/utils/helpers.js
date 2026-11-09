// src/utils/helpers.js

// Format a date string for display
export function formatDate(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-NG', {
    day:    '2-digit',
    month:  'short',
    year:   'numeric',
    hour:   '2-digit',
    minute: '2-digit',
  });
}

// Format just the date (no time)
export function formatDateOnly(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-NG', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

// Election status → colour class mapping
export function statusColor(status) {
  switch (status) {
    case 'active':  return 'text-green-700 bg-green-100';
    case 'closed':  return 'text-gray-700 bg-gray-100';
    case 'pending': return 'text-yellow-700 bg-yellow-100';
    default:        return 'text-gray-500 bg-gray-50';
  }
}

// Capitalise first letter
export function cap(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// Truncate long strings
export function truncate(str, n = 40) {
  if (!str || str.length <= n) return str;
  return str.slice(0, n) + '…';
}
