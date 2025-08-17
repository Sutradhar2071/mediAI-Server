// server.js
const express = require("express");
const cors = require("cors");
require("dotenv").config();

const { connectDB, client } = require("./db");
const { ObjectId } = require("mongodb");

const app = express();
const port = process.env.PORT || 5000;

const stripe = require("stripe")(process.env.STRIPE_SECRET_KEY);

import admin from "firebase-admin";

const serviceAccount = JSON.parse(process.env.FIREBASE_CONFIG);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});



// Middleware
app.use(cors());
app.use(express.json());

// custom middlewares
const verifyFBToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).send({ message: "unauthorized access" });
  }
  const token = authHeader.split(" ")[1];
  if (!token) {
    return res.status(401).send({ message: "unauthorized access" });
  }

  // verify the token
  try {
    const decoded = await admin.auth().verifyIdToken(token);
    req.decoded = decoded;
    next();
  } catch (error) {
    return res.status(403).send({ message: "forbidden access" });
  }
};

// Test Route
app.get("/", (req, res) => {
  res.send("MCMS Server Running with MongoDB Native Driver");
});

async function startServer() {
  const db = await connectDB();

  // Collections
  const usersCollection = db.collection("users");
  const campsCollection = db.collection("camps");
  const feedbackCollection = db.collection("feedbacks");
  const participantsCollection = db.collection("participants");
  const paymentsCollection = db.collection("payments");

  // GET top 6 popular camps by participantCount
  app.get("/api/camps/popular", async (req, res) => {
    try {
      const popularCamps = await campsCollection
        .find()
        .sort({ participantCount: -1 })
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

  app.post("/api/feedback", async (req, res) => {
    const feedbackCollection = db.collection("feedbacks"); // db থেকে collection নেওয়া

    const { participantEmail, campId, rating, comment, date } = req.body;

    console.log("Received feedback:", req.body);

    // Basic validation
    if (
      !participantEmail ||
      !campId ||
      !rating ||
      typeof rating !== "number" ||
      !comment
    ) {
      return res.status(400).json({ error: "Invalid feedback data" });
    }

    const feedbackDoc = {
      participantEmail,
      campId,
      rating,
      comment,
      date: date ? new Date(date) : new Date(),
    };

    try {
      const result = await feedbackCollection.insertOne(feedbackDoc);
      console.log("Feedback inserted:", result.insertedId);
      res.status(201).json({ success: true, insertedId: result.insertedId });
    } catch (error) {
      console.error("Insert feedback error:", error);
      res.status(500).json({ error: "Failed to submit feedback" });
    }
  });

  app.get("/api/feedbacks", async (req, res) => {
    try {
      const feedbackCollection = db.collection("feedbacks");
      const feedbacks = await feedbackCollection.find().toArray();
      res.status(200).json(feedbacks);
    } catch (error) {
      console.error("Failed to fetch feedbacks:", error);
      res.status(500).json({ error: "Failed to fetch feedbacks" });
    }
  });

  // Example Express Route (Node.js)

  app.get("/api/dashboard/overview", async (req, res) => {
    try {
      const totalCamps = await campsCollection.estimatedDocumentCount();
      const totalDoctors = await usersCollection.countDocuments({
        role: "doctor",
      });
      const totalParticipants =
        await participantsCollection.estimatedDocumentCount();
      const totalUsers = await usersCollection.estimatedDocumentCount();

      res.json({
        totalCamps,
        totalDoctors,
        totalParticipants,
        totalUsers,
      });
    } catch (err) {
      console.error("Failed to fetch dashboard stats", err);
      res.status(500).json({ message: "Internal server error" });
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

  // POST: Register Participant
  app.post("/api/participants", async (req, res) => {
    try {
      const participant = req.body;

      const requiredFields = [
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

      const isValid = requiredFields.every((field) => participant[field]);
      if (!isValid) {
        return res.status(400).send({ error: "All fields are required." });
      }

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

  // GET all registered camps for a specific participant by email
  app.get("/api/participants/by-email/:email", verifyFBToken, async (req, res) => {
    const email = req.params.email;

    try {
      const result = await participantsCollection
        .find({ participantEmail: email })
        .toArray();

      res.send(result);
    } catch (error) {
      console.error("Failed to fetch participant's camps:", error);
      res.status(500).send({ message: "Internal server error" });
    }
  });

  // PATCH: Update user profile by email
  app.patch("/api/users/:email", async (req, res) => {
    try {
      const email = req.params.email;
      let updatedData = req.body;

      if (updatedData._id) {
        delete updatedData._id;
      }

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

  // GET: Participants by email (again, optional duplicate)
  app.get("/api/participants/by-email/:email", verifyFBToken, async (req, res) => {
    const email = req.params.email;

    try {
      const result = await participantsCollection
        .find({ participantEmail: email })
        .toArray();
      res.send(result);
    } catch (error) {
      console.error("Failed to fetch participant data:", error);
      res.status(500).send({ message: "Internal Server Error" });
    }
  });

  app.get("/participants/by-email/:email", async (req, res) => {
    const email = req.params.email;
    try {
      const participant = await participantsCollection.findOne({ email });
      if (participant) {
        res.send(participant);
      } else {
        res.status(404).send({ message: "Participant not found" });
      }
    } catch (error) {
      res.status(500).send({ message: "Server error", error });
    }
  });

  // // server.js এ এই রুটটি যোগ করুন
  // app.get("/api/participants", async (req, res) => {
  //   try {
  //     const { email } = req.query;

  //     if (!email) {
  //       return res.status(400).json({ error: "Email parameter is required" });
  //     }

  //     const result = await participantsCollection
  //       .find({ participantEmail: email })
  //       .toArray();

  //     res.json(result);
  //   } catch (error) {
  //     console.error("Error fetching participants:", error);
  //     res.status(500).json({ error: "Internal server error" });
  //   }
  // });

  app.get("/api/participants", async (req, res) => {
    try {
      const { email } = req.query;

      let query = {};
      if (email) {
        query.participantEmail = email;
      }
      // যদি email না আসে, তাহলে query খালি থাকবে, অর্থাৎ সব ডকুমেন্ট আসবে

      const result = await participantsCollection.find(query).toArray();

      res.json(result);
    } catch (error) {
      console.error("Error fetching participants:", error);
      res.status(500).json({ error: "Internal server error" });
    }
  });

  // ✅ Get participants by organizer email
  app.get("/api/participants/organizer/:email", async (req, res) => {
    try {
      const email = req.params.email;

      const result = await participantsCollection
        .find({ organizerEmail: email })
        .toArray();

      res.json(result); // Always return array (even if empty)
    } catch (error) {
      console.error("Error fetching organizer participants:", error);
      res.status(500).json({
        error: "Internal server error",
        details: error.message,
      });
    }
  });

  app.delete("/api/participants/:id", async (req, res) => {
    const id = req.params.id;
    try {
      const result = await participantsCollection.deleteOne({
        _id: new ObjectId(id),
      });
      if (result.deletedCount === 1) {
        res.send({ success: true });
      } else {
        res.status(404).send({ message: "Participant not found" });
      }
    } catch (error) {
      console.error("Error deleting participant:", error);
      res.status(500).send({ message: "Internal Server Error" });
    }
  });

  // Get single participant registration by ID
  app.get("/api/participants/:id", async (req, res) => {
    try {
      const id = req.params.id;

      const result = await client
        .db("mcms")
        .collection("participants")
        .findOne({ _id: new ObjectId(id) });

      if (!result) {
        return res.status(404).send({ message: "Participant not found" });
      }

      res.send(result);
    } catch (error) {
      res.status(500).send({ message: "Failed to fetch participant", error });
    }
  });

  app.get("/api/participant/camp/:id", async (req, res) => {
    const id = req.params.id;
    try {
      const camp = await participantsCollection.findOne({
        _id: new ObjectId(id),
      });
      if (!camp) return res.status(404).send({ message: "Not found" });
      res.send(camp);
    } catch (err) {
      console.error(err);
      res.status(500).send({ message: "Server error" });
    }
  });

  app.post("/api/create-payment-intent", async (req, res) => {
    const { price } = req.body;
    if (!price || price <= 0) {
      return res.status(400).send({ error: "Invalid price" });
    }

    const amount = parseInt(price * 100);

    try {
      const paymentIntent = await stripe.paymentIntents.create({
        amount: amount,
        currency: "usd",
        payment_method_types: ["card"],
      });

      res.send({ clientSecret: paymentIntent.client_secret });
    } catch (error) {
      console.error("Stripe error:", error);
      res.status(500).send({ error: error.message });
    }
  });

  app.put("/api/participant/camp/:id/pay", async (req, res) => {
    const id = req.params.id;
    const { transactionId } = req.body;

    try {
      const result = await participantsCollection.updateOne(
        { _id: new ObjectId(id) },
        {
          $set: {
            isPaid: true,
            paymentConfirmed: true,
            transactionId,
          },
        }
      );
      res.send({ success: result.modifiedCount > 0 });
    } catch (err) {
      console.error(err);
      res.status(500).send({ message: "Payment update failed" });
    }
  });

  app.post("/api/payments", async (req, res) => {
    const payment = req.body;
    payment.paymentDate = new Date();
    try {
      const result = await paymentsCollection.insertOne(payment);
      res.status(201).send(result);
    } catch (err) {
      console.error("Payment save failed", err);
      res.status(500).send({ message: "Failed to save payment" });
    }
  });

  app.get("/api/payments", verifyFBToken, async (req, res) => {
    const email = req.query.email;
    if (!email) return res.status(400).json({ message: "Email is required" });
    try {
      const payments = await paymentsCollection
        .find({ email: email })
        .sort({ date: -1 })
        .toArray();
      res.json(payments);
    } catch {
      res.status(500).json({ message: "Failed to fetch payments" });
    }
  });

  // POST payment record (used in CheckOutForm)
  app.post("/api/payments", async (req, res) => {
    const payment = req.body;
    payment.paymentDate = new Date();

    try {
      const result = await paymentsCollection.insertOne(payment);
      res.status(201).send(result);
    } catch (err) {
      console.error("Payment save failed", err);
      res.status(500).send({ message: "Failed to save payment" });
    }
  });

  // GET user by email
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

  // PATCH: Increase participant count by 1 for camp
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

  // GET camps organized by a specific organizer
  app.get("/api/camps/organizer/:email", verifyFBToken, async (req, res) => {
    const email = req.params.email;

    try {
      const result = await campsCollection
        .find({ organizerEmail: email })
        .toArray();
      res.send(result);
    } catch (error) {
      console.error("Failed to fetch organizer's camps:", error);
      res.status(500).send({ message: "Server error while fetching camps." });
    }
  });

  // DELETE a camp by campId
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

  // PATCH: Update camp by campId
  app.patch("/api/camps/update-camp/:campId", async (req, res) => {
    const { campId } = req.params;
    const updateData = { ...req.body };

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

  // GET all users
  app.get("/api/users", verifyFBToken, async (req, res) => {
    try {
      const users = await usersCollection.find().toArray();
      res.send(users);
    } catch (error) {
      res
        .status(500)
        .send({ error: "Failed to fetch users", message: error.message });
    }
  });

  // POST create user
  app.post("/api/users", async (req, res) => {
    const user = req.body;

    const existingUser = await usersCollection.findOne({ email: user.email });
    if (existingUser) {
      return res.send({ message: "User already exists" });
    }

    if (!user.role) {
      user.role = "participant";
    }

    const result = await usersCollection.insertOne(user);
    res.send(result);
  });

  // GET user role by email
  app.get("/api/users/role/:email", async (req, res) => {
    const email = req.params.email;

    try {
      const user = await usersCollection.findOne({ email });

      if (!user) {
        return res.status(404).send({ role: null, message: "User not found" });
      }

      res.send({ role: user.role || "participant" });
    } catch (error) {
      console.error("Error fetching user role:", error);
      res.status(500).send({ role: null, message: "Server error" });
    }
  });

  // PATCH update user role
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

  // GET all available camps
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

  // GET single camp by ID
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

  // POST add new camp
  app.post("/api/camps", async (req, res) => {
    try {
      const camp = req.body;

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

      camp.participantCount = 0;

      const result = await campsCollection.insertOne(camp);
      res.status(201).send(result);
    } catch (error) {
      res
        .status(500)
        .send({ error: "Internal server error", message: error.message });
    }
  });

  // Start server
  app.listen(port, () => {
    console.log(`🚀 Server listening on port ${port}`);
  });
}

startServer();

// Gracefully close DB connection on exit
process.on("SIGINT", async () => {
  // await client.close();
  console.log("🛑 MongoDB connection closed");
  process.exit(0);
});
