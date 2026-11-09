// shared/components/ui/index.jsx
// All reusable UI primitives — imported across all 6 modules
import { Loader2, X } from 'lucide-react';
import { useEffect } from 'react';

// ── Button ────────────────────────────────────────────────
const btnVariants = {
  primary:   'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800',
  secondary: 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50',
  danger:    'bg-red-600 text-white hover:bg-red-700',
  success:   'bg-green-600 text-white hover:bg-green-700',
  ghost:     'text-gray-600 hover:bg-gray-100',
};
const btnSizes = { sm:'px-3 py-1.5 text-sm', md:'px-4 py-2 text-sm', lg:'px-6 py-3 text-base', xl:'px-8 py-4 text-lg' };

export function Button({ children, variant='primary', size='md', loading=false, disabled=false, className='', ...props }) {
  return (
    <button disabled={disabled||loading}
      className={`inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-colors duration-150 disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${btnVariants[variant]} ${btnSizes[size]} ${className}`}
      {...props}>
      {loading && <Loader2 size={16} className="animate-spin" />}
      {children}
    </button>
  );
}

// ── Input / Select / Textarea ─────────────────────────────
export function Input({ label, error, className='', ...props }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-sm font-medium text-gray-700">{label}</label>}
      <input className={`w-full px-3 py-2 rounded-lg border text-sm bg-white text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 transition-colors ${error ? 'border-red-400 focus:ring-red-200' : 'border-gray-300 focus:border-blue-500 focus:ring-blue-200'} disabled:bg-gray-50 ${className}`} {...props} />
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function Select({ label, error, children, className='', ...props }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-sm font-medium text-gray-700">{label}</label>}
      <select className={`w-full px-3 py-2 rounded-lg border text-sm bg-white border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 focus:outline-none ${className}`} {...props}>{children}</select>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

export function Textarea({ label, error, className='', ...props }) {
  return (
    <div className="flex flex-col gap-1">
      {label && <label className="text-sm font-medium text-gray-700">{label}</label>}
      <textarea rows={3} className={`w-full px-3 py-2 rounded-lg border text-sm bg-white resize-none border-gray-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-200 focus:outline-none ${className}`} {...props} />
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

// ── Card ──────────────────────────────────────────────────
export function Card({ children, className='', ...props }) {
  return <div className={`bg-white rounded-xl border border-gray-200 shadow-sm ${className}`} {...props}>{children}</div>;
}
export function CardHeader({ children, className='' }) {
  return <div className={`px-6 py-4 border-b border-gray-100 ${className}`}>{children}</div>;
}
export function CardBody({ children, className='' }) {
  return <div className={`px-6 py-4 ${className}`}>{children}</div>;
}
export function StatCard({ icon: Icon, label, value, color='blue', sub }) {
  const colors = { blue:'bg-blue-50 text-blue-600', green:'bg-green-50 text-green-600', yellow:'bg-yellow-50 text-yellow-600', purple:'bg-purple-50 text-purple-600', red:'bg-red-50 text-red-600' };
  return (
    <Card className="p-6 flex items-start gap-4">
      <div className={`p-3 rounded-xl ${colors[color]}`}><Icon size={22} /></div>
      <div>
        <p className="text-sm text-gray-500">{label}</p>
        <p className="text-2xl font-bold text-gray-900 mt-0.5">{value}</p>
        {sub && <p className="text-xs text-gray-400 mt-1">{sub}</p>}
      </div>
    </Card>
  );
}

// ── Badge ─────────────────────────────────────────────────
const badgeVariants = { gray:'bg-gray-100 text-gray-700', blue:'bg-blue-100 text-blue-700', green:'bg-green-100 text-green-700', yellow:'bg-yellow-100 text-yellow-700', red:'bg-red-100 text-red-700', purple:'bg-purple-100 text-purple-700' };
export function Badge({ children, variant='gray', className='' }) {
  return <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${badgeVariants[variant]} ${className}`}>{children}</span>;
}
export function StatusBadge({ status }) {
  const map = { active:{label:'Active',variant:'green'}, pending:{label:'Pending',variant:'yellow'}, closed:{label:'Closed',variant:'gray'} };
  const { label, variant } = map[status] || { label: status, variant:'gray' };
  return <Badge variant={variant}>{label}</Badge>;
}

// ── Spinner / Loader ──────────────────────────────────────
export function Spinner({ size=24, className='' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={`animate-spin ${className}`}>
      <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.2" />
      <path d="M12 2a10 10 0 0 1 10 10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
export function PageLoader({ message='Loading…' }) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-gray-50">
      <Spinner size={36} className="text-blue-600" />
      <p className="text-sm text-gray-500">{message}</p>
    </div>
  );
}
export function ErrorMessage({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-start gap-2">
      <span className="mt-0.5">⚠️</span>
      <div className="flex-1">
        <p>{message}</p>
        {onRetry && <button onClick={onRetry} className="mt-1 underline text-red-600 text-xs">Try again</button>}
      </div>
    </div>
  );
}

// ── Modal ─────────────────────────────────────────────────
export function Modal({ isOpen, onClose, title, children, size='md' }) {
  useEffect(() => {
    if (!isOpen) return;
    const h = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', h);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', h); document.body.style.overflow = ''; };
  }, [isOpen, onClose]);
  if (!isOpen) return null;
  const sizes = { sm:'max-w-sm', md:'max-w-md', lg:'max-w-lg', xl:'max-w-2xl' };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className={`relative bg-white rounded-2xl shadow-xl w-full ${sizes[size]} max-h-[90vh] overflow-y-auto fade-in`}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <h2 className="text-base font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"><X size={18} /></button>
        </div>
        <div className="px-6 py-5">{children}</div>
      </div>
    </div>
  );
}
