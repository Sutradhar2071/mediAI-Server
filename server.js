// server.js
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { connectDB, client } = require("./db");

const { ObjectId } = require("mongodb");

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

  // Collections
  const usersCollection = db.collection("users");
  const campsCollection = db.collection("camps"); // ✅ new collection

  // ✅ GET all users (example)
  app.get("/api/users", async (req, res) => {
    const users = await usersCollection.find().toArray();
    res.send(users);
  });

  // ✅ GET: All Available Camps
  app.get("/api/camps", async (req, res) => {
    try {
      const camps = await campsCollection.find().toArray();
      res.send(camps);
    } catch (error) {
      res
        .status(500)
        .send({ error: "Failed to fetch camps", message: error.message });
    }
  });

  // GET Single Camp by ID
  app.get("/api/camps/:id", async (req, res) => {
    const id = req.params.id;
    try {
      const camp = await campsCollection.findOne({ _id: new ObjectId(id) });
      if (!camp) {
        return res.status(404).send({ message: "Camp not found" });
      }
      res.send(camp);
    } catch (error) {
      console.error("Failed to fetch camp:", error);
      res.status(500).send({ message: "Server error" });
    }
  });

  // ... rest of your existing routes & listen
  app.listen(port, () => {
    console.log(`🚀 Server listening on port ${port}`);
  });

  // ✅ POST: Add a New Camp
  app.post("/api/camps", async (req, res) => {
    try {
      const camp = req.body;

      // Validate required fields
      const requiredFields = [
        "campName",
        "image",
        "campFees",
        "dateTime",
        "location",
        "healthcareProfessional",
        "description",
        "organizerEmail",
      ];

      const isValid = requiredFields.every((field) => camp[field]);
      if (!isValid) {
        return res.status(400).send({ error: "All fields are required." });
      }

      // Initialize participant count to 0
      camp.participantCount = 0;

      const result = await campsCollection.insertOne(camp);
      res.status(201).send(result);
    } catch (error) {
      res
        .status(500)
        .send({ error: "Internal server error", message: error.message });
    }
  });

  // 🚀 Start Server
  app.listen(port, () => {
    console.log(`🚀 Server listening on port ${port}`);
  });
}

startServer();

// Close DB on CTRL+C
process.on("SIGINT", async () => {
  await client.close();
  console.log("🛑 MongoDB connection closed");
  process.exit(0);
});
