// src/pages/admin/VotersPage.jsx
import { useEffect, useState } from 'react';
import { UserPlus, Trash2, Fingerprint, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { AdminLayout } from '../../components/admin/Sidebar.jsx';
import { Card, CardHeader } from '../../components/ui/Card.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Modal } from '../../components/ui/Modal.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { PageLoader, ErrorMessage } from '../../components/ui/Spinner.jsx';
import { FingerprintScanner, ManualTemplateInput } from '../../components/voter/FingerprintScanner.jsx';
import { useApi } from '../../hooks/useApi.js';
import { votersApi } from '../../api/voters.js';
import { formatDate } from '../../utils/helpers.js';

// Registration steps
const STEP = { DETAILS: 'details', FINGERPRINT: 'fingerprint', DONE: 'done' };

export function VotersPage() {
  const [showModal, setShowModal]   = useState(false);
  const [step,      setStep]        = useState(STEP.DETAILS);
  const [fpTemplate, setFpTemplate] = useState(null);
  const [form, setForm] = useState({
    voter_id: '', full_name: '', email: '', phone: '',
  });
  const [formErrors, setFormErrors] = useState({});
  // Toggle for dev mode (when no scanner available)
  const [devMode, setDevMode] = useState(false);

  const { data, loading, error, execute }           = useApi(votersApi.list);
  const { loading: registering, execute: register } = useApi(votersApi.register);
  const { loading: removing,    execute: remove }   = useApi(votersApi.remove);

  useEffect(() => { execute(); }, []);

  function resetModal() {
    setShowModal(false);
    setStep(STEP.DETAILS);
    setFpTemplate(null);
    setForm({ voter_id: '', full_name: '', email: '', phone: '' });
    setFormErrors({});
  }

  function validateDetails() {
    const e = {};
    if (!form.voter_id.trim())  e.voter_id  = 'Voter ID is required.';
    if (!form.full_name.trim()) e.full_name = 'Full name is required.';
    setFormErrors(e);
    return Object.keys(e).length === 0;
  }

  function handleNextStep(ev) {
    ev.preventDefault();
    if (validateDetails()) setStep(STEP.FINGERPRINT);
  }

  function handleFingerprintCaptured(template) {
    setFpTemplate(template);
  }

  async function handleSubmit() {
    if (!fpTemplate) {
      toast.error('Please scan the voter\'s fingerprint first.');
      return;
    }
    try {
      await register({
        voter_id:             form.voter_id.trim(),
        full_name:            form.full_name.trim(),
        email:                form.email.trim()   || undefined,
        phone:                form.phone.trim()   || undefined,
        fingerprint_template: fpTemplate,
      });
      toast.success(`Voter "${form.full_name}" registered successfully!`);
      setStep(STEP.DONE);
      execute(); // refresh list
    } catch (err) {
      toast.error(err.message);
    }
  }

  async function handleRemove(id, name) {
    if (!window.confirm(`Deactivate voter "${name}"? This cannot be undone.`)) return;
    try {
      await remove(id);
      toast.success('Voter deactivated.');
      execute();
    } catch (err) {
      toast.error(err.message);
    }
  }

  const voters = data?.data ?? [];
  const total  = data?.meta?.total ?? 0;

  return (
    <AdminLayout>
      <div className="fade-in space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Voters</h1>
            <p className="text-sm text-gray-500 mt-1">{total} registered voter(s)</p>
          </div>
          <Button onClick={() => { resetModal(); setShowModal(true); }}>
            <UserPlus size={16} /> Register Voter
          </Button>
        </div>

        <ErrorMessage message={error} onRetry={execute} />
        {loading && <PageLoader message="Loading voters…" />}

        {/* Voters table */}
        {!loading && (
          <Card>
            <CardHeader>
              <h2 className="font-semibold text-gray-900">Registered Voters</h2>
            </CardHeader>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-100">
                    {['Voter ID', 'Full Name', 'Email', 'Phone', 'Status', 'Registered', ''].map(h => (
                      <th key={h} className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase tracking-wide">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-50">
                  {voters.map(v => (
                    <tr key={v.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-3 font-mono text-sm font-medium text-gray-900">{v.voter_id}</td>
                      <td className="px-6 py-3 font-medium text-gray-900">{v.full_name}</td>
                      <td className="px-6 py-3 text-gray-500">{v.email || '—'}</td>
                      <td className="px-6 py-3 text-gray-500">{v.phone || '—'}</td>
                      <td className="px-6 py-3">
                        <Badge variant={v.is_active ? 'green' : 'gray'}>
                          {v.is_active ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-6 py-3 text-gray-400 text-xs">{formatDate(v.created_at)}</td>
                      <td className="px-6 py-3 text-right">
                        {v.is_active && (
                          <Button
                            variant="ghost" size="sm"
                            className="text-red-400 hover:text-red-600 hover:bg-red-50"
                            onClick={() => handleRemove(v.id, v.full_name)}
                          >
                            <Trash2 size={15} />
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {voters.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-6 py-12 text-center text-gray-400">
                        No voters registered yet. Click "Register Voter" to add one.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {/* Register Voter Modal — multi-step */}
        <Modal
          isOpen={showModal}
          onClose={resetModal}
          title="Register New Voter"
          size="md"
        >
          {/* Step indicators */}
          <div className="flex items-center gap-2 mb-6">
            {[
              { key: STEP.DETAILS,     label: '1. Details'     },
              { key: STEP.FINGERPRINT, label: '2. Fingerprint' },
              { key: STEP.DONE,        label: '3. Done'        },
            ].map(({ key, label }, i, arr) => (
              <div key={key} className="flex items-center gap-2 flex-1">
                <div className={`
                  flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold
                  ${step === key       ? 'bg-blue-600 text-white' :
                    step === STEP.DONE || (step === STEP.FINGERPRINT && i === 0)
                                        ? 'bg-green-500 text-white'
                                        : 'bg-gray-200 text-gray-500'}
                `}>
                  {(step === STEP.DONE || (step === STEP.FINGERPRINT && i === 0)) && i < 2
                    ? '✓' : i + 1}
                </div>
                <span className="text-xs text-gray-500 hidden sm:inline">{label}</span>
                {i < arr.length - 1 && <div className="flex-1 h-px bg-gray-200" />}
              </div>
            ))}
          </div>

          {/* Step 1: Personal details */}
          {step === STEP.DETAILS && (
            <form onSubmit={handleNextStep} className="space-y-4">
              <Input
                label="Voter ID (Matric / Staff No.) *"
                placeholder="e.g. MAT/2021/001"
                value={form.voter_id}
                onChange={e => setForm(f => ({ ...f, voter_id: e.target.value }))}
                error={formErrors.voter_id}
                autoFocus
              />
              <Input
                label="Full Name *"
                placeholder="e.g. Chioma Adeleke"
                value={form.full_name}
                onChange={e => setForm(f => ({ ...f, full_name: e.target.value }))}
                error={formErrors.full_name}
              />
              <Input
                label="Email (optional)"
                type="email"
                placeholder="voter@university.edu.ng"
                value={form.email}
                onChange={e => setForm(f => ({ ...f, email: e.target.value }))}
              />
              <Input
                label="Phone (optional)"
                type="tel"
                placeholder="08012345678"
                value={form.phone}
                onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
              />
              <div className="flex justify-end gap-3 pt-2">
                <Button variant="secondary" type="button" onClick={resetModal}>Cancel</Button>
                <Button type="submit">Next: Scan Fingerprint →</Button>
              </div>
            </form>
          )}

          {/* Step 2: Fingerprint capture */}
          {step === STEP.FINGERPRINT && (
            <div className="space-y-4">
              <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-sm text-blue-800">
                <p className="font-medium">Enrolling: {form.full_name}</p>
                <p className="text-xs mt-0.5">ID: {form.voter_id}</p>
              </div>

              {/* Dev mode toggle */}
              <div className="flex items-center justify-end gap-2">
                <span className="text-xs text-gray-400">No scanner? Use dev mode</span>
                <button
                  type="button"
                  onClick={() => setDevMode(v => !v)}
                  className={`relative w-10 h-5 rounded-full transition-colors
                    ${devMode ? 'bg-yellow-400' : 'bg-gray-300'}`}
                >
                  <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform
                    ${devMode ? 'translate-x-5' : 'translate-x-0.5'}`} />
                </button>
              </div>

              {devMode
                ? <ManualTemplateInput onCapture={handleFingerprintCaptured} />
                : <FingerprintScanner
                    label="Ask the voter to place their finger on the scanner"
                    onCapture={handleFingerprintCaptured}
                  />
              }

              {fpTemplate && (
                <div className="bg-green-50 border border-green-200 rounded-lg px-4 py-3 flex items-center gap-2 text-sm text-green-800">
                  <CheckCircle size={16} className="text-green-600 shrink-0" />
                  Fingerprint captured — ready to register
                </div>
              )}

              <div className="flex justify-between gap-3 pt-2">
                <Button variant="secondary" onClick={() => setStep(STEP.DETAILS)}>
                  ← Back
                </Button>
                <Button
                  onClick={handleSubmit}
                  loading={registering}
                  disabled={!fpTemplate}
                >
                  Register Voter
                </Button>
              </div>
            </div>
          )}

          {/* Step 3: Done */}
          {step === STEP.DONE && (
            <div className="text-center py-6 space-y-4">
              <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto">
                <CheckCircle size={36} className="text-green-600" />
              </div>
              <div>
                <p className="font-semibold text-gray-900 text-lg">Voter Registered!</p>
                <p className="text-sm text-gray-500 mt-1">
                  <strong>{form.full_name}</strong> ({form.voter_id}) has been successfully enrolled.
                </p>
              </div>
              <div className="flex justify-center gap-3">
                <Button variant="secondary" onClick={resetModal}>Close</Button>
                <Button onClick={() => {
                  setStep(STEP.DETAILS);
                  setFpTemplate(null);
                  setForm({ voter_id: '', full_name: '', email: '', phone: '' });
                }}>
                  Register Another
                </Button>
              </div>
            </div>
          )}
        </Modal>
      </div>
    </AdminLayout>
  );
}
