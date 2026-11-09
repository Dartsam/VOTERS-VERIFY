// src/pages/admin/ElectionDetailPage.jsx
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { PlusCircle, Trash2, Play, Square, ArrowLeft, BarChart3 } from 'lucide-react';
import toast from 'react-hot-toast';
import { AdminLayout } from '../../components/admin/Sidebar.jsx';
import { Card, CardHeader, CardBody } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Textarea } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { StatusBadge } from '../../components/ui/Badge.jsx';
import { PageLoader, ErrorMessage } from '../../components/ui/Spinner.jsx';
import { useApi } from '../../hooks/useApi.js';
import { electionsApi } from '../../api/elections.js';
import { formatDate } from '../../utils/helpers.js';

export function ElectionDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [showAddCandidate, setShowAddCandidate] = useState(false);
  const [showResults,      setShowResults]      = useState(false);
  const [candidateForm, setCandidateForm] = useState({
    full_name: '', party: '', position: '', bio: '', ballot_order: '1',
  });
  const [formErrors, setFormErrors] = useState({});

  const { data, loading, error, execute }       = useApi(() => electionsApi.getById(id));
  const { loading: statusLoading, execute: updateStatus } = useApi(electionsApi.updateStatus);
  const { loading: addingCandidate, execute: addCandidate } = useApi(electionsApi.addCandidate);
  const { loading: removingCandidate, execute: removeCandidate } = useApi(electionsApi.removeCandidate);
  const { data: resultsData, loading: resultsLoading, execute: fetchResults } = useApi(() => electionsApi.getResults(id));

  useEffect(() => { execute(); }, [id]);

  const election   = data?.data;
  const candidates = election?.candidates ?? [];
  const results    = resultsData?.data;

  // ── Status change ─────────────────────────────────────
  async function handleStatusChange(newStatus) {
    const labels = { active: 'open', closed: 'close', pending: 'reset to pending' };
    if (!window.confirm(`Are you sure you want to ${labels[newStatus]} this election?`)) return;
    try {
      await updateStatus(id, newStatus);
      toast.success(`Election ${labels[newStatus]}d.`);
      execute();
    } catch (err) {
      toast.error(err.message);
    }
  }

  // ── Add candidate ─────────────────────────────────────
  function validateCandidate() {
    const e = {};
    if (!candidateForm.full_name.trim()) e.full_name = 'Name is required.';
    setFormErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleAddCandidate(ev) {
    ev.preventDefault();
    if (!validateCandidate()) return;
    try {
      await addCandidate(id, {
        full_name:    candidateForm.full_name.trim(),
        party:        candidateForm.party.trim()    || undefined,
        position:     candidateForm.position.trim() || undefined,
        bio:          candidateForm.bio.trim()       || undefined,
        ballot_order: parseInt(candidateForm.ballot_order) || 1,
      });
      toast.success('Candidate added!');
      setShowAddCandidate(false);
      setCandidateForm({ full_name: '', party: '', position: '', bio: '', ballot_order: '1' });
      execute();
    } catch (err) {
      toast.error(err.message);
    }
  }

  // ── Remove candidate ──────────────────────────────────
  async function handleRemoveCandidate(candidateId, name) {
    if (!window.confirm(`Remove "${name}" from this election?`)) return;
    try {
      await removeCandidate(candidateId);
      toast.success('Candidate removed.');
      execute();
    } catch (err) {
      toast.error(err.message);
    }
  }

  // ── Live results ──────────────────────────────────────
  async function handleViewResults() {
    setShowResults(true);
    await fetchResults();
  }

  if (loading) return <AdminLayout><PageLoader message="Loading election…" /></AdminLayout>;
  if (!election && !loading) return (
    <AdminLayout>
      <div className="text-center py-20 text-gray-400">Election not found.</div>
    </AdminLayout>
  );

  const isPending = election?.status === 'pending';
  const isActive  = election?.status === 'active';
  const isClosed  = election?.status === 'closed';

  return (
    <AdminLayout>
      <div className="fade-in space-y-6 max-w-4xl">
        {/* Back + header */}
        <div>
          <button
            onClick={() => navigate('/admin/elections')}
            className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-4"
          >
            <ArrowLeft size={14} /> Back to Elections
          </button>

          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <StatusBadge status={election?.status} />
                {isActive && (
                  <span className="relative flex h-2 w-2">
                    <span className="animate-ping absolute h-full w-full rounded-full bg-green-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                  </span>
                )}
              </div>
              <h1 className="text-2xl font-bold text-gray-900">{election?.title}</h1>
              {election?.description && (
                <p className="text-sm text-gray-500 mt-1">{election.description}</p>
              )}
              <p className="text-xs text-gray-400 mt-2">
                {formatDate(election?.starts_at)} → {formatDate(election?.ends_at)}
              </p>
            </div>

            {/* Action buttons */}
            <div className="flex gap-2 shrink-0">
              {(isActive || isClosed) && (
                <Button variant="secondary" size="sm" onClick={handleViewResults}>
                  <BarChart3 size={15} /> Results
                </Button>
              )}
              {isPending && (
                <Button
                  variant="success" size="sm"
                  loading={statusLoading}
                  onClick={() => handleStatusChange('active')}
                >
                  <Play size={15} /> Open Election
                </Button>
              )}
              {isActive && (
                <Button
                  variant="danger" size="sm"
                  loading={statusLoading}
                  onClick={() => handleStatusChange('closed')}
                >
                  <Square size={15} /> Close Election
                </Button>
              )}
            </div>
          </div>
        </div>

        <ErrorMessage message={error} onRetry={execute} />

        {/* Stats row */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Candidates', value: candidates.length },
            { label: 'Total Votes', value: election?.total_votes ?? 0 },
            { label: 'Created By', value: election?.created_by_name ?? '—' },
          ].map(({ label, value }) => (
            <Card key={label} className="p-4 text-center">
              <p className="text-2xl font-bold text-gray-900">{value}</p>
              <p className="text-xs text-gray-500 mt-1">{label}</p>
            </Card>
          ))}
        </div>

        {/* Candidates section */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">
                Candidates ({candidates.length})
              </h2>
              {isPending && (
                <Button size="sm" onClick={() => setShowAddCandidate(true)}>
                  <PlusCircle size={15} /> Add Candidate
                </Button>
              )}
              {!isPending && (
                <p className="text-xs text-gray-400">
                  Candidates cannot be changed once election is {election?.status}
                </p>
              )}
            </div>
          </CardHeader>

          <div className="divide-y divide-gray-50">
            {candidates.map((c, i) => (
              <div key={c.id} className="px-6 py-4 flex items-center gap-4">
                {/* Ballot number */}
                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-sm font-bold shrink-0">
                  {c.ballot_order ?? i + 1}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900">{c.full_name}</p>
                  <p className="text-xs text-gray-500">
                    {[c.position, c.party].filter(Boolean).join(' · ')}
                  </p>
                  {c.bio && (
                    <p className="text-xs text-gray-400 mt-1 line-clamp-2">{c.bio}</p>
                  )}
                </div>
                {isPending && (
                  <Button
                    variant="ghost" size="sm"
                    className="text-red-400 hover:text-red-600 hover:bg-red-50"
                    onClick={() => handleRemoveCandidate(c.id, c.full_name)}
                  >
                    <Trash2 size={15} />
                  </Button>
                )}
              </div>
            ))}

            {candidates.length === 0 && (
              <div className="px-6 py-12 text-center text-gray-400">
                <p>No candidates added yet.</p>
                {isPending && (
                  <Button className="mt-3" size="sm" onClick={() => setShowAddCandidate(true)}>
                    Add First Candidate
                  </Button>
                )}
              </div>
            )}
          </div>
        </Card>

        {/* Kiosk link (shown when active) */}
        {isActive && (
          <Card className="border-blue-200 bg-blue-50 p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-blue-900">Voting is now LIVE</p>
                <p className="text-sm text-blue-700 mt-0.5">
                  Direct voters to the kiosk to cast their votes
                </p>
              </div>
              <Button
                variant="primary" size="sm"
                onClick={() => window.open('/kiosk', '_blank')}
              >
                Open Kiosk →
              </Button>
            </div>
          </Card>
        )}

        {/* Add Candidate Modal */}
        <Modal
          isOpen={showAddCandidate}
          onClose={() => setShowAddCandidate(false)}
          title="Add Candidate"
          size="md"
        >
          <form onSubmit={handleAddCandidate} className="space-y-4">
            <Input
              label="Full Name *"
              placeholder="e.g. Adaeze Okonkwo"
              value={candidateForm.full_name}
              onChange={e => setCandidateForm(f => ({ ...f, full_name: e.target.value }))}
              error={formErrors.full_name}
              autoFocus
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                label="Position / Role"
                placeholder="e.g. President"
                value={candidateForm.position}
                onChange={e => setCandidateForm(f => ({ ...f, position: e.target.value }))}
              />
              <Input
                label="Party / Group"
                placeholder="e.g. Progress Alliance"
                value={candidateForm.party}
                onChange={e => setCandidateForm(f => ({ ...f, party: e.target.value }))}
              />
            </div>
            <Input
              label="Ballot Order"
              type="number" min="1"
              value={candidateForm.ballot_order}
              onChange={e => setCandidateForm(f => ({ ...f, ballot_order: e.target.value }))}
            />
            <Textarea
              label="Bio (optional)"
              placeholder="Brief candidate biography…"
              value={candidateForm.bio}
              onChange={e => setCandidateForm(f => ({ ...f, bio: e.target.value }))}
            />
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" type="button" onClick={() => setShowAddCandidate(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={addingCandidate}>
                Add Candidate
              </Button>
            </div>
          </form>
        </Modal>

        {/* Results Modal */}
        <Modal
          isOpen={showResults}
          onClose={() => setShowResults(false)}
          title="Live Results"
          size="lg"
        >
          {resultsLoading && <PageLoader message="Loading results…" />}
          {results && !resultsLoading && (
            <div className="space-y-4">
              <p className="text-sm text-gray-500">
                Total votes cast: <strong>{results.total_votes}</strong>
              </p>
              <div className="space-y-3">
                {results.candidates.map((c, i) => (
                  <div key={c.candidate_id} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium flex items-center gap-2">
                        {i === 0 && results.total_votes > 0 && (
                          <span className="text-yellow-500">👑</span>
                        )}
                        {c.full_name}
                        <span className="text-xs text-gray-400">{c.party}</span>
                      </span>
                      <span className="font-bold text-gray-900">
                        {c.vote_count} ({c.percentage}%)
                      </span>
                    </div>
                    {/* Progress bar */}
                    <div className="w-full bg-gray-100 rounded-full h-2.5">
                      <div
                        className={`h-2.5 rounded-full transition-all duration-700
                          ${i === 0 ? 'bg-blue-600' : 'bg-blue-300'}`}
                        style={{ width: `${c.percentage}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </Modal>
      </div>
    </AdminLayout>
  );
}
