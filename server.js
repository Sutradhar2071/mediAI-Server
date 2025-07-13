// server.js
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { connectDB, client } = require("./db");

const app = express();
const port = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Test Route
app.get("/", (req, res) => {
  res.send("MCMS Server Running with MongoDB Native Driver");
});

async function startServer() {
  const db = await connectDB();

  // Example: Access collections
  const usersCollection = db.collection("users");

  // Sample route to fetch all users (test)
  app.get("/api/users", async (req, res) => {
    const users = await usersCollection.find().toArray();
    res.send(users);
  });

  // Start Express Server
  app.listen(port, () => {
    console.log(`🚀 Server listening on port ${port}`);
  });
}

startServer();

// Close MongoDB when server is closed
process.on("SIGINT", async () => {
  await client.close();
  console.log("🛑 MongoDB connection closed");
  process.exit(0);
});
