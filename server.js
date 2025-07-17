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

  // ১. Feedback Collection
  const feedbackCollection = db.collection("feedbacks");

  // GET top 6 popular camps by participantCount
  app.get("/api/camps/popular", async (req, res) => {
    try {
      const popularCamps = await campsCollection
        .find()
        .sort({ participantCount: -1 }) // descending order by participantCount
        .limit(6)
        .toArray();
      res.send(popularCamps);
    } catch (error) {
      console.error(error);
      res.status(500).send({ message: "Failed to fetch popular camps" });
    }
  });

  // POST feedback
  app.post("/api/feedbacks", async (req, res) => {
    const feedback = req.body;
    console.log("📥 Incoming feedback:", feedback);

    // Validate required fields
    if (!feedback.campId || !feedback.participantId || !feedback.rating) {
      return res.status(400).send({ message: "Missing required fields" });
    }

    feedback.date = new Date();

    try {
      const result = await feedbackCollection.insertOne(feedback);
      res.status(201).send(result);
    } catch (error) {
      res.status(500).send({ message: "Failed to save feedback" });
    }
  });

  // GET feedbacks by campId
  app.get("/api/camps/:id/feedbacks", async (req, res) => {
    const campId = req.params.id;

    try {
      const feedbacks = await feedbackCollection.find({ campId }).toArray();
      res.send(feedbacks);
    } catch (error) {
      res.status(500).send({ message: "Failed to fetch feedbacks" });
    }
  });

  // ✅ POST: Register Participant
  app.post("/api/participants", async (req, res) => {
    try {
      const participant = req.body;

      // Validate essential fields
      const required = [
        "campId",
        "campName",
        "campFees",
        "location",
        "doctor",
        "participantName",
        "participantEmail",
        "age",
        "phone",
        "gender",
        "emergencyContact",
      ];

      const isValid = required.every((field) => participant[field]);
      if (!isValid) {
        return res.status(400).send({ error: "All fields are required." });
      }

      // Insert participant to DB
      const participantsCollection = db.collection("participants");
      const result = await participantsCollection.insertOne({
        ...participant,
        joinDate: new Date(),
      });

      res.status(201).send(result);
    } catch (error) {
      console.error("Error saving participant:", error);
      res.status(500).send({ message: "Failed to register participant" });
    }
  });

  // GET all registered camps for a specific participant
  app.get("/api/participants/by-email/:email", async (req, res) => {
    const email = req.params.email;

    try {
      const participantsCollection = db.collection("participants");
      const result = await participantsCollection
        .find({ participantEmail: email })
        .toArray();

      res.send(result);
    } catch (error) {
      console.error("❌ Failed to fetch participant's camps:", error);
      res.status(500).send({ message: "Internal server error" });
    }
  });

  app.patch("/api/users/:email", async (req, res) => {
    try {
      const email = req.params.email;
      let updatedData = req.body;

      // ❌ Remove _id if exists in update payload
      if (updatedData._id) {
        delete updatedData._id;
      }

      console.log("UPDATE Request for:", email, updatedData); // Debug log

      if (!updatedData || Object.keys(updatedData).length === 0) {
        return res
          .status(400)
          .send({ message: "No data provided for update." });
      }

      const result = await usersCollection.updateOne(
        { email },
        { $set: updatedData }
      );

      if (result.matchedCount === 0) {
        return res.status(404).send({ message: "User not found." });
      }

      if (result.modifiedCount === 0) {
        return res.send({ message: "No changes made." });
      }

      res.send({ message: "User profile updated successfully." });
    } catch (error) {
      console.error("PATCH /api/users/:email error:", error);
      res.status(500).send({ error: "Internal server error" });
    }
  });

  //   app.patch("/api/users/:email", async (req, res) => {
  //     const email = req.params.email;
  //     const updatedInfo = req.body;

  //     try {
  //       const result = await usersCollection.updateOne(
  //         { email: email },
  //         { $set: updatedInfo }
  //       );

  //       if (result.modifiedCount > 0) {
  //         res.send({ message: "User profile updated successfully" });
  //       } else {
  //         res.status(404).send({ message: "No changes made or user not found" });
  //       }
  //     } catch (error) {
  //       console.error("Profile update failed:", error);
  //       res.status(500).send({ message: "Internal Server Error" });
  //     }
  //   });

  // ✅ GET: Participants by email
  app.get("/api/participants/by-email/:email", async (req, res) => {
    const email = req.params.email;

    try {
      const participantsCollection = db.collection("participants");
      const result = await participantsCollection
        .find({ participantEmail: email })
        .toArray();
      res.send(result);
    } catch (error) {
      console.error("Failed to fetch participant data:", error);
      res.status(500).send({ message: "Internal Server Error" });
    }
  });

  app.get("/api/users/:email", async (req, res) => {
    const email = req.params.email;

    try {
      const user = await usersCollection.findOne({ email });

      if (!user) {
        return res.status(404).send({ message: "User not found" });
      }

      res.send(user);
    } catch (error) {
      console.error("Failed to fetch user:", error);
      res.status(500).send({ message: "Internal Server Error" });
    }
  });

  // ✅ PATCH: Increase participant count by 1
  app.patch("/api/camps/:id/increase-count", async (req, res) => {
    const campId = req.params.id;

    try {
      const result = await campsCollection.updateOne(
        { _id: new ObjectId(campId) },
        { $inc: { participantCount: 1 } }
      );

      if (result.modifiedCount === 0) {
        return res.status(404).send({ message: "Camp not found" });
      }

      res.send({ message: "Participant count increased" });
    } catch (error) {
      console.error("Failed to update participant count:", error);
      res.status(500).send({ message: "Internal server error" });
    }
  });

  // PATCH: /api/users/:email
  //   app.patch("/api/users/:email", async (req, res) => {
  //     const email = req.params.email;
  //     const updateDoc = {
  //       $set: {
  //         name: req.body.name,
  //         photo: req.body.photo,
  //         contact: req.body.contact,
  //       },
  //     };

  //     const result = await usersCollection.updateOne({ email }, updateDoc);
  //     res.send(result);
  //   });

  // Assuming you have `campsCollection` for MongoDB

  app.get("/api/camps/organizer/:email", async (req, res) => {
    const email = req.params.email;

    try {
      const result = await campsCollection
        .find({ organizerEmail: email })
        .toArray();
      res.send(result);
    } catch (err) {
      console.error("❌ Failed to fetch organizer's camps:", err);
      res.status(500).send({ message: "Server error while fetching camps." });
    }
  });

  app.delete("/api/camps/:campId", async (req, res) => {
    const { campId } = req.params;
    try {
      const result = await campsCollection.deleteOne({
        _id: new ObjectId(campId),
      });
      if (result.deletedCount > 0) {
        return res.send({ message: "Camp deleted successfully" });
      } else {
        return res.status(404).send({ message: "Camp not found" });
      }
    } catch (error) {
      console.error("Delete camp error:", error);
      res.status(500).send({ message: "Internal Server Error" });
    }
  });

  app.patch("/api/camps/update-camp/:campId", async (req, res) => {
    const { campId } = req.params;
    const updateData = { ...req.body };

    // Remove _id from update data if present
    if (updateData._id) {
      delete updateData._id;
    }

    try {
      const result = await campsCollection.updateOne(
        { _id: new ObjectId(campId) },
        { $set: updateData }
      );

      if (result.modifiedCount > 0) {
        res.send({
          message: "Camp updated successfully",
          modifiedCount: result.modifiedCount,
        });
      } else {
        res.status(404).send({
          message: "Camp not found or no changes made",
          modifiedCount: result.modifiedCount,
        });
      }
    } catch (error) {
      console.error("Update camp error:", error);
      res
        .status(500)
        .send({ message: "Internal Server Error", error: error.message });
    }
  });

  //   app.patch("/api/camps/update-camp/:campId", async (req, res) => {
  //     const { campId } = req.params;
  //     const updateData = req.body;

  //     try {
  //       const result = await campsCollection.updateOne(
  //         { _id: new ObjectId(campId) },
  //         { $set: updateData }
  //       );

  //       if (result.modifiedCount > 0) {
  //         return res.send({ message: "Camp updated successfully" });
  //       } else {
  //         return res
  //           .status(404)
  //           .send({ message: "Camp not found or no changes made" });
  //       }
  //     } catch (error) {
  //       console.error("Update camp error:", error);
  //       res.status(500).send({ message: "Internal Server Error" });
  //     }
  //   });

  //   // ✅ GET all users (example)
  //   app.get("/api/users", async (req, res) => {
  //     const users = await usersCollection.find().toArray();
  //     res.send(users);
  //   });

  // ✅ GET: All Users
  app.get("/api/users", async (req, res) => {
    try {
      const users = await usersCollection.find().toArray();
      res.send(users);
    } catch (error) {
      res
        .status(500)
        .send({ error: "Failed to fetch users", message: error.message });
    }
  });

  app.post("/api/users", async (req, res) => {
    const user = req.body;

    const existingUser = await usersCollection.findOne({ email: user.email });
    if (existingUser) {
      return res.send({ message: "User already exists" });
    }

    if (!user.role) {
      user.role = "participant"; // default role
    }

    const result = await usersCollection.insertOne(user);
    res.send(result);
  });

  // ✅ GET user role by email
  app.get("/api/users/role/:email", async (req, res) => {
    const email = req.params.email;

    try {
      const user = await usersCollection.findOne({ email });

      if (!user) {
        return res.status(404).send({ role: null, message: "User not found" });
      }

      res.send({ role: user.role || "participant" }); // Default fallback if role is missing
    } catch (error) {
      console.error("Error fetching user role:", error);
      res.status(500).send({ role: null, message: "Server error" });
    }
  });

  // PATCH: Update user role
  app.patch("/api/users/role/:email", async (req, res) => {
    const email = req.params.email;
    const { role } = req.body;

    try {
      const result = await usersCollection.updateOne(
        { email },
        { $set: { role } }
      );

      if (result.modifiedCount === 0) {
        return res.status(404).send({ message: "User not found or role same" });
      }

      res.send({ message: "User role updated successfully" });
    } catch (error) {
      console.error("Role update failed:", error);
      res.status(500).send({ message: "Internal server error" });
    }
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
