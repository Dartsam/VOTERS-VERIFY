// modules/admin/components/AdminLayout.jsx — Module 5
import { NavLink, useNavigate } from 'react-router-dom';
import { LayoutDashboard, Vote, Users, BarChart3, ScrollText, LogOut, ShieldCheck, Fingerprint } from 'lucide-react';
import { useAuth } from '../../../shared/context/AuthContext.jsx';

const navItems = [
  { to:'/admin/dashboard',     icon:LayoutDashboard, label:'Dashboard'           },
  { to:'/admin/elections',     icon:Vote,            label:'Elections'            },
  { to:'/admin/registration',  icon:Users,           label:'Registration'         },
  { to:'/admin/results',       icon:BarChart3,       label:'Results'              },
  { to:'/admin/logs',          icon:ScrollText,      label:'Audit Logs'           },
];

export function AdminLayout({ children }) {
  const { admin, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="w-64 min-h-screen bg-gray-900 text-white flex flex-col fixed top-0 left-0">
        <div className="px-6 py-5 border-b border-gray-800">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600 rounded-xl"><ShieldCheck size={20} /></div>
            <div>
              <p className="font-bold text-sm">VOTERS VERIFY</p>
              <p className="text-xs text-gray-400">Admin Portal</p>
            </div>
          </div>
        </div>

        {/* Module labels on nav */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          {navItems.map(({ to, icon:Icon, label }) => (
            <NavLink key={to} to={to} className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors
              ${isActive ? 'bg-blue-600 text-white' : 'text-gray-400 hover:bg-gray-800 hover:text-white'}`
            }>
              <Icon size={18} />{label}
            </NavLink>
          ))}
          {/* Voter kiosk quick link */}
          <div className="pt-4 border-t border-gray-800 mt-4">
            <a href="/kiosk" target="_blank" rel="noopener noreferrer"
               className="flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium text-gray-400 hover:bg-gray-800 hover:text-white transition-colors">
              <Fingerprint size={18} />Voter Kiosk ↗
            </a>
          </div>
        </nav>

        <div className="px-4 py-4 border-t border-gray-800">
          <div className="mb-3 px-2">
            <p className="text-xs font-medium text-white truncate">{admin?.full_name}</p>
            <p className="text-xs text-gray-400 truncate">{admin?.email}</p>
            <span className="mt-1 inline-block text-xs bg-blue-900 text-blue-300 px-2 py-0.5 rounded-full">{admin?.role}</span>
          </div>
          <button onClick={() => { logout(); navigate('/admin/login'); }}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-400 hover:bg-gray-800 hover:text-red-400 transition-colors">
            <LogOut size={16} />Sign out
          </button>
        </div>
      </aside>

      {/* Main content */}
      <main className="flex-1 ml-64 p-8 fade-in">{children}</main>
    </div>
  );
}
