// modules/registration/api/registrationApi.js — Module 1
import client from '../../../shared/api/client.js';

export const registrationApi = {
  register:     (data) => client.post('/registration/register', data),
  listVoters:   (params) => client.get('/registration/voters', { params }),
  removeVoter:  (id) => client.delete(`/registration/voters/${id}`),
};
