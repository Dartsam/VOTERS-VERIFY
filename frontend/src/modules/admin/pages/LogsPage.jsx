// modules/admin/pages/LogsPage.jsx — Module 5: Admin Module (system integrity)
import { useEffect, useState } from 'react';
import { ScrollText, Fingerprint, RefreshCw } from 'lucide-react';
import { AdminLayout } from '../components/AdminLayout.jsx';
import { Card, Button, Badge, PageLoader, ErrorMessage } from '../../../shared/components/ui/index.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { adminApi } from '../api/adminApi.js';
import { formatDate } from '../../../shared/utils/helpers.js';

const resultVariant = { success:'green', failed:'red', no_match:'yellow', low_quality:'yellow' };
const moduleVariant = { registration:'blue', biometric:'purple', voting:'green', admin:'gray', results:'yellow', system:'gray' };
const actorVariant  = { admin:'blue', voter:'green', system:'gray' };

export function LogsPage() {
  const [tab, setTab] = useState('audit');
  const { data, loading, error, execute } = useApi(adminApi.logs);
  useEffect(() => { execute(); }, []);

  const auditLogs     = data?.data?.audit_logs      ?? [];
  const biometricLogs = data?.data?.biometric_logs  ?? [];

  return (
    <AdminLayout>
      <div className="fade-in space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Audit Logs</h1>
            <p className="text-sm text-gray-500 mt-1">Module 5 — System activity monitoring and election integrity</p>
          </div>
          <Button variant="secondary" size="sm" onClick={execute}><RefreshCw size={14} />Refresh</Button>
        </div>

        <ErrorMessage message={error} onRetry={execute} />

        <div className="flex gap-2 border-b border-gray-200">
          {[
            { key:'audit',     label:'All System Events',        icon:ScrollText  },
            { key:'biometric', label:'Biometric Attempts (M2)',  icon:Fingerprint },
          ].map(({ key, label, icon:Icon }) => (
            <button key={key} onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors
                ${tab===key ? 'border-blue-600 text-blue-600' : 'border-transparent text-gray-500 hover:text-gray-700'}`}>
              <Icon size={15} />{label}
            </button>
          ))}
        </div>

        {loading && <PageLoader message="Loading logs…" />}

        {tab === 'audit' && !loading && (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100">
                    {['Time','Module','Action','Actor','Detail'].map(h => (
                      <th key={h} className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {auditLogs.map(log => (
                    <tr key={log.id} className="hover:bg-gray-50">
                      <td className="px-6 py-3 text-xs text-gray-400 whitespace-nowrap">{formatDate(log.created_at)}</td>
                      <td className="px-6 py-3"><Badge variant={moduleVariant[log.module]??'gray'}>M — {log.module}</Badge></td>
                      <td className="px-6 py-3"><code className="text-xs bg-gray-100 px-2 py-0.5 rounded font-mono">{log.action}</code></td>
                      <td className="px-6 py-3"><Badge variant={actorVariant[log.actor_type]??'gray'}>{log.actor_type}</Badge></td>
                      <td className="px-6 py-3 text-gray-600 max-w-xs truncate">{log.detail||'—'}</td>
                    </tr>
                  ))}
                  {auditLogs.length === 0 && <tr><td colSpan={5} className="px-6 py-12 text-center text-gray-400">No logs yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === 'biometric' && !loading && (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100">
                    {['Time','Claimed Voter ID','Matched Name','Result','Score','IP'].map(h => (
                      <th key={h} className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {biometricLogs.map(log => (
                    <tr key={log.id} className="hover:bg-gray-50">
                      <td className="px-6 py-3 text-xs text-gray-400 whitespace-nowrap">{formatDate(log.attempted_at)}</td>
                      <td className="px-6 py-3 font-mono text-xs">{log.claimed_voter_id||'—'}</td>
                      <td className="px-6 py-3 text-gray-600">{log.full_name||'—'}</td>
                      <td className="px-6 py-3"><Badge variant={resultVariant[log.result]??'gray'}>{log.result}</Badge></td>
                      <td className="px-6 py-3 text-gray-600">{log.match_score!=null?`${log.match_score}%`:'—'}</td>
                      <td className="px-6 py-3 text-xs text-gray-400 font-mono">{log.ip_address||'—'}</td>
                    </tr>
                  ))}
                  {biometricLogs.length === 0 && <tr><td colSpan={6} className="px-6 py-12 text-center text-gray-400">No biometric logs yet.</td></tr>}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
