// src/api/elections.js
import client from './client.js';

export const electionsApi = {
  // Admin
  create:       (data)       => client.post('/admin/elections', data),
  list:         ()           => client.get('/admin/elections'),
  getById:      (id)         => client.get(`/admin/elections/${id}`),
  updateStatus: (id, status) => client.patch(`/admin/elections/${id}/status`, { status }),
  getResults:   (id)         => client.get(`/admin/elections/${id}/results`),
  dashboard:    ()           => client.get('/admin/dashboard'),
  logs:         ()           => client.get('/admin/logs'),

  // Candidates
  addCandidate:    (electionId, data) => client.post(`/admin/elections/${electionId}/candidates`, data),
  removeCandidate: (candidateId)      => client.delete(`/admin/candidates/${candidateId}`),

  // Public (voter kiosk)
  getBallot:      (id) => client.get(`/vote/ballot/${id}`),
  publicResults:  (id) => client.get(`/vote/results/${id}`),

  // Cast vote
  castVote: (session_token, candidate_id) =>
    client.post('/vote/cast', { session_token, candidate_id }),
};
