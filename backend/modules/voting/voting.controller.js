// modules/voting/voting.controller.js
// Module 3: Handles electronic vote casting — validates session, encrypts, stores
import { validationResult } from 'express-validator';
import { validateBiometricSession, consumeBiometricSession } from '../biometric/biometric.model.js';
import { hasVoterVoted, castVote, getCandidatesByElection, findCandidateById } from './voting.model.js';
import { findElectionById } from '../admin/admin.model.js';
import { encryptVote, generateVoteHash } from '../../utils/crypto.js';
import logger from '../../utils/logger.js';

// GET /api/v1/voting/ballot/:election_id
// Returns the list of candidates for an active election (shown on the ballot screen)
export async function getBallot(req, res, next) {
  try {
    const election = await findElectionById(req.params.election_id);
    if (!election) return res.status(404).json({ success: false, message: 'Election not found.' });
    if (election.status !== 'active') return res.status(400).json({ success: false, message: `Election is not active. Status: ${election.status}` });
    const candidates = await getCandidatesByElection(req.params.election_id);
    res.json({ success: true, data: { election: { id: election.id, title: election.title, ends_at: election.ends_at }, candidates } });
  } catch (err) { next(err); }
}

// POST /api/v1/voting/cast
// Core vote submission — requires a valid biometric session token
export async function castVoteHandler(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const { session_token, candidate_id } = req.body;

    // Step 1: Validate biometric session token (proves fingerprint was scanned)
    const session = await validateBiometricSession(session_token);
    if (!session) return res.status(401).json({ success: false, message: 'Invalid or expired session. Please re-verify your fingerprint.' });

    const { voter_id, election_id, full_name } = session;

    // Step 2: Check voter hasn't already voted
    if (await hasVoterVoted(voter_id, election_id)) {
      await consumeBiometricSession(session_token);
      return res.status(409).json({ success: false, message: 'You have already cast your vote in this election.' });
    }

    // Step 3: Validate candidate belongs to this election
    const candidate = await findCandidateById(candidate_id);
    if (!candidate || candidate.election_id !== election_id)
      return res.status(400).json({ success: false, message: 'Invalid candidate selection.' });

    // Step 4: Encrypt the vote (AES-256-CBC)
    const { encrypted, iv } = encryptVote(candidate_id);
    const vote_hash = generateVoteHash(voter_id, election_id);

    // Step 5: Store encrypted vote in DB (inside a transaction)
    const vote = await castVote({ election_id, voter_id, candidate_id, encrypted_vote: encrypted, encryption_iv: iv, vote_hash, voter_ip: req.ip });

    // Step 6: Consume session token — cannot vote again with same token
    await consumeBiometricSession(session_token);

    logger.info(`Vote cast — voter: ${session.voter_id}, election: ${election_id}`);
    res.status(201).json({
      success: true,
      message: `Thank you, ${full_name}. Your vote has been securely recorded.`,
      data: { vote_id: vote.id, cast_at: vote.cast_at, election_id },
    });
  } catch (err) {
    if (err.code === '23505') return res.status(409).json({ success: false, message: 'You have already cast your vote.' });
    next(err);
  }
}
