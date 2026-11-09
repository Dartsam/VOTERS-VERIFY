// src/api/voters.js
import client from './client.js';

export const votersApi = {
  // Admin: register a new voter
  register: (data) => client.post('/voters/register', data),

  // Admin: list voters
  list: (params) => client.get('/voters', { params }),

  // Admin: deactivate a voter
  remove: (id) => client.delete(`/voters/${id}`),

  // Voter kiosk: verify fingerprint → returns session_token
  // data = { voter_id, scanned_template, election_id }
  verifyFingerprint: (data) => client.post('/voters/verify-fingerprint', data),

  // Voter kiosk: check if session token still valid
  checkSession: (session_token) =>
    client.get('/vote/status', { params: { session_token } }),
};
