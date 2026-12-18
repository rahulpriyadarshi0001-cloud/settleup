import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import pool from "../db/pool.js";

let ioInstance = null;

export const initSocket = (httpServer) => {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      credentials: true,
    },
  });

  // Verify JWT during WebSocket handshake
  ioInstance.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token) {
      return next(new Error("Authentication required"));
    }
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = { id: decoded.userId, email: decoded.email };
      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  ioInstance.on("connection", (socket) => {
    socket.on("join_group", async (rawGroupId, ack) => {
      const groupId = Number(rawGroupId);
      if (!Number.isInteger(groupId) || groupId <= 0) {
        if (typeof ack === "function") ack({ ok: false, message: "Invalid group ID" });
        return;
      }

      try {
        // IDOR check over WebSocket: user must belong to group_members
        const membership = await pool.query(
          "SELECT 1 FROM group_members WHERE group_id = $1 AND user_id = $2",
          [groupId, socket.user.id]
        );
        if (membership.rows.length === 0) {
          if (typeof ack === "function") ack({ ok: false, message: "Access denied" });
          return;
        }
        socket.join(`group:${groupId}`);
        if (typeof ack === "function") ack({ ok: true });
      } catch {
        if (typeof ack === "function") ack({ ok: false, message: "Failed to join room" });
      }
    });

    socket.on("leave_group", (rawGroupId) => {
      const groupId = Number(rawGroupId);
      if (Number.isInteger(groupId) && groupId > 0) {
        socket.leave(`group:${groupId}`);
      }
    });

    socket.on("typing", ({ groupId, userName }) => {
      const id = Number(groupId);
      if (Number.isInteger(id) && id > 0 && socket.rooms.has(`group:${id}`)) {
        socket.to(`group:${id}`).emit("user_typing", {
          userId: socket.user.id,
          userName: userName || socket.user.email,
        });
      }
    });

    socket.on("stop_typing", ({ groupId }) => {
      const id = Number(groupId);
      if (Number.isInteger(id) && id > 0 && socket.rooms.has(`group:${id}`)) {
        socket.to(`group:${id}`).emit("user_stop_typing", { userId: socket.user.id });
      }
    });
  });

  return ioInstance;
};

export const emitToGroup = (groupId, event, payload) => {
  if (ioInstance) {
    ioInstance.to(`group:${groupId}`).emit(event, payload);
  }
};
