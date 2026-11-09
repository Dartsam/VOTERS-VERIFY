// src/pages/admin/ResultsPage.jsx
import { useEffect, useState } from 'react';
import { BarChart3, Trophy, Users } from 'lucide-react';
import { AdminLayout } from '../../components/admin/Sidebar.jsx';
import { Card, CardHeader, CardBody } from '../../components/ui/Card.jsx';
import { Select } from '../../components/ui/Input.jsx';
import { StatusBadge } from '../../components/ui/Badge.jsx';
import { PageLoader, ErrorMessage } from '../../components/ui/Spinner.jsx';
import { useApi } from '../../hooks/useApi.js';
import { electionsApi } from '../../api/elections.js';

export function ResultsPage() {
  const [selectedId, setSelectedId] = useState('');

  const { data: listData, loading: listLoading, execute: fetchList } = useApi(electionsApi.list);
  const { data: resultsData, loading: resultsLoading, error: resultsError, execute: fetchResults } = useApi(
    () => electionsApi.getResults(selectedId)
  );

  useEffect(() => { fetchList(); }, []);

  useEffect(() => {
    if (selectedId) fetchResults();
  }, [selectedId]);

  const elections = listData?.data ?? [];
  const results   = resultsData?.data;

  return (
    <AdminLayout>
      <div className="fade-in space-y-6 max-w-3xl">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Results</h1>
          <p className="text-sm text-gray-500 mt-1">View live and final election results</p>
        </div>

        {/* Election selector */}
        <Card className="p-5">
          <Select
            label="Select Election"
            value={selectedId}
            onChange={e => setSelectedId(e.target.value)}
          >
            <option value="">— Choose an election —</option>
            {elections.map(el => (
              <option key={el.id} value={el.id}>
                {el.title} ({el.status})
              </option>
            ))}
          </Select>
        </Card>

        {resultsLoading && <PageLoader message="Loading results…" />}
        <ErrorMessage message={resultsError} onRetry={fetchResults} />

        {results && !resultsLoading && (
          <div className="space-y-6">
            {/* Summary */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="font-semibold text-gray-900">{results.election.title}</h2>
                    <div className="flex items-center gap-3 mt-1">
                      <StatusBadge status={results.election.status} />
                      {results.is_live && (
                        <span className="text-xs text-green-600 font-medium flex items-center gap-1">
                          <span className="relative flex h-2 w-2">
                            <span className="animate-ping absolute h-full w-full rounded-full bg-green-400 opacity-75" />
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                          </span>
                          Live
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-2xl font-bold text-gray-900">{results.total_votes}</p>
                    <p className="text-xs text-gray-500">total votes</p>
                  </div>
                </div>
              </CardHeader>

              <CardBody className="space-y-5">
                {results.candidates.map((c, i) => (
                  <div key={c.candidate_id} className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {i === 0 && results.total_votes > 0 && (
                          <Trophy size={16} className="text-yellow-500" />
                        )}
                        <div>
                          <p className="font-medium text-gray-900 text-sm">{c.full_name}</p>
                          {c.party && (
                            <p className="text-xs text-gray-400">{c.party}</p>
                          )}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-gray-900">{c.vote_count}</p>
                        <p className="text-xs text-gray-500">{c.percentage}%</p>
                      </div>
                    </div>
                    {/* Bar */}
                    <div className="w-full bg-gray-100 rounded-full h-3">
                      <div
                        className={`h-3 rounded-full transition-all duration-1000
                          ${i === 0 ? 'bg-blue-600' :
                            i === 1 ? 'bg-blue-400' : 'bg-blue-200'}`}
                        style={{ width: `${c.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}

                {results.candidates.length === 0 && (
                  <p className="text-center text-gray-400 py-6">No candidates in this election.</p>
                )}
              </CardBody>
            </Card>

            {/* Winner card */}
            {results.winner && results.total_votes > 0 && (
              <Card className="border-yellow-200 bg-yellow-50 p-6 text-center">
                <Trophy size={32} className="text-yellow-500 mx-auto mb-3" />
                <p className="text-sm text-yellow-700 font-medium">
                  {results.election.status === 'closed' ? 'Winner' : 'Currently Leading'}
                </p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{results.winner.full_name}</p>
                <p className="text-sm text-gray-600 mt-1">
                  {results.winner.vote_count} votes · {results.winner.percentage}%
                </p>
              </Card>
            )}
          </div>
        )}

        {!selectedId && !resultsLoading && (
          <div className="text-center py-20 text-gray-400">
            <BarChart3 size={48} className="mx-auto mb-3 opacity-30" />
            <p>Select an election above to view results</p>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
