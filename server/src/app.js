import express from "express";

const app = express();
app.use(express.json()); // Lets Express read incoming JSON bodies

// GET route example:
// req = incoming request data, res = object used to send back a reply
app.get("/api/health", (req, res) => {
  res.status(200).json({
    status: "ok",
    message: "SettleUp API is running" 
  }
  );
});

export default app;