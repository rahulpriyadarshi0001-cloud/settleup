import { apiRequest } from "./client.js";

export const registerUserApi = (body) =>
  apiRequest("/api/auth/register", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const loginUserApi = (body) =>
  apiRequest("/api/auth/login", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const fetchMeApi = () => apiRequest("/api/auth/me");
