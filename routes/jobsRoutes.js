import express from "express";
import {
  getJobs,
  updateJobs,
  deleteJobs,
  createJobs,
  getJobsbyId,
} from "../controller/jobsController.js";
import { protect } from "../middleware/auth.js";

const router = express.Router();

router.get("/", protect, getJobs);
router.get("/:id", protect, getJobsbyId);
router.post("/", protect, createJobs);
router.put("/:id", protect, updateJobs);
router.delete("/:id", protect, deleteJobs);

export default router;
