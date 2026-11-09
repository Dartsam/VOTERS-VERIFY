// src/pages/voter/PublicResultsPage.jsx
import { useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Trophy, ShieldCheck, ArrowLeft } from 'lucide-react';
import { useApi } from '../../hooks/useApi.js';
import { electionsApi } from '../../api/elections.js';
import { PageLoader, ErrorMessage } from '../../components/ui/Spinner.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { formatDate } from '../../utils/helpers.js';

export function PublicResultsPage() {
  const { election_id } = useParams();
  const { data, loading, error, execute } = useApi(() => electionsApi.publicResults(election_id));

  useEffect(() => { execute(); }, [election_id]);

  const results = data?.data;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 p-6">
      {/* Header */}
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center gap-3 mb-8">
          <ShieldCheck size={24} className="text-blue-400" />
          <span className="text-white font-bold">VOTERS VERIFY</span>
        </div>

        {loading && <PageLoader message="Loading results…" />}
        <ErrorMessage message={error} />

        {results && !loading && (
          <div className="space-y-6 fade-in">
            <div className="text-white">
              <p className="text-blue-300 text-sm">Final Results</p>
              <h1 className="text-3xl font-bold mt-1">{results.election.title}</h1>
              <p className="text-blue-300 text-sm mt-2">
                Closed: {formatDate(results.election.ends_at)} ·{' '}
                <strong className="text-white">{results.total_votes}</strong> total votes
              </p>
            </div>

            {/* Winner */}
            {results.winner && results.total_votes > 0 && (
              <div className="bg-gradient-to-r from-yellow-500/20 to-yellow-400/10 border border-yellow-500/30 rounded-2xl p-6 text-center">
                <Trophy size={36} className="text-yellow-400 mx-auto mb-3" />
                <p className="text-yellow-300 text-sm font-medium">Winner</p>
                <p className="text-3xl font-bold text-white mt-1">{results.winner.full_name}</p>
                <p className="text-yellow-300 text-sm mt-1">
                  {results.winner.vote_count} votes · {results.winner.percentage}%
                </p>
              </div>
            )}

            {/* All candidates */}
            <Card className="overflow-hidden">
              <div className="px-6 py-4 border-b border-gray-100">
                <h2 className="font-semibold text-gray-900">All Candidates</h2>
              </div>
              <div className="divide-y divide-gray-50">
                {results.candidates.map((c, i) => (
                  <div key={c.candidate_id} className="px-6 py-5 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className={`
                          w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold
                          ${i === 0 ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-600'}
                        `}>
                          {i + 1}
                        </span>
                        <div>
                          <p className="font-semibold text-gray-900">{c.full_name}</p>
                          {c.party && <p className="text-xs text-gray-400">{c.party}</p>}
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="font-bold text-gray-900 text-lg">{c.vote_count}</p>
                        <p className="text-xs text-gray-400">{c.percentage}%</p>
                      </div>
                    </div>
                    <div className="w-full bg-gray-100 rounded-full h-2">
                      <div
                        className={`h-2 rounded-full ${i === 0 ? 'bg-blue-600' : 'bg-blue-300'}`}
                        style={{ width: `${c.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </Card>

            <div className="text-center">
              <Link to="/kiosk" className="text-blue-300 hover:text-white text-sm flex items-center justify-center gap-1">
                <ArrowLeft size={14} /> Back to Kiosk
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
