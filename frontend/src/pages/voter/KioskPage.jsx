// src/pages/voter/KioskPage.jsx
// ─────────────────────────────────────────────────────────
//  The main voter-facing screen. Full voting flow:
//
//  STEP 1 — ENTER VOTER ID
//    Voter types their Matric / Staff number
//
//  STEP 2 — FINGERPRINT SCAN
//    DigitalPersona scanner captures fingerprint
//    Backend verifies it → issues session_token
//
//  STEP 3 — BALLOT
//    Voter sees candidates, selects one
//
//  STEP 4 — CONFIRM
//    Review selection before final submission
//
//  STEP 5 — VOTED
//    Success screen with vote receipt
// ─────────────────────────────────────────────────────────
import { useEffect, useState } from 'react';
import {
  ShieldCheck, Fingerprint, Vote, CheckCircle2,
  ChevronRight, ArrowLeft, AlertTriangle, Clock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { PageLoader } from '../../components/ui/Spinner.jsx';
import { FingerprintScanner, ManualTemplateInput } from '../../components/voter/FingerprintScanner.jsx';
import { votersApi } from '../../api/voters.js';
import { electionsApi } from '../../api/elections.js';
import { formatDate } from '../../utils/helpers.js';

const STEP = {
  VOTER_ID:    'voter_id',
  FINGERPRINT: 'fingerprint',
  BALLOT:      'ballot',
  CONFIRM:     'confirm',
  VOTED:       'voted',
  NO_ELECTION: 'no_election',
  ERROR:       'error',
};

// Countdown timer component
function Countdown({ expiresAt }) {
  const [secs, setSecs] = useState(0);
  useEffect(() => {
    const tick = () => setSecs(Math.max(0, Math.floor((new Date(expiresAt) - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [expiresAt]);
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return (
    <span className={secs < 60 ? 'text-red-600 font-bold' : 'text-yellow-700 font-medium'}>
      {m}:{String(s).padStart(2, '0')}
    </span>
  );
}

export function KioskPage() {
  const [step,         setStep]         = useState(STEP.VOTER_ID);
  const [voterId,      setVoterIdInput] = useState('');
  const [voterIdError, setVoterIdError] = useState('');
  const [election,     setElection]     = useState(null);
  const [candidates,   setCandidates]   = useState([]);
  const [sessionToken, setSessionToken] = useState(null);
  const [sessionData,  setSessionData]  = useState(null);   // { voter_name, expires_at }
  const [selectedCand, setSelectedCand] = useState(null);
  const [loadingElection, setLoadingElection] = useState(true);
  const [verifying,    setVerifying]    = useState(false);
  const [casting,      setCasting]      = useState(false);
  const [voteReceipt,  setVoteReceipt]  = useState(null);
  const [devMode,      setDevMode]      = useState(false);

  // Load active election on mount
  useEffect(() => {
    (async () => {
      try {
        // We need an active election — try fetching ballot for any active one.
        // The backend returns the active one automatically via getActiveElection().
        // We trigger this by calling /vote/ballot with a temp approach:
        // First call /admin/elections to find active — but that needs auth.
        // Better: try /vote/ballot with a placeholder, catch 400 "no active" vs 404.
        // Cleanest solution: add a public /vote/active endpoint — we'll call the
        // verify endpoint with an empty scan to get the election_id.
        // For now: fetch list via public results probe, or show "enter ID first".

        // The cleanest flow: we show the voter ID field first,
        // then use the election_id returned from verify-fingerprint.
        // So we DON'T need to know the election here — the backend handles it.
        setLoadingElection(false);
      } catch {
        setLoadingElection(false);
        setStep(STEP.NO_ELECTION);
      }
    })();
  }, []);

  // ── Step 1: Submit voter ID ───────────────────────────
  function handleVoterIdSubmit(ev) {
    ev.preventDefault();
    if (!voterId.trim()) {
      setVoterIdError('Please enter your Voter ID.');
      return;
    }
    setVoterIdError('');
    setStep(STEP.FINGERPRINT);
  }

  // ── Step 2: Fingerprint captured → verify with backend ──
  async function handleFingerprintCaptured(template) {
    setVerifying(true);
    try {
      const res = await votersApi.verifyFingerprint({
        voter_id:         voterId.trim(),
        scanned_template: template,
      });
      const { session_token, voter_name, election_id, expires_in } = res.data;
      setSessionToken(session_token);

      // Calculate expiry
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();
      setSessionData({ voter_name, election_id, expires_at: expiresAt });

      // Load ballot
      const ballotRes = await electionsApi.getBallot(election_id);
      setElection(ballotRes.data.election);
      setCandidates(ballotRes.data.candidates);

      toast.success(`Welcome, ${voter_name}! Please select your candidate.`);
      setStep(STEP.BALLOT);
    } catch (err) {
      toast.error(err.message);
      // Stay on fingerprint step so they can try again
    } finally {
      setVerifying(false);
    }
  }

  // ── Step 3→4: Select candidate → confirm ─────────────
  function handleSelectCandidate(candidate) {
    setSelectedCand(candidate);
    setStep(STEP.CONFIRM);
  }

  // ── Step 4→5: Submit vote ─────────────────────────────
  async function handleCastVote() {
    setCasting(true);
    try {
      const res = await electionsApi.castVote(sessionToken, selectedCand.id);
      setVoteReceipt({
        vote_id:      res.data.vote_id,
        cast_at:      res.data.cast_at,
        voter_name:   sessionData.voter_name,
        candidate:    selectedCand.full_name,
        election:     election.title,
      });
      setStep(STEP.VOTED);
    } catch (err) {
      if (err.status === 409) {
        toast.error('You have already voted in this election.');
        setStep(STEP.ERROR);
      } else if (err.status === 401) {
        toast.error('Your session has expired. Please re-verify your fingerprint.');
        setStep(STEP.FINGERPRINT);
      } else {
        toast.error(err.message);
      }
    } finally {
      setCasting(false);
    }
  }

  // ── Reset for next voter ──────────────────────────────
  function resetKiosk() {
    setStep(STEP.VOTER_ID);
    setVoterIdInput('');
    setSessionToken(null);
    setSessionData(null);
    setSelectedCand(null);
    setCandidates([]);
    setElection(null);
    setVoteReceipt(null);
  }

  if (loadingElection) return <PageLoader message="Loading voting system…" />;

  // ── Progress steps indicator ──────────────────────────
  const steps = [
    { key: STEP.VOTER_ID,    label: 'Verify ID'    },
    { key: STEP.FINGERPRINT, label: 'Scan Finger'  },
    { key: STEP.BALLOT,      label: 'Vote'         },
    { key: STEP.CONFIRM,     label: 'Confirm'      },
  ];
  const stepIndex = steps.findIndex(s => s.key === step);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-blue-950 to-slate-900 flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-4 border-b border-white/10">
        <div className="flex items-center gap-3">
          <ShieldCheck size={24} className="text-blue-400" />
          <div>
            <p className="text-white font-bold text-sm leading-none">VOTERS VERIFY</p>
            <p className="text-blue-300 text-xs">Secure Biometric Voting</p>
          </div>
        </div>
        {sessionData && step !== STEP.VOTED && (
          <div className="text-right">
            <p className="text-white text-sm font-medium">{sessionData.voter_name}</p>
            <p className="text-xs text-blue-300 flex items-center gap-1 justify-end">
              <Clock size={11} />
              Session: <Countdown expiresAt={sessionData.expires_at} />
            </p>
          </div>
        )}
      </header>

      {/* Progress bar (hidden on final/error screens) */}
      {stepIndex >= 0 && (
        <div className="px-6 pt-4">
          <div className="max-w-lg mx-auto flex items-center gap-2">
            {steps.map(({ label }, i) => (
              <div key={label} className="flex items-center gap-2 flex-1">
                <div className={`
                  w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0
                  ${i < stepIndex  ? 'bg-green-500 text-white' :
                    i === stepIndex ? 'bg-blue-500 text-white' :
                                     'bg-white/20 text-white/50'}
                `}>
                  {i < stepIndex ? '✓' : i + 1}
                </div>
                <span className={`text-xs hidden sm:inline
                  ${i === stepIndex ? 'text-white' : 'text-white/40'}`}>
                  {label}
                </span>
                {i < steps.length - 1 && (
                  <div className={`flex-1 h-px ${i < stepIndex ? 'bg-green-500' : 'bg-white/20'}`} />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Main content */}
      <main className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-lg fade-in">

          {/* ── STEP 1: Enter Voter ID ── */}
          {step === STEP.VOTER_ID && (
            <Card className="p-8">
              <div className="text-center mb-6">
                <div className="w-14 h-14 bg-blue-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <Vote size={28} className="text-blue-600" />
                </div>
                <h2 className="text-xl font-bold text-gray-900">Welcome to the Voting Kiosk</h2>
                <p className="text-sm text-gray-500 mt-1">Enter your Voter ID to begin</p>
              </div>
              <form onSubmit={handleVoterIdSubmit} className="space-y-4">
                <Input
                  label="Voter ID (Matric / Staff Number)"
                  placeholder="e.g. MAT/2021/001"
                  value={voterId}
                  onChange={e => setVoterIdInput(e.target.value.trim())}
                  error={voterIdError}
                  autoFocus
                  className="text-center font-mono text-lg"
                />
                <Button type="submit" size="lg" className="w-full">
                  Continue <ChevronRight size={18} />
                </Button>
              </form>
              <p className="text-center text-xs text-gray-400 mt-6">
                Need help? Contact an election officer.
              </p>
            </Card>
          )}

          {/* ── STEP 2: Fingerprint ── */}
          {step === STEP.FINGERPRINT && (
            <Card className="p-8">
              <div className="text-center mb-4">
                <h2 className="text-xl font-bold text-gray-900">Fingerprint Verification</h2>
                <p className="text-sm text-gray-500 mt-1">
                  Voter ID: <span className="font-mono font-medium">{voterId}</span>
                </p>
              </div>

              {verifying ? (
                <div className="py-12 text-center">
                  <PageLoader message="Verifying fingerprint…" />
                </div>
              ) : (
                <>
                  {/* Dev mode toggle */}
                  <div className="flex justify-end mb-2">
                    <button
                      type="button"
                      onClick={() => setDevMode(v => !v)}
                      className="text-xs text-gray-400 underline"
                    >
                      {devMode ? 'Use real scanner' : 'Dev mode (no scanner)'}
                    </button>
                  </div>

                  {devMode
                    ? <ManualTemplateInput onCapture={handleFingerprintCaptured} />
                    : <FingerprintScanner
                        label="Place your finger on the scanner"
                        onCapture={handleFingerprintCaptured}
                      />
                  }
                </>
              )}

              <Button
                variant="ghost" size="sm"
                className="mt-4 w-full text-gray-400"
                onClick={() => setStep(STEP.VOTER_ID)}
              >
                <ArrowLeft size={14} /> Back
              </Button>
            </Card>
          )}

          {/* ── STEP 3: Ballot ── */}
          {step === STEP.BALLOT && (
            <div className="space-y-4">
              <div className="text-center text-white">
                <h2 className="text-xl font-bold">{election?.title}</h2>
                <p className="text-sm text-blue-300 mt-1">Select ONE candidate</p>
              </div>

              <div className="space-y-3">
                {candidates.map(c => (
                  <button
                    key={c.id}
                    onClick={() => handleSelectCandidate(c)}
                    className="w-full bg-white rounded-xl p-5 text-left flex items-center gap-4
                               hover:bg-blue-50 hover:border-blue-300 border-2 border-transparent
                               transition-all duration-150 group"
                  >
                    {/* Ballot number */}
                    <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 font-bold
                                    flex items-center justify-center text-sm shrink-0
                                    group-hover:bg-blue-600 group-hover:text-white transition-colors">
                      {c.ballot_order}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900">{c.full_name}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {[c.position, c.party].filter(Boolean).join(' · ')}
                      </p>
                      {c.bio && (
                        <p className="text-xs text-gray-400 mt-1 line-clamp-2">{c.bio}</p>
                      )}
                    </div>
                    <ChevronRight size={20} className="text-gray-300 group-hover:text-blue-500 shrink-0" />
                  </button>
                ))}
              </div>

              {candidates.length === 0 && (
                <Card className="p-8 text-center text-gray-400">
                  No candidates available for this election.
                </Card>
              )}
            </div>
          )}

          {/* ── STEP 4: Confirm ── */}
          {step === STEP.CONFIRM && selectedCand && (
            <Card className="p-8">
              <div className="text-center mb-6">
                <div className="w-14 h-14 bg-yellow-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                  <AlertTriangle size={28} className="text-yellow-600" />
                </div>
                <h2 className="text-xl font-bold text-gray-900">Confirm Your Vote</h2>
                <p className="text-sm text-gray-500 mt-1">
                  This action <strong>cannot be undone</strong>
                </p>
              </div>

              <div className="bg-gray-50 rounded-xl p-5 space-y-3 mb-6">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Voter</span>
                  <span className="font-medium">{sessionData?.voter_name}</span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Election</span>
                  <span className="font-medium text-right max-w-xs">{election?.title}</span>
                </div>
                <div className="h-px bg-gray-200" />
                <div className="flex justify-between text-sm">
                  <span className="text-gray-500">Your choice</span>
                  <div className="text-right">
                    <p className="font-bold text-gray-900 text-base">{selectedCand.full_name}</p>
                    <p className="text-xs text-gray-400">
                      {[selectedCand.position, selectedCand.party].filter(Boolean).join(' · ')}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <Button
                  size="lg" className="w-full"
                  loading={casting}
                  onClick={handleCastVote}
                >
                  <CheckCircle2 size={18} />
                  Submit My Vote
                </Button>
                <Button
                  variant="secondary" size="lg" className="w-full"
                  disabled={casting}
                  onClick={() => setStep(STEP.BALLOT)}
                >
                  <ArrowLeft size={16} /> Change Selection
                </Button>
              </div>
            </Card>
          )}

          {/* ── STEP 5: Voted ── */}
          {step === STEP.VOTED && voteReceipt && (
            <Card className="p-8 text-center">
              <div className="w-20 h-20 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-5 fp-success">
                <CheckCircle2 size={44} className="text-green-600" />
              </div>
              <h2 className="text-2xl font-bold text-gray-900">Vote Cast!</h2>
              <p className="text-gray-500 mt-2">Your vote has been securely recorded.</p>

              <div className="bg-gray-50 rounded-xl p-4 mt-6 text-left space-y-2 text-sm">
                <p><span className="text-gray-400">Voter:</span> <strong>{voteReceipt.voter_name}</strong></p>
                <p><span className="text-gray-400">Election:</span> {voteReceipt.election}</p>
                <p><span className="text-gray-400">Voted for:</span> <strong>{voteReceipt.candidate}</strong></p>
                <p><span className="text-gray-400">Time:</span> {formatDate(voteReceipt.cast_at)}</p>
                <p className="font-mono text-xs text-gray-400 pt-1">
                  Receipt: {voteReceipt.vote_id?.slice(0, 16)}…
                </p>
              </div>

              <Button className="mt-6 w-full" onClick={resetKiosk}>
                Next Voter
              </Button>
            </Card>
          )}

          {/* ── No election ── */}
          {step === STEP.NO_ELECTION && (
            <Card className="p-8 text-center">
              <AlertTriangle size={48} className="text-yellow-500 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-gray-900">No Active Election</h2>
              <p className="text-gray-500 mt-2">
                There is no election currently in progress. Please check back later or contact an administrator.
              </p>
            </Card>
          )}

          {/* ── Error ── */}
          {step === STEP.ERROR && (
            <Card className="p-8 text-center">
              <AlertTriangle size={48} className="text-red-400 mx-auto mb-4" />
              <h2 className="text-xl font-bold text-gray-900">Something Went Wrong</h2>
              <p className="text-gray-500 mt-2">Your vote was not recorded. Please contact an election officer.</p>
              <Button className="mt-6" onClick={resetKiosk}>Try Again</Button>
            </Card>
          )}
        </div>
      </main>

      {/* Footer */}
      <footer className="text-center py-4 text-xs text-white/30">
        VOTERS VERIFY · Secured with Biometric Authentication ·{' '}
        <a href="/admin/login" className="hover:text-white/60 underline">Admin Login</a>
      </footer>
    </div>
  );
}
