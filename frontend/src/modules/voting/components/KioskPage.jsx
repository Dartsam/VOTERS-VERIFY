// modules/voting/components/KioskPage.jsx
// Voter-facing screen — combines Module 2 (Biometric) + Module 3 (Voting)
// Flow: Voter ID → Fingerprint Scan → Ballot → Confirm → Receipt
import { useState } from 'react';
import { ShieldCheck, ChevronRight, ArrowLeft, AlertTriangle, CheckCircle2, Clock, Vote } from 'lucide-react';
import toast from 'react-hot-toast';
import { Button, Input, Card, PageLoader } from '../../../shared/components/ui/index.jsx';
import { FingerprintScanner, DevFingerprintInput } from '../../biometric/components/FingerprintScanner.jsx';
import { biometricApi } from '../../biometric/api/biometricApi.js';
import { votingApi } from '../api/votingApi.js';
import { formatDate } from '../../../shared/utils/helpers.js';

const STEP = { VOTER_ID:'voter_id', FINGERPRINT:'fingerprint', BALLOT:'ballot', CONFIRM:'confirm', VOTED:'voted', ERROR:'error' };

function Countdown({ expiresAt }) {
  const [secs, setSecs] = useState(() => Math.max(0, Math.floor((new Date(expiresAt) - Date.now()) / 1000)));
  const m = Math.floor(secs / 60), s = secs % 60;
  return <span className={secs < 60 ? 'text-red-400 font-bold' : 'text-blue-300'}>{m}:{String(s).padStart(2,'0')}</span>;
}

