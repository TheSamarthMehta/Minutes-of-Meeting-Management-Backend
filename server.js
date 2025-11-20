import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { connectDB } from "./src/config/db.js";
import authRoutes from "./src/routes/authRoutes.js";
import staffRoutes from "./src/routes/staffRoutes.js";
import meetingTypeRoutes from "./src/routes/meetingTypeRoutes.js";
import meetingRoutes from "./src/routes/meetingRoutes.js";
import meetingMemberRoutes from "./src/routes/meetingMemberRoutes.js";
import meetingDocumentRoutes from "./src/routes/meetingDocumentRoutes.js";
import dashboardRoutes from "./src/routes/dashboardRoutes.js";
import uploadRoutes from "./src/routes/uploadRoutes.js";
import { initializeSchedulers, stopAllSchedulers } from "./src/utils/meetingScheduler.js";

dotenv.config();

const app = express();

// Minimal middleware
app.use(cors());
app.use(express.json());

// Health check route
app.get("/", (req, res) => {
  res.send("Backend server is running and connected to DB.");
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/staff", staffRoutes);
app.use("/api/meeting-types", meetingTypeRoutes);
app.use("/api/meetings", meetingRoutes);
app.use("/api/meeting-members", meetingMemberRoutes);
app.use("/api/meeting-documents", meetingDocumentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/upload", uploadRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: "Route not found" });
});

// Error handler
app.use((err, req, res, next) => {
  console.error(err);
  res
    .status(err.status || 500)
    .json({ success: false, message: err.message || "Internal Server Error" });
});

// Ensure DB is connected before starting server
await connectDB();

const PORT = process.env.PORT || 8800;
const server = app.listen(PORT, () => {
  console.log('='.repeat(70));
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📅 MOM Management System - Backend API`);
  console.log('='.repeat(70));
});

// Initialize intelligent meeting schedulers after server starts
const schedulerTasks = initializeSchedulers();
console.log('='.repeat(70));
console.log('✨ Intelligent Meeting Management System is ACTIVE');
console.log('🔄 Real-time status updates enabled');
console.log('⚡ Auto-sync every minute');
console.log('🎯 Active meeting monitoring every 30 seconds');
console.log('='.repeat(70));

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  stopAllSchedulers(schedulerTasks);
  server.close(() => {
    console.log('HTTP server closed');
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received: closing HTTP server');
  stopAllSchedulers(schedulerTasks);
  server.close(() => {
    console.log('HTTP server closed');
    process.exit(0);
  });
});
