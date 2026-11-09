// modules/admin/admin.controller.js
// Module 5: Admin — login, election management, candidates, integrity monitoring
import bcrypt from 'bcrypt';
import { validationResult } from 'express-validator';
import { findAdminByEmail, findAdminById, createAdmin, listAdmins, createElection, findElectionById, listElections, updateElectionStatus, addCandidate, getCandidatesByElection, deactivateCandidate, getAuditLogs, getDashboardStats, logAudit } from './admin.model.js';
import { getBiometricLogs } from '../biometric/biometric.model.js';
import { countVoters } from '../registration/registration.model.js';
import { generateAdminToken } from '../../middleware/auth.js';
import logger from '../../utils/logger.js';

// ── POST /api/v1/admin/auth/login ─────────────────────────
export async function login(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
    const { email, password } = req.body;
    const admin = await findAdminByEmail(email);
    if (!admin || !(await bcrypt.compare(password, admin.password_hash)))
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    const token = generateAdminToken(admin);
    await logAudit({ module: 'admin', action: 'admin_login', actor_type: 'admin', actor_id: admin.id, detail: `${admin.email} logged in`, ip_address: req.ip });
    res.json({ success: true, message: 'Login successful.', data: { token, admin: { id: admin.id, full_name: admin.full_name, email: admin.email, role: admin.role }, expires_in: '8h' } });
  } catch (err) { next(err); }
}

// ── GET /api/v1/admin/auth/me ─────────────────────────────
export async function getMe(req, res, next) {
  try {
    const admin = await findAdminById(req.admin.id);
    if (!admin) return res.status(404).json({ success: false, message: 'Admin not found.' });
    res.json({ success: true, data: admin });
  } catch (err) { next(err); }
}

// ── POST /api/v1/admin/auth/register ─────────────────────
export async function registerAdmin(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
    const { full_name, email, password, role } = req.body;
    const password_hash = await bcrypt.hash(password, 12);
    const newAdmin = await createAdmin({ full_name, email, password_hash, role });
    await logAudit({ module: 'admin', action: 'admin_created', actor_type: 'admin', actor_id: req.admin.id, detail: `Admin ${email} created`, ip_address: req.ip });
    res.status(201).json({ success: true, message: 'Admin created.', data: newAdmin });
  } catch (err) { next(err); }
}

// ── Elections ─────────────────────────────────────────────
export async function createElectionHandler(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
    const election = await createElection({ ...req.body, created_by: req.admin.id });
    await logAudit({ module: 'admin', action: 'election_created', actor_type: 'admin', actor_id: req.admin.id, detail: `Election "${election.title}" created`, ip_address: req.ip });
    res.status(201).json({ success: true, message: 'Election created.', data: election });
  } catch (err) { next(err); }
}

export async function getElections(req, res, next) {
  try {
    const elections = await listElections();
    res.json({ success: true, data: elections });
  } catch (err) { next(err); }
}

export async function getElection(req, res, next) {
  try {
    const election = await findElectionById(req.params.id);
    if (!election) return res.status(404).json({ success: false, message: 'Election not found.' });
    const candidates = await getCandidatesByElection(req.params.id);
    res.json({ success: true, data: { ...election, candidates } });
  } catch (err) { next(err); }
}

export async function updateStatus(req, res, next) {
  try {
    const { status } = req.body;
    if (!['pending','active','closed'].includes(status))
      return res.status(400).json({ success: false, message: 'Status must be pending, active, or closed.' });
    const election = await updateElectionStatus(req.params.id, status);
    if (!election) return res.status(404).json({ success: false, message: 'Election not found.' });
    await logAudit({ module: 'admin', action: `election_${status}`, actor_type: 'admin', actor_id: req.admin.id, detail: `Election "${election.title}" → ${status}`, ip_address: req.ip });
    res.json({ success: true, message: `Election status updated to "${status}".`, data: election });
  } catch (err) { next(err); }
}

// ── Candidates ────────────────────────────────────────────
export async function addCandidateHandler(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });
    const election = await findElectionById(req.params.id);
    if (!election) return res.status(404).json({ success: false, message: 'Election not found.' });
    if (election.status !== 'pending') return res.status(400).json({ success: false, message: 'Cannot add candidates after election has started.' });
    const candidate = await addCandidate({ election_id: req.params.id, ...req.body });
    await logAudit({ module: 'admin', action: 'candidate_added', actor_type: 'admin', actor_id: req.admin.id, detail: `Candidate "${candidate.full_name}" added`, ip_address: req.ip });
    res.status(201).json({ success: true, message: 'Candidate added.', data: candidate });
  } catch (err) { next(err); }
}

export async function removeCandidateHandler(req, res, next) {
  try {
    const candidate = await deactivateCandidate(req.params.id);
    if (!candidate) return res.status(404).json({ success: false, message: 'Candidate not found.' });
    res.json({ success: true, message: 'Candidate removed.', data: candidate });
  } catch (err) { next(err); }
}

// ── Dashboard ─────────────────────────────────────────────
export async function getDashboard(req, res, next) {
  try {
    const [stats, elections] = await Promise.all([getDashboardStats(), listElections()]);
    res.json({ success: true, data: { ...stats, active_election: elections.find(e => e.status === 'active') || null, recent_elections: elections.slice(0, 5) } });
  } catch (err) { next(err); }
}

// ── Audit logs (system activity monitoring) ───────────────
export async function getLogs(req, res, next) {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 100, 500);
    const offset = parseInt(req.query.offset) || 0;
    const [auditLogs, biometricLogs] = await Promise.all([
      getAuditLogs({ limit, offset }),
      getBiometricLogs({ limit: 50 }),
    ]);
    res.json({ success: true, data: { audit_logs: auditLogs, biometric_logs: biometricLogs } });
  } catch (err) { next(err); }
}
