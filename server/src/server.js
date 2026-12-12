import "dotenv/config"; // Automatically loads .env into process.env
import app from "./app.js";
import pool from "./db/pool.js"
const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    const result = await pool.query("SELECT NOW()");
    console.log("PostgreSQL connected at:", result.rows[0].now);

    app.listen(PORT, () => {
      console.log(`Server listening on port ${PORT}`);
    });
  } catch (error) {
    console.error("Failed to connect to PostgreSQL:", error.message);
    process.exit(1); // Stop server if DB is dead!
  }
}
startServer();
