import { apiRequest } from "./client.js";

export const fetchSupportTicketsApi = () => apiRequest("/api/support/tickets");

export const createSupportTicketApi = (payload) =>
  apiRequest("/api/support/tickets", {
    method: "POST",
    body: JSON.stringify(payload),
  });
