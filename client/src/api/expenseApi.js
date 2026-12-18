import { apiRequest, generateIdempotencyKey } from "./client.js";

export const fetchGroupExpensesApi = (groupId, page = 1, limit = 10) =>
  apiRequest(`/api/groups/${groupId}/expenses?page=${page}&limit=${limit}`);

export const createExpenseApi = (groupId, payload, idempotencyKey = generateIdempotencyKey()) =>
  apiRequest(`/api/groups/${groupId}/expenses`, {
    method: "POST",
    headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {},
    body: JSON.stringify(payload),
  });

export const updateExpenseApi = (expenseId, payload) =>
  apiRequest(`/api/expenses/${expenseId}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });

export const deleteExpenseApi = (expenseId) =>
  apiRequest(`/api/expenses/${expenseId}`, {
    method: "DELETE",
  });

export const scanReceiptApi = (payload) =>
  apiRequest("/api/expenses/scan-receipt", {
    method: "POST",
    body: JSON.stringify(payload),
  });
