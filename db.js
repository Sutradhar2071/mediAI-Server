// db.js
const { MongoClient, ServerApiVersion } = require("mongodb");
require("dotenv").config();

// 🔑 MongoDB URI from .env
const uri = process.env.MONGO_URI;

// 🧠 Create MongoClient with recommended options
const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true, // Optional: can be set to false if needed
    deprecationErrors: true, // Optional: helpful during dev
  },
});

// 🧩 Cached DB instance (optional but useful for reusability)
let db;

async function connectDB() {
  try {
    if (!db) {
      await client.connect();
      console.log("✅ Connected to MongoDB");
      db = client.db("mcmsDB"); // 🏷 Replace with your actual DB name
    }
    return db;
  } catch (err) {
    console.error("❌ MongoDB Connection Failed:", err.message);
    process.exit(1); // ⛔ Exit if DB fails to connect in production
  }
}

module.exports = { connectDB /*, client */ }; // 'client' exported only if needed elsewhere
