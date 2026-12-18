import { io } from "socket.io-client";
import { getStoredToken } from "../api/client.js";

const SOCKET_URL = (import.meta.env.VITE_API_URL || "http://localhost:5000").replace(/\/$/, "");

export const createGroupSocket = () => {
  const token = getStoredToken();
  return io(SOCKET_URL, {
    auth: { token },
    transports: ["websocket", "polling"],
  });
};
