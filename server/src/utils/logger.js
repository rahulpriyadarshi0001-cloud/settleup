import crypto from "node:crypto";

const emitLog = (level, message, meta = {}) => {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...meta,
  };
  const line = JSON.stringify(entry);
  if (level === "error") {
    console.error(line);
  } else {
    console.log(line);
  }
};

export const logger = {
  info: (message, meta) => emitLog("info", message, meta),
  warn: (message, meta) => emitLog("warn", message, meta),
  error: (message, meta) => emitLog("error", message, meta),
};

export const createRequestId = () => crypto.randomBytes(6).toString("hex");
