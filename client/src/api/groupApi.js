import { apiRequest } from "./client.js";

export const fetchMyGroupsApi = () => apiRequest("/api/groups");

export const createGroupApi = (name) =>
  apiRequest("/api/groups", {
    method: "POST",
    body: JSON.stringify({ name }),
  });

export const fetchGroupByIdApi = (groupId) => apiRequest(`/api/groups/${groupId}`);

export const addGroupMemberApi = (groupId, email) =>
  apiRequest(`/api/groups/${groupId}/members`, {
    method: "POST",
    body: JSON.stringify({ email }),
  });

export const fetchGroupBalancesApi = (groupId) =>
  apiRequest(`/api/groups/${groupId}/balances`);

export const createSettlementApi = (groupId, payload) =>
  apiRequest(`/api/groups/${groupId}/settlements`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
