// modules/registration/registration.controller.js
// Module 1: Captures personal details + biometric data for voter enrolment
import { validationResult } from 'express-validator';
import { createVoter, findVoterByVoterId, findVoterByFingerprintHash, listVoters, countVoters, deactivateVoter } from './registration.model.js';
import { hashFingerprintTemplate } from '../../utils/crypto.js';
import { validateTemplateFormat } from '../../utils/fingerprint.js';
import { logAudit } from '../admin/admin.model.js';
import logger from '../../utils/logger.js';

// POST /api/v1/registration/register
// Admin registers a voter — captures personal details + fingerprint template
export async function registerVoter(req, res, next) {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ success: false, errors: errors.array() });

    const { voter_id, full_name, email, phone, date_of_birth, gender, address, fingerprint_template } = req.body;

    // Validate fingerprint template format before storing
    const { valid, reason } = validateTemplateFormat(fingerprint_template);
    if (!valid) return res.status(400).json({ success: false, message: `Invalid fingerprint template: ${reason}` });

    // Check voter_id not already registered
    if (await findVoterByVoterId(voter_id))
      return res.status(409).json({ success: false, message: `Voter ID "${voter_id}" is already registered.` });

    // Check fingerprint not already enrolled (prevent same person registering twice)
    const fingerprint_hash = hashFingerprintTemplate(fingerprint_template);
    const dup = await findVoterByFingerprintHash(fingerprint_hash);
    if (dup) return res.status(409).json({ success: false, message: 'This fingerprint is already registered to another voter.', registered_to: dup.voter_id });

    const voter = await createVoter({ voter_id, full_name, email, phone, date_of_birth, gender, address, fingerprint_template, fingerprint_hash, registered_by: req.admin.id });

    await logAudit({ module: 'registration', action: 'voter_registered', actor_type: 'admin', actor_id: req.admin.id, detail: `Voter ${voter_id} (${full_name}) enrolled`, ip_address: req.ip });
    logger.info(`Voter registered: ${voter_id} by ${req.admin.email}`);

    res.status(201).json({ success: true, message: 'Voter registered successfully.', data: voter });
  } catch (err) { next(err); }
}

// GET /api/v1/registration/voters
export async function getVoters(req, res, next) {
  try {
    const limit  = Math.min(parseInt(req.query.limit)  || 50, 200);
    const offset = parseInt(req.query.offset) || 0;
    const [voters, total] = await Promise.all([listVoters({ limit, offset }), countVoters()]);
    res.json({ success: true, data: voters, meta: { total, limit, offset } });
  } catch (err) { next(err); }
}

// DELETE /api/v1/registration/voters/:id
export async function removeVoter(req, res, next) {
  try {
    const voter = await deactivateVoter(req.params.id);
    if (!voter) return res.status(404).json({ success: false, message: 'Voter not found.' });
    await logAudit({ module: 'registration', action: 'voter_deactivated', actor_type: 'admin', actor_id: req.admin.id, detail: `Voter ${voter.voter_id} deactivated`, ip_address: req.ip });
    res.json({ success: true, message: 'Voter deactivated.', data: voter });
  } catch (err) { next(err); }
}
