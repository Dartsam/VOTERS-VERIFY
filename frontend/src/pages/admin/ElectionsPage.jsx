// src/pages/admin/ElectionsPage.jsx
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { PlusCircle, Calendar } from 'lucide-react';
import toast from 'react-hot-toast';
import { AdminLayout } from '../../components/admin/Sidebar.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Textarea } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { StatusBadge } from '../../components/ui/Badge.jsx';
import { PageLoader, ErrorMessage } from '../../components/ui/Spinner.jsx';
import { useApi } from '../../hooks/useApi.js';
import { electionsApi } from '../../api/elections.js';
import { formatDate } from '../../utils/helpers.js';

// Helper: convert local datetime-local input value → ISO string
function toISO(localStr) {
  if (!localStr) return '';
  return new Date(localStr).toISOString();
}

// Helper: today + N hours in "datetime-local" format (YYYY-MM-DDTHH:MM)
function localDatetime(hoursFromNow = 0) {
  const d = new Date(Date.now() + hoursFromNow * 3_600_000);
  return d.toISOString().slice(0, 16);
}

export function ElectionsPage() {
  const navigate  = useNavigate();
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    title: '', description: '',
    starts_at: localDatetime(1),
    ends_at:   localDatetime(9),
  });
  const [formErrors, setFormErrors] = useState({});

  const { data, loading, error, execute } = useApi(electionsApi.list);
  const { loading: creating, execute: create } = useApi(electionsApi.create);

  useEffect(() => { execute(); }, []);

  function validate() {
    const e = {};
    if (!form.title.trim()) e.title = 'Title is required.';
    if (!form.starts_at)    e.starts_at = 'Start time is required.';
    if (!form.ends_at)      e.ends_at   = 'End time is required.';
    if (form.starts_at && form.ends_at &&
        new Date(form.ends_at) <= new Date(form.starts_at)) {
      e.ends_at = 'End time must be after start time.';
    }
    setFormErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleCreate(ev) {
    ev.preventDefault();
    if (!validate()) return;
    try {
      await create({
        title:       form.title.trim(),
        description: form.description.trim() || undefined,
        starts_at:   toISO(form.starts_at),
        ends_at:     toISO(form.ends_at),
      });
      toast.success('Election created!');
      setShowModal(false);
      setForm({ title: '', description: '', starts_at: localDatetime(1), ends_at: localDatetime(9) });
      execute(); // refresh list
    } catch (err) {
      toast.error(err.message);
    }
  }

  const elections = data?.data ?? [];

  return (
    <AdminLayout>
      <div className="fade-in space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Elections</h1>
            <p className="text-sm text-gray-500 mt-1">{elections.length} election(s) total</p>
          </div>
          <Button onClick={() => setShowModal(true)}>
            <PlusCircle size={16} /> New Election
          </Button>
        </div>

        <ErrorMessage message={error} onRetry={execute} />
        {loading && <PageLoader message="Loading elections…" />}

        {/* Elections grid */}
        {!loading && (
          <div className="grid gap-4">
            {elections.map(el => (
              <Card key={el.id} className="hover:shadow-md transition-shadow">
                <div className="p-6 flex items-start justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-3 mb-2">
                      <StatusBadge status={el.status} />
                      {el.status === 'active' && (
                        <span className="relative flex h-2 w-2">
                          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75" />
                          <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500" />
                        </span>
                      )}
                    </div>
                    <h3 className="font-semibold text-gray-900 text-lg truncate">{el.title}</h3>
                    {el.description && (
                      <p className="text-sm text-gray-500 mt-1 line-clamp-2">{el.description}</p>
                    )}
                    <div className="flex items-center gap-4 mt-3 text-xs text-gray-400">
                      <span className="flex items-center gap-1">
                        <Calendar size={12} />
                        {formatDate(el.starts_at)} → {formatDate(el.ends_at)}
                      </span>
                      <span className="font-medium text-gray-600">
                        {el.total_votes} vote(s)
                      </span>
                    </div>
                  </div>
                  <Button
                    variant="secondary" size="sm"
                    onClick={() => navigate(`/admin/elections/${el.id}`)}
                  >
                    Manage →
                  </Button>
                </div>
              </Card>
            ))}

            {elections.length === 0 && !loading && (
              <div className="text-center py-20 text-gray-400">
                <Vote size={48} className="mx-auto mb-3 opacity-30" />
                <p className="font-medium">No elections yet</p>
                <p className="text-sm mt-1">Create your first election to get started</p>
                <Button className="mt-4" onClick={() => setShowModal(true)}>
                  <PlusCircle size={16} /> Create Election
                </Button>
              </div>
            )}
          </div>
        )}

        {/* Create Election Modal */}
        <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Create New Election" size="lg">
          <form onSubmit={handleCreate} className="space-y-4">
            <Input
              label="Election Title *"
              placeholder="e.g. Student Union Presidential Election 2025"
              value={form.title}
              onChange={e => setForm(f => ({ ...f, title: e.target.value }))}
              error={formErrors.title}
              autoFocus
            />
            <Textarea
              label="Description (optional)"
              placeholder="Brief description of this election…"
              value={form.description}
              onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
            />
            <div className="grid grid-cols-2 gap-4">
              <Input
                label="Start Date & Time *"
                type="datetime-local"
                value={form.starts_at}
                onChange={e => setForm(f => ({ ...f, starts_at: e.target.value }))}
                error={formErrors.starts_at}
              />
              <Input
                label="End Date & Time *"
                type="datetime-local"
                value={form.ends_at}
                onChange={e => setForm(f => ({ ...f, ends_at: e.target.value }))}
                error={formErrors.ends_at}
              />
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" type="button" onClick={() => setShowModal(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={creating}>
                Create Election
              </Button>
            </div>
          </form>
        </Modal>
      </div>
    </AdminLayout>
  );
}
