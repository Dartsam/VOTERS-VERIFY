// src/api/auth.js
import client from './client.js';

export const authApi = {
  login:         (email, password) => client.post('/auth/login', { email, password }),
  me:            ()                => client.get('/auth/me'),
  registerAdmin: (data)            => client.post('/auth/register', data),
  listAdmins:    ()                => client.get('/auth/admins'),
};
