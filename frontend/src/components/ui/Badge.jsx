// src/components/ui/Badge.jsx
export function Badge({ children, variant = 'gray', className = '' }) {
  const variants = {
    gray:   'bg-gray-100 text-gray-700',
    blue:   'bg-blue-100 text-blue-700',
    green:  'bg-green-100 text-green-700',
    yellow: 'bg-yellow-100 text-yellow-700',
    red:    'bg-red-100 text-red-700',
    purple: 'bg-purple-100 text-purple-700',
  };
  return (
    <span className={`
      inline-flex items-center px-2.5 py-0.5
      rounded-full text-xs font-medium
      ${variants[variant]} ${className}
    `}>
      {children}
    </span>
  );
}

// Status badge specifically for elections
export function StatusBadge({ status }) {
  const map = {
    active:  { label: 'Active',  variant: 'green'  },
    pending: { label: 'Pending', variant: 'yellow' },
    closed:  { label: 'Closed',  variant: 'gray'   },
  };
  const { label, variant } = map[status] || { label: status, variant: 'gray' };
  return <Badge variant={variant}>{label}</Badge>;
}
