// src/pages/admin/LogsPage.jsx
import { useEffect, useState } from 'react';
import { ScrollText, Fingerprint, RefreshCw } from 'lucide-react';
import { AdminLayout } from '../../components/admin/Sidebar.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { PageLoader, ErrorMessage } from '../../components/ui/Spinner.jsx';
import { useApi } from '../../hooks/useApi.js';
import { electionsApi } from '../../api/elections.js';
import { formatDate } from '../../utils/helpers.js';

const resultVariant = { success: 'green', failed: 'red', no_match: 'yellow', low_quality: 'yellow' };
const actorVariant  = { admin: 'blue', voter: 'green', system: 'gray' };

export function LogsPage() {
  const [tab, setTab] = useState('election');
  const { data, loading, error, execute } = useApi(electionsApi.logs);

  useEffect(() => { execute(); }, []);

  const electionLogs    = data?.data?.election_logs    ?? [];
  const fingerprintLogs = data?.data?.fingerprint_logs ?? [];

  return (
    <AdminLayout>
      <div className="fade-in space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Audit Logs</h1>
            <p className="text-sm text-gray-500 mt-1">Full system activity trail</p>
          </div>
          <Button variant="secondary" size="sm" onClick={execute}>
            <RefreshCw size={14} /> Refresh
          </Button>
        </div>

        <ErrorMessage message={error} onRetry={execute} />

        {/* Tab switcher */}
        <div className="flex gap-2 border-b border-gray-200">
          {[
            { key: 'election',     label: 'System Events',       icon: ScrollText },
            { key: 'fingerprint',  label: 'Fingerprint Attempts', icon: Fingerprint },
          ].map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              onClick={() => setTab(key)}
              className={`flex items-center gap-2 px-4 py-2.5 text-sm font-medium border-b-2 -mb-px transition-colors
                ${tab === key
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'}`}
            >
              <Icon size={15} /> {label}
            </button>
          ))}
        </div>

        {loading && <PageLoader message="Loading logs…" />}

        {/* Election / System logs */}
        {tab === 'election' && !loading && (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100">
                    {['Time', 'Action', 'Actor', 'Detail'].map(h => (
                      <th key={h} className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {electionLogs.map(log => (
                    <tr key={log.id} className="hover:bg-gray-50">
                      <td className="px-6 py-3 text-xs text-gray-400 whitespace-nowrap">{formatDate(log.created_at)}</td>
                      <td className="px-6 py-3">
                        <code className="text-xs bg-gray-100 px-2 py-0.5 rounded font-mono">{log.action}</code>
                      </td>
                      <td className="px-6 py-3">
                        <Badge variant={actorVariant[log.actor_type] ?? 'gray'}>{log.actor_type}</Badge>
                      </td>
                      <td className="px-6 py-3 text-gray-600 max-w-xs truncate">{log.detail || '—'}</td>
                    </tr>
                  ))}
                  {electionLogs.length === 0 && (
                    <tr><td colSpan={4} className="px-6 py-12 text-center text-gray-400">No system logs yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* Fingerprint logs */}
        {tab === 'fingerprint' && !loading && (
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100">
                    {['Time', 'Claimed Voter ID', 'Matched Name', 'Result', 'Score', 'IP'].map(h => (
                      <th key={h} className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {fingerprintLogs.map(log => (
                    <tr key={log.id} className="hover:bg-gray-50">
                      <td className="px-6 py-3 text-xs text-gray-400 whitespace-nowrap">{formatDate(log.attempted_at)}</td>
                      <td className="px-6 py-3 font-mono text-xs text-gray-700">{log.claimed_voter_id || '—'}</td>
                      <td className="px-6 py-3 text-gray-600">{log.full_name || '—'}</td>
                      <td className="px-6 py-3">
                        <Badge variant={resultVariant[log.result] ?? 'gray'}>{log.result}</Badge>
                      </td>
                      <td className="px-6 py-3 text-gray-600">
                        {log.match_score != null ? `${log.match_score}%` : '—'}
                      </td>
                      <td className="px-6 py-3 text-xs text-gray-400 font-mono">{log.ip_address || '—'}</td>
                    </tr>
                  ))}
                  {fingerprintLogs.length === 0 && (
                    <tr><td colSpan={6} className="px-6 py-12 text-center text-gray-400">No fingerprint attempts logged yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
