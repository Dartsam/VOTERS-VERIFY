// modules/registration/components/RegistrationPage.jsx
// Module 1: Registration Module — personal details + biometric enrolment
import { useEffect, useState } from 'react';
import { UserPlus, Trash2, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Input, Select, Modal, Card, CardHeader, Badge, PageLoader, ErrorMessage } from '../../../shared/components/ui/index.jsx';
import { FingerprintScanner, DevFingerprintInput } from '../../biometric/components/FingerprintScanner.jsx';
import { registrationApi } from '../api/registrationApi.js';
import { useApi } from '../../../shared/hooks/useApi.js';
import { formatDate } from '../../../shared/utils/helpers.js';

const STEP = { DETAILS:'details', BIOMETRIC:'biometric', DONE:'done' };

export function RegistrationPage() {
  const [showModal,   setShowModal]   = useState(false);
  const [step,        setStep]        = useState(STEP.DETAILS);
  const [fpTemplate,  setFpTemplate]  = useState(null);
  const [devMode,     setDevMode]     = useState(false);
  const [form, setForm] = useState({ voter_id:'', full_name:'', email:'', phone:'', date_of_birth:'', gender:'', address:'' });
  const [formErrors, setFormErrors]   = useState({});

  const { data, loading, error, execute }           = useApi(registrationApi.listVoters);
  const { loading: registering, execute: register } = useApi(registrationApi.register);
  const { loading: removing,    execute: remove }   = useApi(registrationApi.removeVoter);

  useEffect(() => { execute(); }, []);

  function resetModal() {
    setShowModal(false); setStep(STEP.DETAILS); setFpTemplate(null);
    setForm({ voter_id:'', full_name:'', email:'', phone:'', date_of_birth:'', gender:'', address:'' });
    setFormErrors({});
  }

  function validate() {
    const e = {};
    if (!form.voter_id.trim())  e.voter_id  = 'Voter ID is required.';
    if (!form.full_name.trim()) e.full_name = 'Full name is required.';
    setFormErrors(e);
    return Object.keys(e).length === 0;
  }

  async function handleSubmit() {
    if (!fpTemplate) { toast.error('Please capture fingerprint first.'); return; }
    try {
      await register({ ...form, email: form.email||undefined, phone: form.phone||undefined, date_of_birth: form.date_of_birth||undefined, gender: form.gender||undefined, address: form.address||undefined, fingerprint_template: fpTemplate });
      toast.success(`${form.full_name} registered successfully!`);
      setStep(STEP.DONE);
      execute();
    } catch (err) { toast.error(err.message); }
  }

  async function handleRemove(id, name) {
    if (!window.confirm(`Deactivate voter "${name}"?`)) return;
    try { await remove(id); toast.success('Voter deactivated.'); execute(); }
    catch (err) { toast.error(err.message); }
  }

  const voters = data?.data ?? [];

  return (
    <div className="fade-in space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Registration Module</h1>
          <p className="text-sm text-gray-500 mt-1">Capture personal details and biometric data for voter enrolment</p>
        </div>
        <Button onClick={() => { resetModal(); setShowModal(true); }}><UserPlus size={16} />Register Voter</Button>
      </div>

      <ErrorMessage message={error} onRetry={execute} />
      {loading && <PageLoader message="Loading voters…" />}

      {!loading && (
        <Card>
          <CardHeader><h2 className="font-semibold text-gray-900">Registered Voters ({data?.meta?.total ?? 0})</h2></CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100">
                  {['Voter ID','Full Name','Gender','Phone','Email','Status','Registered',''].map(h => (
                    <th key={h} className="text-left px-6 py-3 text-xs font-medium text-gray-500 uppercase">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {voters.map(v => (
                  <tr key={v.id} className="hover:bg-gray-50">
                    <td className="px-6 py-3 font-mono text-xs font-medium text-gray-900">{v.voter_id}</td>
                    <td className="px-6 py-3 font-medium text-gray-900">{v.full_name}</td>
                    <td className="px-6 py-3 text-gray-500 capitalize">{v.gender||'—'}</td>
                    <td className="px-6 py-3 text-gray-500">{v.phone||'—'}</td>
                    <td className="px-6 py-3 text-gray-500">{v.email||'—'}</td>
                    <td className="px-6 py-3"><Badge variant={v.is_active?'green':'gray'}>{v.is_active?'Active':'Inactive'}</Badge></td>
                    <td className="px-6 py-3 text-gray-400 text-xs">{formatDate(v.created_at)}</td>
                    <td className="px-6 py-3 text-right">
                      {v.is_active && (
                        <Button variant="ghost" size="sm" className="text-red-400 hover:text-red-600 hover:bg-red-50" onClick={() => handleRemove(v.id, v.full_name)}><Trash2 size={15} /></Button>
                      )}
                    </td>
                  </tr>
                ))}
                {voters.length === 0 && <tr><td colSpan={8} className="px-6 py-12 text-center text-gray-400">No voters registered yet.</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Multi-step registration modal */}
      <Modal isOpen={showModal} onClose={resetModal} title="Register New Voter" size="lg">
        {/* Step indicators */}
        <div className="flex items-center gap-2 mb-6">
          {[{k:STEP.DETAILS,l:'1. Personal Details'},{k:STEP.BIOMETRIC,l:'2. Biometric Capture'},{k:STEP.DONE,l:'3. Complete'}].map(({k,l},i,arr) => (
            <div key={k} className="flex items-center gap-2 flex-1">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${step===k?'bg-blue-600 text-white':(step===STEP.DONE||(step===STEP.BIOMETRIC&&i===0))?'bg-green-500 text-white':'bg-gray-200 text-gray-500'}`}>
                {(step===STEP.DONE||(step===STEP.BIOMETRIC&&i===0))&&i<2?'✓':i+1}
              </div>
              <span className="text-xs text-gray-500 hidden sm:inline">{l}</span>
              {i<arr.length-1 && <div className="flex-1 h-px bg-gray-200"/>}
            </div>
          ))}
        </div>

        {/* Step 1: Personal details (full personal info capture) */}
        {step === STEP.DETAILS && (
          <form onSubmit={e=>{e.preventDefault();validate()&&setStep(STEP.BIOMETRIC);}} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <Input label="Voter ID *" placeholder="MAT/2021/001" value={form.voter_id} onChange={e=>setForm(f=>({...f,voter_id:e.target.value}))} error={formErrors.voter_id} autoFocus />
              <Input label="Full Name *" placeholder="Chioma Adeleke" value={form.full_name} onChange={e=>setForm(f=>({...f,full_name:e.target.value}))} error={formErrors.full_name} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input label="Email" type="email" placeholder="voter@university.edu.ng" value={form.email} onChange={e=>setForm(f=>({...f,email:e.target.value}))} />
              <Input label="Phone" type="tel" placeholder="08012345678" value={form.phone} onChange={e=>setForm(f=>({...f,phone:e.target.value}))} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Input label="Date of Birth" type="date" value={form.date_of_birth} onChange={e=>setForm(f=>({...f,date_of_birth:e.target.value}))} />
              <Select label="Gender" value={form.gender} onChange={e=>setForm(f=>({...f,gender:e.target.value}))}>
                <option value="">— Select —</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </Select>
            </div>
            <Input label="Address" placeholder="Street, City, State" value={form.address} onChange={e=>setForm(f=>({...f,address:e.target.value}))} />
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="secondary" type="button" onClick={resetModal}>Cancel</Button>
              <Button type="submit">Next: Capture Fingerprint →</Button>
            </div>
          </form>
        )}

        {/* Step 2: Biometric capture */}
        {step === STEP.BIOMETRIC && (
          <div className="space-y-4">
            <div className="bg-blue-50 border border-blue-200 rounded-lg px-4 py-3 text-sm text-blue-800">
              <p className="font-medium">Enrolling: {form.full_name}</p>
              <p className="text-xs mt-0.5">ID: {form.voter_id} · Ask the voter to place their finger on the scanner</p>
            </div>
            <div className="flex justify-end items-center gap-2">
              <span className="text-xs text-gray-400">No scanner?</span>
              <button type="button" onClick={()=>setDevMode(v=>!v)} className={`relative w-10 h-5 rounded-full transition-colors ${devMode?'bg-yellow-400':'bg-gray-300'}`}>
                <span className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${devMode?'translate-x-5':'translate-x-0.5'}`}/>
              </button>
              <span className="text-xs text-gray-400">Dev mode</span>
            </div>
            {devMode
              ? <DevFingerprintInput onCapture={setFpTemplate} />
              : <FingerprintScanner label="Ask voter to place finger on scanner" onCapture={setFpTemplate} />
            }
            {fpTemplate && (
              <div className="bg-green-50 border border-green-200 rounded-lg px-4 py-3 flex items-center gap-2 text-sm text-green-800">
                <CheckCircle size={16} className="text-green-600 shrink-0"/>Fingerprint captured — ready to register
              </div>
            )}
            <div className="flex justify-between gap-3 pt-2">
              <Button variant="secondary" onClick={()=>setStep(STEP.DETAILS)}>← Back</Button>
              <Button onClick={handleSubmit} loading={registering} disabled={!fpTemplate}>Register Voter</Button>
            </div>
          </div>
        )}

        {/* Step 3: Done */}
        {step === STEP.DONE && (
          <div className="text-center py-6 space-y-4">
            <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto"><CheckCircle size={36} className="text-green-600"/></div>
            <div>
              <p className="font-semibold text-gray-900 text-lg">Voter Registered!</p>
              <p className="text-sm text-gray-500 mt-1"><strong>{form.full_name}</strong> ({form.voter_id}) enrolled successfully.</p>
            </div>
            <div className="flex justify-center gap-3">
              <Button variant="secondary" onClick={resetModal}>Close</Button>
              <Button onClick={()=>{setStep(STEP.DETAILS);setFpTemplate(null);setForm({voter_id:'',full_name:'',email:'',phone:'',date_of_birth:'',gender:'',address:''});}}>Register Another</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
