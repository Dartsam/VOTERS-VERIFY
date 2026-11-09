// modules/admin/pages/DashboardPage.jsx — Module 5: Admin Module
import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Users, Vote, BarChart3, CheckCircle, Clock, PlusCircle } from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout.jsx';
import { StatCard, Card, CardHeader, CardBody, Button, StatusBadge, PageLoader, ErrorMessage } from '../../../shared/components/ui/index.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { adminApi } from '../api/adminApi.js';
import { formatDate } from '../../../shared/utils/helpers.js';

export function DashboardPage() {
  const navigate = useNavigate();
  const { data, loading, error, execute } = useApi(adminApi.dashboard);
  useEffect(() => { execute(); }, []);

  if (loading) return <AdminLayout><PageLoader message="Loading dashboard…" /></AdminLayout>;
  const d = data?.data;

  return (
    <AdminLayout>
      <div className="fade-in space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-sm text-gray-500 mt-1">System overview across all 6 modules</p>
          </div>
          <Button onClick={() => navigate('/admin/elections')}><PlusCircle size={16} />New Election</Button>
        </div>

        <ErrorMessage message={error} onRetry={execute} />

        {/* Module stats */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <StatCard icon={Users}       label="Registered Voters"  value={d?.total_voters    ?? '—'} color="blue"   sub="Registration Module" />
          <StatCard icon={Vote}        label="Total Elections"     value={d?.total_elections  ?? '—'} color="purple" sub="Admin Module" />
          <StatCard icon={CheckCircle} label="Total Votes Cast"    value={d?.total_votes      ?? '—'} color="green"  sub="Voting Module" />
          <StatCard icon={Clock}       label="Active Election"
            value={d?.active_election ? 'LIVE' : 'None'}
            color={d?.active_election ? 'green' : 'yellow'}
            sub={d?.active_election?.title || 'No active election'}
          />
        </div>

        {/* Active election banner */}
        {d?.active_election && (
          <Card className="border-green-200 bg-green-50">
            <CardBody className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <span className="relative flex h-3 w-3">
                  <span className="animate-ping absolute h-full w-full rounded-full bg-green-400 opacity-75" />
                  <span className="relative rounded-full h-3 w-3 bg-green-500" />
                </span>
                <div>
                  <p className="font-semibold text-green-900">{d.active_election.title}</p>
                  <p className="text-xs text-green-700">Ends: {formatDate(d.active_election.ends_at)} · {d.active_election.total_votes} vote(s) cast</p>
                </div>
              </div>
              <Button size="sm" onClick={() => navigate(`/admin/elections/${d.active_election.id}`)}>Manage →</Button>
            </CardBody>
          </Card>
        )}

        {/* Module quick links */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label:'Module 1 — Registration', desc:'Enrol voters + capture biometrics', path:'/admin/registration', color:'bg-blue-600' },
            { label:'Module 5 — Elections',    desc:'Create elections and add candidates', path:'/admin/elections',   color:'bg-purple-600' },
            { label:'Module 6 — Results',      desc:'View live and final results',         path:'/admin/results',     color:'bg-green-700' },
          ].map(({ label, desc, path, color }) => (
            <button key={path} onClick={() => navigate(path)}
              className={`${color} text-white rounded-xl p-5 text-left hover:opacity-90 transition-opacity`}>
              <p className="font-semibold text-sm">{label}</p>
              <p className="text-xs text-white/70 mt-1">{desc}</p>
            </button>
          ))}
        </div>

        {/* Recent elections table */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Recent Elections</h2>
              <Button variant="ghost" size="sm" onClick={() => navigate('/admin/elections')}>View all →</Button>
            </div>
          </CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100">
                  {['Title','Status','Votes','Ends',''].map(h => (
                    <th key={h} className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {(d?.recent_elections ?? []).map(el => (
                  <tr key={el.id} className="hover:bg-gray-50">
                    <td className="px-6 py-3 font-medium text-gray-900">{el.title}</td>
                    <td className="px-6 py-3"><StatusBadge status={el.status} /></td>
                    <td className="px-6 py-3 text-gray-600">{el.total_votes}</td>
                    <td className="px-6 py-3 text-gray-500 text-xs">{formatDate(el.ends_at)}</td>
                    <td className="px-6 py-3 text-right">
                      <Button variant="ghost" size="sm" onClick={() => navigate(`/admin/elections/${el.id}`)}>View</Button>
                    </td>
                  </tr>
                ))}
                {!d?.recent_elections?.length && (
                  <tr><td colSpan={5} className="px-6 py-8 text-center text-gray-400">No elections yet</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </AdminLayout>
  );
}
