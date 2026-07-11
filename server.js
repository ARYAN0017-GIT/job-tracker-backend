import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import jobRoutes from "./routes/jobsRoutes.js";
import errorHandler from "./middleware/errorHandler.js";
import mongoose from "mongoose";
import connectDB from "./db.js";
import authRoutes from "./routes/authRoutes.js";
import helmet from "helmet";
import mongoSanitize from "express-mongo-sanitize";
import rateLimit from "express-rate-limit";
import gmailAuthRoutes from "./routes/gmailAuthRoutes.js";

dotenv.config(); //intialise the dotenv

const app = express();
const PORT = process.env.PORT || 5000;

connectDB();

app.use(cors()); //talking b/w frontend and backend
app.use(express.json()); // parse incoming json payload

// 2. Helmet: Secures HTTP headers
app.use(helmet());

app.use((req, res, next) => {
  Object.defineProperty(req, "query", {
    value: { ...req.query },
    writable: true,
    configurable: true,
    enumerable: true,
  });
  next();
});

// 3. Mongo Sanitize: Prevents NoSQL Injection
app.use(mongoSanitize());

// 4. Rate Limiter: Prevents DDoS attacks
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    message:
      "Security Protocol Triggered: Too many requests from this IP. Please try again in 15 minutes.",
  },
});

app.use("/api", limiter);

app.get("/health", (req, res) => {
  const isConnected = mongoose.connection.readyState === 1;
  if (isConnected) {
    res.status(200).json({ status: "Healthy", database: "Connected" });
  } else {
    res.status(503).json({
      status: "Unhealthy",
      database: "Disconnected",
    });
  }
});

app.get("/api/test", (req, res) => {
  res.json({ message: "Server is alive!" });
});

app.use("/api/jobs", jobRoutes);
app.use("/api/auth", gmailAuthRoutes);
app.use("/api/auth", authRoutes);

// catch all middleware for non existent routes

app.use((req, res, next) => {
  const error = new Error(`Not Found - ${req.originalUrl}`);
  error.status = 404;
  next(error);
});

// global error handler

app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`Server is engineered and tracking on port ${PORT}`);
});
