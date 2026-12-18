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

export const forgotPasswordApi = (email) =>
  apiRequest("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });

export const resetPasswordApi = ({ token, password }) =>
  apiRequest("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, password }),
  });

export const updateProfileApi = (body) =>
  apiRequest("/api/auth/me", {
    method: "PATCH",
    body: JSON.stringify(body),
  });
