import { API_BASE_URL, apiRequest, generateIdempotencyKey, getStoredToken } from "./client.js";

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

export const createGroupInviteApi = (groupId) =>
  apiRequest(`/api/groups/${groupId}/invites`, { method: "POST" });

export const fetchInvitePreviewApi = (token) => apiRequest(`/api/invites/${token}`);

export const acceptInviteApi = (token) =>
  apiRequest(`/api/invites/${token}/join`, { method: "POST" });

export const fetchGroupActivityApi = (groupId) =>
  apiRequest(`/api/groups/${groupId}/activity`);

export const fetchGroupBalancesApi = (groupId) =>
  apiRequest(`/api/groups/${groupId}/balances`);

export const createSettlementApi = (groupId, payload) =>
  apiRequest(`/api/groups/${groupId}/settlements`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const fetchGroupMessagesApi = (groupId) =>
  apiRequest(`/api/groups/${groupId}/messages`);

export const postGroupMessageApi = (groupId, payload) =>
  apiRequest(`/api/groups/${groupId}/messages`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const fetchFxRatesApi = () => apiRequest("/api/fx-rates");

export const fetchGroupAnalyticsApi = (groupId) =>
  apiRequest(`/api/groups/${groupId}/analytics`);

export const fetchGroupPaymentsApi = (groupId) =>
  apiRequest(`/api/groups/${groupId}/payments`);

export const createPaymentOrderApi = (
  groupId,
  payload,
  idempotencyKey = generateIdempotencyKey()
) =>
  apiRequest(`/api/groups/${groupId}/payments/create-order`, {
    method: "POST",
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
    body: JSON.stringify(payload),
  });

export const confirmUpiOrderApi = (groupId, orderId, utrRef) =>
  apiRequest(`/api/groups/${groupId}/payments/${orderId}/confirm-upi`, {
    method: "POST",
    body: JSON.stringify({ utrRef }),
  });

export const sendNudgeApi = (groupId, payload) =>
  apiRequest(`/api/groups/${groupId}/nudges`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const fetchGroupRecurringApi = (groupId) =>
  apiRequest(`/api/groups/${groupId}/recurring`);

export const createGroupRecurringApi = (groupId, payload) =>
  apiRequest(`/api/groups/${groupId}/recurring`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const toggleGroupRecurringApi = (groupId, recurringId, isActive) =>
  apiRequest(`/api/groups/${groupId}/recurring/${recurringId}`, {
    method: "PATCH",
    body: JSON.stringify({ isActive }),
  });

export const deleteGroupRecurringApi = (groupId, recurringId) =>
  apiRequest(`/api/groups/${groupId}/recurring/${recurringId}`, {
    method: "DELETE",
  });

export const runDueRecurringApi = (groupId) =>
  apiRequest(`/api/groups/${groupId}/recurring/run-due`, {
    method: "POST",
  });

export const downloadGroupCsv = async (groupId) => {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE_URL}/api/groups/${groupId}/expenses/export`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    throw new Error("Failed to export ledger CSV");
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `settleup-group-${groupId}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
};
