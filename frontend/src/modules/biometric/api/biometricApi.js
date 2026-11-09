// modules/biometric/api/biometricApi.js — Module 2
import client from '../../../shared/api/client.js';

export const biometricApi = {
  verifyFingerprint: (data) => client.post('/biometric/verify', data),
  checkSession:      (token) => client.get('/biometric/session-status', { params: { session_token: token } }),
};
