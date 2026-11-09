// modules/admin/pages/ElectionDetailPage.jsx — Module 5: Admin Module
import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { PlusCircle, Trash2, Play, Square, ArrowLeft, BarChart3, Trophy } from 'lucide-react';
import toast from 'react-hot-toast';
import { AdminLayout } from '../components/AdminLayout.jsx';
import { Card, CardHeader, CardBody, Button, Input, Textarea, Modal, StatusBadge, PageLoader, ErrorMessage } from '../../../shared/components/ui/index.jsx';
import { useApi } from '../../../shared/hooks/useApi.js';
import { adminApi } from '../api/adminApi.js';
import { resultsApi } from '../../results/api/resultsApi.js';
import { formatDate } from '../../../shared/utils/helpers.js';

export function ElectionDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [showAddCandidate, setShowAddCandidate] = useState(false);
  const [showResults,      setShowResults]      = useState(false);
  const [candidateForm, setCandidateForm] = useState({ full_name:'', party:'', position:'', bio:'', ballot_order:'1' });
  const [formErrors, setFormErrors] = useState({});

  const { data, loading, error, execute }                     = useApi(() => adminApi.getElection(id));
  const { loading: statusLoading, execute: updateStatus }     = useApi(adminApi.updateStatus);
  const { loading: addingCand,    execute: addCandidate }     = useApi(adminApi.addCandidate);
  const { loading: removingCand,  execute: removeCandidate }  = useApi(adminApi.removeCandidate);
  const { data: resultsData, loading: resultsLoading, execute: fetchResults } = useApi(() => resultsApi.getLiveResults(id));

  useEffect(() => { execute(); }, [id]);

  const election   = data?.data;
  const candidates = election?.candidates ?? [];
  const results    = resultsData?.data;
  const isPending  = election?.status === 'pending';
  const isActive   = election?.status === 'active';
  const isClosed   = election?.status === 'closed';

  async function handleStatusChange(newStatus) {
    if (!window.confirm(`${newStatus === 'active' ? 'Open' : 'Close'} this election?`)) return;
    try {
      await updateStatus(id, newStatus);
      // Auto-generate results snapshot when closing
      if (newStatus === 'closed') await resultsApi.generateResults(id);
      toast.success(`Election ${newStatus === 'active' ? 'opened' : 'closed'}.`);
      execute();
    } catch (err) { toast.error(err.message); }
  }

  async function handleAddCandidate(ev) {
    ev.preventDefault();
    const e = {};
    if (!candidateForm.full_name.trim()) e.full_name = 'Name is required.';
    setFormErrors(e);
    if (Object.keys(e).length) return;
    try {
      await addCandidate(id, { full_name: candidateForm.full_name.trim(), party: candidateForm.party.trim()||undefined, position: candidateForm.position.trim()||undefined, bio: candidateForm.bio.trim()||undefined, ballot_order: parseInt(candidateForm.ballot_order)||1 });
      toast.success('Candidate added!');
      setShowAddCandidate(false);
      setCandidateForm({ full_name:'', party:'', position:'', bio:'', ballot_order:'1' });
      execute();
    } catch (err) { toast.error(err.message); }
  }

  async function handleRemoveCandidate(candidateId, name) {
    if (!window.confirm(`Remove "${name}"?`)) return;
    try { await removeCandidate(candidateId); toast.success('Removed.'); execute(); }
    catch (err) { toast.error(err.message); }
  }

  if (loading) return <AdminLayout><PageLoader message="Loading election…" /></AdminLayout>;

  return (
    <AdminLayout>
      <div className="fade-in space-y-6 max-w-4xl">
        <div>
          <button onClick={() => navigate('/admin/elections')} className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-4">
            <ArrowLeft size={14} />Back to Elections
          </button>
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <StatusBadge status={election?.status} />
                {isActive && <span className="relative flex h-2 w-2"><span className="animate-ping absolute h-full w-full rounded-full bg-green-400 opacity-75"/><span className="relative rounded-full h-2 w-2 bg-green-500"/></span>}
              </div>
              <h1 className="text-2xl font-bold text-gray-900">{election?.title}</h1>
              {election?.description && <p className="text-sm text-gray-500 mt-1">{election.description}</p>}
              <p className="text-xs text-gray-400 mt-2">{formatDate(election?.starts_at)} → {formatDate(election?.ends_at)}</p>
            </div>
            <div className="flex gap-2 shrink-0">
              {(isActive || isClosed) && (
                <Button variant="secondary" size="sm" onClick={() => { setShowResults(true); fetchResults(); }}>
                  <BarChart3 size={15} />Results
                </Button>
              )}
              {isPending && <Button variant="success" size="sm" loading={statusLoading} onClick={() => handleStatusChange('active')}><Play size={15} />Open Election</Button>}
              {isActive  && <Button variant="danger"  size="sm" loading={statusLoading} onClick={() => handleStatusChange('closed')}><Square size={15} />Close Election</Button>}
            </div>
          </div>
        </div>

        <ErrorMessage message={error} onRetry={execute} />

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4">
          {[{ label:'Candidates', value: candidates.length }, { label:'Total Votes', value: election?.total_votes ?? 0 }, { label:'Created By', value: election?.created_by_name ?? '—' }].map(({ label, value }) => (
            <Card key={label} className="p-4 text-center">
              <p className="text-2xl font-bold text-gray-900">{value}</p>
              <p className="text-xs text-gray-500 mt-1">{label}</p>
            </Card>
          ))}
        </div>

        {/* Candidates */}
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-gray-900">Candidates ({candidates.length})</h2>
              {isPending && <Button size="sm" onClick={() => setShowAddCandidate(true)}><PlusCircle size={15} />Add Candidate</Button>}
              {!isPending && <p className="text-xs text-gray-400">Locked — election has {election?.status}</p>}
            </div>
          </CardHeader>
          <div className="divide-y divide-gray-50">
            {candidates.map((c, i) => (
              <div key={c.id} className="px-6 py-4 flex items-center gap-4">
                <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-sm font-bold shrink-0">{c.ballot_order ?? i+1}</div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900">{c.full_name}</p>
                  <p className="text-xs text-gray-500">{[c.position, c.party].filter(Boolean).join(' · ')}</p>
                  {c.bio && <p className="text-xs text-gray-400 mt-1 line-clamp-2">{c.bio}</p>}
                </div>
                {isPending && (
                  <Button variant="ghost" size="sm" className="text-red-400 hover:text-red-600 hover:bg-red-50" onClick={() => handleRemoveCandidate(c.id, c.full_name)}><Trash2 size={15} /></Button>
                )}
              </div>
            ))}
            {candidates.length === 0 && (
              <div className="px-6 py-12 text-center text-gray-400">
                <p>No candidates added yet.</p>
                {isPending && <Button className="mt-3" size="sm" onClick={() => setShowAddCandidate(true)}>Add First Candidate</Button>}
              </div>
            )}
          </div>
        </Card>

        {/* Active kiosk link */}
        {isActive && (
          <Card className="border-blue-200 bg-blue-50 p-5">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-blue-900">Voting is LIVE</p>
                <p className="text-sm text-blue-700 mt-0.5">Direct voters to the kiosk to cast their votes</p>
              </div>
              <Button size="sm" onClick={() => window.open('/kiosk', '_blank')}>Open Kiosk →</Button>
            </div>
          </Card>
        )}

        {/* Add Candidate Modal */}
        <Modal isOpen={showAddCandidate} onClose={() => setShowAddCandidate(false)} title="Add Candidate">
          <form onSubmit={handleAddCandidate} className="space-y-4">
            <Input label="Full Name *" placeholder="e.g. Adaeze Okonkwo" value={candidateForm.full_name} onChange={e => setCandidateForm(f => ({ ...f, full_name: e.target.value }))} error={formErrors.full_name} autoFocus />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Position" placeholder="President" value={candidateForm.position} onChange={e => setCandidateForm(f => ({ ...f, position: e.target.value }))} />
              <Input label="Party / Group" placeholder="Progress Alliance" value={candidateForm.party} onChange={e => setCandidateForm(f => ({ ...f, party: e.target.value }))} />
            </div>
            <Input label="Ballot Order" type="number" min="1" value={candidateForm.ballot_order} onChange={e => setCandidateForm(f => ({ ...f, ballot_order: e.target.value }))} />
            <Textarea label="Bio (optional)" value={candidateForm.bio} onChange={e => setCandidateForm(f => ({ ...f, bio: e.target.value }))} />
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" type="button" onClick={() => setShowAddCandidate(false)}>Cancel</Button>
              <Button type="submit" loading={addingCand}>Add Candidate</Button>
            </div>
          </form>
        </Modal>

        {/* Results Modal — Module 6 */}
        <Modal isOpen={showResults} onClose={() => setShowResults(false)} title="Live Results — Module 6" size="lg">
          {resultsLoading && <PageLoader message="Loading results…" />}
          {results && !resultsLoading && (
            <div className="space-y-4">
              <p className="text-sm text-gray-500">Total votes cast: <strong>{results.total_votes}</strong></p>
              {results.candidates.map((c, i) => (
                <div key={c.candidate_id} className="space-y-1">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium flex items-center gap-2">
                      {i === 0 && results.total_votes > 0 && <Trophy size={14} className="text-yellow-500" />}
                      {c.full_name}
                      {c.party && <span className="text-xs text-gray-400">{c.party}</span>}
                    </span>
                    <span className="font-bold">{c.vote_count} ({c.percentage}%)</span>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-2.5">
                    <div className={`h-2.5 rounded-full ${i===0?'bg-blue-600':'bg-blue-300'}`} style={{ width:`${c.percentage}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Modal>
      </div>
    </AdminLayout>
  );
}
