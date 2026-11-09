// modules/voting/api/votingApi.js — Module 3
import client from '../../../shared/api/client.js';

export const votingApi = {
  getBallot: (election_id) => client.get(`/voting/ballot/${election_id}`),
  castVote:  (session_token, candidate_id) => client.post('/voting/cast', { session_token, candidate_id }),
};
