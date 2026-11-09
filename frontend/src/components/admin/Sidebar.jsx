// src/components/admin/Sidebar.jsx
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, Vote, Users, BarChart3,
  ScrollText, LogOut, ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';

const navItems = [
  { to: '/admin/dashboard',  icon: LayoutDashboard, label: 'Dashboard' },
  { to: '/admin/elections',  icon: Vote,             label: 'Elections' },
  { to: '/admin/voters',     icon: Users,            label: 'Voters' },
  { to: '/admin/results',    icon: BarChart3,        label: 'Results' },
  { to: '/admin/logs',       icon: ScrollText,       label: 'Audit Logs' },
];

export function Sidebar() {
  const { admin, logout } = useAuth();
  const navigate = useNavigate();

  function handleLogout() {
    logout();
    navigate('/admin/login');
  }

  return (
    <aside className="w-64 min-h-screen bg-gray-900 text-white flex flex-col fixed top-0 left-0">
      {/* Brand */}
      <div className="px-6 py-5 border-b border-gray-800">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-600 rounded-xl">
            <ShieldCheck size={20} className="text-white" />
          </div>
          <div>
            <p className="font-bold text-sm leading-tight">VOTERS VERIFY</p>
            <p className="text-xs text-gray-400">Admin Portal</p>
          </div>
        </div>
      </div>

      {/* Nav links */}
      <nav className="flex-1 px-3 py-4 space-y-1">
        {navItems.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) => `
              flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium
              transition-colors duration-150
              ${isActive
                ? 'bg-blue-600 text-white'
                : 'text-gray-400 hover:bg-gray-800 hover:text-white'
              }
            `}
          >
            <Icon size={18} />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* Admin info + logout */}
      <div className="px-4 py-4 border-t border-gray-800">
        <div className="mb-3 px-2">
          <p className="text-xs font-medium text-white truncate">{admin?.full_name}</p>
          <p className="text-xs text-gray-400 truncate">{admin?.email}</p>
          <span className="mt-1 inline-block text-xs bg-blue-900 text-blue-300 px-2 py-0.5 rounded-full">
            {admin?.role}
          </span>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm
                     text-gray-400 hover:bg-gray-800 hover:text-red-400 transition-colors"
        >
          <LogOut size={16} />
          Sign out
        </button>
      </div>
    </aside>
  );
}

// Wrapper layout — content area next to sidebar
export function AdminLayout({ children }) {
  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar />
      <main className="flex-1 ml-64 p-8 fade-in">
        {children}
      </main>
    </div>
  );
}
