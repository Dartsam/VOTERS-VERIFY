// modules/results/api/resultsApi.js — Module 6
import client from '../../../shared/api/client.js';

export const resultsApi = {
  getLiveResults:   (election_id) => client.get(`/results/live/${election_id}`),
  getPublicResults: (election_id) => client.get(`/results/public/${election_id}`),
  generateResults:  (election_id) => client.post(`/results/generate/${election_id}`),
};
