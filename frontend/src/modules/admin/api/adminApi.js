// modules/admin/api/adminApi.js — Module 5
import client from '../../../shared/api/client.js';

export const adminApi = {
  // Auth
  login:    (email, password) => client.post('/admin/auth/login', { email, password }),
  me:       ()               => client.get('/admin/auth/me'),
  // Elections
  createElection:  (data)        => client.post('/admin/elections', data),
  listElections:   ()            => client.get('/admin/elections'),
  getElection:     (id)          => client.get(`/admin/elections/${id}`),
  updateStatus:    (id, status)  => client.patch(`/admin/elections/${id}/status`, { status }),
  // Candidates
  addCandidate:    (id, data)    => client.post(`/admin/elections/${id}/candidates`, data),
  removeCandidate: (id)          => client.delete(`/admin/candidates/${id}`),
  // Dashboard + logs
  dashboard: () => client.get('/admin/dashboard'),
  logs:      () => client.get('/admin/logs'),
};