export function KioskPage() {
  const [step,        setStep]       = useState(STEP.VOTER_ID);
  const [voterId,     setVoterId]    = useState('');
  const [voterIdErr,  setVoterIdErr] = useState('');
  const [sessionData, setSessionData] = useState(null);
  const [sessionToken, setSessionToken] = useState(null);
  const [election,    setElection]   = useState(null);
  const [candidates,  setCandidates] = useState([]);
  const [selected,    setSelected]   = useState(null);
  const [verifying,   setVerifying]  = useState(false);
  const [casting,     setCasting]    = useState(false);
  const [receipt,     setReceipt]    = useState(null);
  const [devMode,     setDevMode]    = useState(false);

  function handleVoterIdSubmit(ev) {
    ev.preventDefault();
    if (!voterId.trim()) { setVoterIdErr('Please enter your Voter ID.'); return; }
    setVoterIdErr('');
    setStep(STEP.FINGERPRINT);
  }

  // Module 2: Biometric verification
  async function handleFingerprintCaptured(template) {
    setVerifying(true);
    try {
      const res = await biometricApi.verifyFingerprint({ voter_id: voterId.trim(), scanned_template: template });
      const { session_token, voter_name, election_id } = res.data;
      setSessionToken(session_token);
      setSessionData({ voter_name, election_id, expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString() });

      // Module 3: Load ballot
      const ballotRes = await votingApi.getBallot(election_id);
      setElection(ballotRes.data.election);
      setCandidates(ballotRes.data.candidates);
      toast.success(`Welcome, ${voter_name}!`);
      setStep(STEP.BALLOT);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setVerifying(false);
    }
  }

  // Module 3: Cast vote
  async function handleCastVote() {
    setCasting(true);
    try {
      const res = await votingApi.castVote(sessionToken, selected.id);
      setReceipt({ vote_id: res.data.vote_id, cast_at: res.data.cast_at, voter_name: sessionData.voter_name, candidate: selected.full_name, election: election.title });
      setStep(STEP.VOTED);
    } catch (err) {
      toast.error(err.message);
      if (err.status === 409) setStep(STEP.ERROR);
      if (err.status === 401) { toast.error('Session expired. Please re-verify.'); setStep(STEP.FINGERPRINT); }
    } finally {
      setCasting(false);
    }
  }

  function reset() {
    setStep(STEP.VOTER_ID); setVoterId(''); setSessionToken(null); setSessionData(null);
    setSelected(null); setCandidates([]); setElection(null); setReceipt(null);
  }

  const steps = [{ k:STEP.VOTER_ID,l:'Verify ID'},{k:STEP.FINGERPRINT,l:'Scan Finger'},{k:STEP.BALLOT,l:'Vote'},{k:STEP.CONFIRM,l:'Confirm'}];
  const stepIdx = steps.findIndex(s => s.k === step);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <ShieldCheck size={24} className="text-blue-400" />
          <div>
            <p className="text-white font-bold text-sm">VOTERS VERIFY</p>
            <p className="text-blue-300 text-xs">Secure Biometric Voting Kiosk</p>
          </div>
        </div>
        {sessionData && step !== STEP.VOTED && (
          <div className="text-right">
            <p className="text-white text-sm font-medium">{sessionData.voter_name}</p>
            <p className="text-xs text-blue-300 flex items-center gap-1 justify-end">
              <Clock size={11} />Session: <Countdown expiresAt={sessionData.expires_at} />
            </p>
          </div>
        )}
      </header>

      {/* Progress bar */}
      {stepIdx >= 0 && (
        <div className="px-6 pt-4">
          <div className="max-w-lg mx-auto flex items-center gap-2">
            {steps.map(({ l }, i) => (
              <div key={l} className="flex items-center gap-2 flex-1">
                <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0
                  ${i < stepIdx ? 'bg-green-500 text-white' : i === stepIdx ? 'bg-blue-500 text-white' : 'bg-white/20 text-white/50'}`}>
                  {i < stepIdx ? '✓' : i + 1}
                </div>
                <span className={`text-xs hidden sm:inline ${i === stepIdx ? 'text-white' : 'text-white/40'}`}>{l}</span>
                {i < steps.length - 1 && <div className={`flex-1 h-px ${i < stepIdx ? 'bg-green-500' : 'bg-white/20'}`} />}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-lg fade-in">

          {/* Step 1: Voter ID */}
          {step === STEP.VOTER_ID && (
            <Card className="p-8">
              <div className="text-center mb-6">
                <div className="w-14 h-14 bg-blue-100 rounded-2xl flex items-center justify-center mx-auto mb-4"><Vote size={28} className="text-blue-600" /></div>
                <h2 className="text-xl font-bold text-gray-900">Welcome to the Voting Kiosk</h2>
                <p className="text-sm text-gray-500 mt-1">Enter your Voter ID to begin</p>
              </div>
              <form onSubmit={handleVoterIdSubmit} className="space-y-4">
                <Input label="Voter ID (Matric / Staff Number)" placeholder="e.g. MAT/2021/001" value={voterId} onChange={e => setVoterId(e.target.value.trim())} error={voterIdErr} autoFocus className="text-center font-mono text-lg" />
                <Button type="submit" size="lg" className="w-full">Continue <ChevronRight size={18} /></Button>
              </form>
            </Card>
          )}

          {/* Step 2: Fingerprint — Module 2 */}
          {step === STEP.FINGERPRINT && (
            <Card className="p-8">
              <div className="text-center mb-4">
                <h2 className="text-xl font-bold text-gray-900">Biometric Verification</h2>
                <p className="text-sm text-gray-500 mt-1">Module 2 — Voter ID: <span className="font-mono font-medium">{voterId}</span></p>
              </div>
              {verifying ? <div className="py-12"><PageLoader message="Verifying fingerprint…" /></div> : (
                <>
                  <div className="flex justify-end mb-2">
                    <button type="button" onClick={() => setDevMode(v => !v)} className="text-xs text-gray-400 underline">
                      {devMode ? 'Use real scanner' : 'Dev mode (no scanner)'}
                    </button>
                  </div>
                  {devMode
                    ? <DevFingerprintInput onCapture={handleFingerprintCaptured} />
                    : <FingerprintScanner label="Place your finger on the scanner" onCapture={handleFingerprintCaptured} />
                  }
                </>
              )}
              <Button variant="ghost" size="sm" className="mt-4 w-full text-gray-400" onClick={() => setStep(STEP.VOTER_ID)}>
                <ArrowLeft size={14} />Back
              </Button>
            </Card>
          )}

          {/* Step 3: Ballot — Module 3 */}
          {step === STEP.BALLOT && (
            <div className="space-y-4">
              <div className="text-center text-white">
                <h2 className="text-xl font-bold">{election?.title}</h2>
                <p className="text-sm text-blue-300 mt-1">Select ONE candidate — Module 3: Voting</p>
              </div>
              <div className="space-y-3">
                {candidates.map(c => (
                  <button key={c.id} onClick={() => { setSelected(c); setStep(STEP.CONFIRM); }}
                    className="w-full bg-white rounded-xl p-5 text-left flex items-center gap-4 hover:bg-blue-50 hover:border-blue-300 border-2 border-transparent transition-all group">
                    <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 font-bold flex items-center justify-center text-sm shrink-0 group-hover:bg-blue-600 group-hover:text-white transition-colors">{c.ballot_order}</div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900">{c.full_name}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{[c.position, c.party].filter(Boolean).join(' · ')}</p>
                      {c.bio && <p className="text-xs text-gray-400 mt-1 line-clamp-2">{c.bio}</p>}
                    </div>
                    <ChevronRight size={20} className="text-gray-300 group-hover:text-blue-500 shrink-0" />
                  </button>
                ))}
                {candidates.length === 0 && <Card className="p-8 text-center text-gray-400">No candidates available.</Card>}
              </div>
            </div>
          )}

          {/* Step 4: Confirm */}
          {step === STEP.CONFIRM && selected && (
            <Card className="p-8">
              <div className="text-center mb-6">
                <div className="w-14 h-14 bg-yellow-100 rounded-2xl flex items-center justify-center mx-auto mb-4"><AlertTriangle size={28} className="text-yellow-600" /></div>
                <h2 className="text-xl font-bold text-gray-900">Confirm Your Vote</h2>
                <p className="text-sm text-gray-500 mt-1">This action <strong>cannot be undone</strong></p>
              </div>
              <div className="bg-gray-50 rounded-xl p-5 space-y-3 mb-6 text-sm">
                <div className="flex justify-between"><span className="text-gray-500">Voter</span><span className="font-medium">{sessionData?.voter_name}</span></div>
                <div className="flex justify-between"><span className="text-gray-500">Election</span><span className="font-medium text-right max-w-xs">{election?.title}</span></div>
                <div className="h-px bg-gray-200"/>
                <div className="flex justify-between items-start">
                  <span className="text-gray-500">Your choice</span>
                  <div className="text-right">
                    <p className="font-bold text-gray-900 text-base">{selected.full_name}</p>
                    <p className="text-xs text-gray-400">{[selected.position, selected.party].filter(Boolean).join(' · ')}</p>
                  </div>
                </div>
              </div>
              <div className="space-y-3">
                <Button size="lg" className="w-full" loading={casting} onClick={handleCastVote}><CheckCircle2 size={18} />Submit My Vote</Button>
                <Button variant="secondary" size="lg" className="w-full" disabled={casting} onClick={() => setStep(STEP.BALLOT)}><ArrowLeft size={16} />Change Selection</Button>
              </div>
            </Card>
          )}

          {/* Step 5: Receipt */}
          {step === STEP.VOTED && receipt && (
            <Card className="p-8 text-center">
              <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-5 fp-success">
                <CheckCircle2 size={44} className="text-green-600" />
              </div>
              <h2 className="text-2xl font-bold text-gray-900">Vote Cast!</h2>
              <p className="text-gray-500 mt-2">Your vote has been securely encrypted and recorded.</p>
              <div className="bg-gray-50 rounded-xl p-4 mt-6 text-left space-y-2 text-sm">
                <p><span className="text-gray-400">Voter:</span> <strong>{receipt.voter_name}</strong></p>
                <p><span className="text-gray-400">Election:</span> {receipt.election}</p>
                <p><span className="text-gray-400">Voted for:</span> <strong>{receipt.candidate}</strong></p>
                <p><span className="text-gray-400">Time:</span> {formatDate(receipt.cast_at)}</p>
                <p className="font-mono text-xs text-gray-400 pt-1">Receipt: {receipt.vote_id?.slice(0,16)}…</p>
              </div>
              <Button className="mt-6 w-full" onClick={reset}>Next Voter</Button>
            </Card>
          )}

          {/* Error */}
          {step === STEP.ERROR && (
            <Card className="p-8 text-center">
              <AlertTriangle size={48} className="text-red-400 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-gray-900">Something Went Wrong</h2>
              <p className="text-gray-500 mt-2">Your vote was not recorded. Contact an election officer.</p>
              <Button className="mt-6" onClick={reset}>Try Again</Button>
            </Card>
          )}
        </div>
      </main>

      <footer className="text-center py-4 text-xs text-white/30">
        VOTERS VERIFY · Secured with Biometric Authentication ·{' '}
        <a href="/admin/login" className="hover:text-white/60 underline">Admin Login</a>
      </footer>
    </div>
  );
}
