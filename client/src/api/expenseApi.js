import { apiRequest } from "./client.js";

export const fetchGroupExpensesApi = (groupId, page = 1, limit = 10) =>
  apiRequest(`/api/groups/${groupId}/expenses?page=${page}&limit=${limit}`);

export const createExpenseApi = (groupId, payload) =>
  apiRequest(`/api/groups/${groupId}/expenses`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const deleteExpenseApi = (expenseId) =>
  apiRequest(`/api/expenses/${expenseId}`, {
    method: "DELETE",
  });
