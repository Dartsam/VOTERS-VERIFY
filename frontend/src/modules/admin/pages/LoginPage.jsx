// modules/admin/pages/LoginPage.jsx — Module 5: Admin Module
import { useState } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { ShieldCheck, Eye, EyeOff } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../../../shared/context/AuthContext.jsx';
import { adminApi } from '../api/adminApi.js';
import { Button, Input } from '../../../shared/components/ui/index.jsx';

export function LoginPage() {
  const { admin, login } = useAuth();
  const navigate = useNavigate();
  const [form,    setForm]    = useState({ email: '', password: '' });
  const [errors,  setErrors]  = useState({});
  const [loading, setLoading] = useState(false);
  const [showPwd, setShowPwd] = useState(false);

  if (admin) return <Navigate to="/admin/dashboard" replace />;

  function validate() {
    const e = {};
    if (!form.email)    e.email    = 'Email is required.';
    if (!form.password) e.password = 'Password is required.';
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit(ev) {
    ev.preventDefault();
    if (!validate()) return;
    setLoading(true);
    try {
      const res = await adminApi.login(form.email, form.password);
      login(res.data.token, res.data.admin);
      toast.success(`Welcome, ${res.data.admin.full_name}!`);
      navigate('/admin/dashboard');
    } catch (err) {
      toast.error(err.message);
      setErrors({ password: err.message });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-950 via-blue-900 to-blue-800 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-white/10 backdrop-blur rounded-2xl mb-4">
            <ShieldCheck size={32} className="text-white" />
          </div>
          <h1 className="text-2xl font-bold text-white">VOTERS VERIFY</h1>
          <p className="text-blue-200 text-sm mt-1">Secure Biometric Voting System</p>
        </div>

        <div className="bg-white rounded-2xl shadow-2xl p-8">
          <h2 className="text-lg font-semibold text-gray-900 mb-1">Admin Sign In</h2>
          <p className="text-sm text-gray-500 mb-6">Module 5 — Admin Management Portal</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <Input
              label="Email address"
              type="email"
              placeholder="admin@votersverify.com"
              value={form.email}
              onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              error={errors.email}
              autoFocus
            />
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">Password</label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  placeholder="••••••••"
                  value={form.password}
                  onChange={e => setForm(f => ({ ...f, password: e.target.value }))}
                  className={`w-full px-3 py-2 pr-10 rounded-lg border text-sm focus:outline-none focus:ring-2
                    ${errors.password ? 'border-red-400 focus:ring-red-200' : 'border-gray-300 focus:border-blue-500 focus:ring-blue-200'}`}
                />
                <button type="button" onClick={() => setShowPwd(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                  {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errors.password && <p className="text-xs text-red-600">{errors.password}</p>}
            </div>
            <Button type="submit" loading={loading} className="w-full" size="lg">Sign In</Button>
          </form>

          <div className="mt-6 p-3 bg-gray-50 rounded-lg text-xs text-gray-500">
            <p className="font-medium text-gray-700 mb-1">Default credentials</p>
            <p>Email: admin@votersverify.com</p>
            <p>Password: Admin@12345</p>
          </div>
        </div>

        <p className="text-center text-sm text-blue-200 mt-6">
          Voter? <a href="/kiosk" className="text-white underline hover:no-underline">Go to Voting Kiosk →</a>
        </p>
      </div>
    </div>
  );
}
