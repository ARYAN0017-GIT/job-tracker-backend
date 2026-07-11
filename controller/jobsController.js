import Job from "../model/Job.js";
import NodeCache from "node-cache";

// Initialize cache with a 5-minute Time-To-Live (TTL)
const jobCache = new NodeCache({ stdTTL: 300 });

// Helper function to wipe a specific user's cache when they change data
const clearUserCache = (userId) => {
  jobCache.del(`jobs_${userId}`);
};

export const getJobs = async (req, res, next) => {
  try {
    const cacheKey = `jobs_${req.user._id}`;
    const cachedJobs = jobCache.get(cacheKey);

    if (cachedJobs) {
      console.log(`⚡ Serving jobs from RAM cache for user ${req.user._id}`);
      return res.status(200).json(cachedJobs);
    }

    console.log(`🐢 Fetching jobs from MongoDB for user ${req.user._id}`);
    const jobs = await Job.find({ userId: req.user._id }).sort({
      createdAt: -1,
    });

    jobCache.set(cacheKey, jobs); // store for the next five minutes
    res.status(200).json(jobs);
  } catch (error) {
    next(error);
  }
};

export const createJobs = async (req, res, next) => {
  try {
    // Extracting incoming form Variable out of the HTTP request body payload
    const { company, role, status, location, source, dateApplied } = req.body;

    const newJob = await Job.create({
      company,
      role,
      status,
      location,
      source,
      userId: req.user._id,
      dateApplied,
    });

    clearUserCache(req.user._id);

    res.status(201).json(newJob);
  } catch (error) {
    next(error);
  }
};

export const getJobsbyId = async (req, res, next) => {
  try {
    const id = req.params.id;
    const job = await Job.findById(id);
    if (!job) {
      const error = new Error("Job application not found");
      error.status = 404;
      return next(error);
    }

    res.status(200).json(job);
  } catch (error) {
    next(error);
  }
};

export const updateJobs = async (req, res, next) => {
  try {
    const job = await Job.findById(req.params.id);

    if (!job) {
      const error = new Error("Job application not found");
      error.status = 404;
      return next(error);
    }

    if (!job.userId || job.userId.toString() !== req.user._id.toString()) {
      const error = new Error(
        "Not authorized to modify this user asset. (Legacy card)",
      );
      error.status = 403;
      return next(error);
    }

    const updatedJob = await Job.findByIdAndUpdate(req.params.id, req.body, {
      returnDocument: "after",
      runValidators: true,
    });

    clearUserCache(req.user._id);

    res.status(200).json(updatedJob);
  } catch (error) {
    next(error);
  }
};

export const deleteJobs = async (req, res, next) => {
  try {
    const job = await Job.findById(req.params.id);

    if (!job) {
      const error = new Error("Job application not found");
      error.status = 404;
      return next(error);
    }

    if (!job.userId || job.userId.toString() !== req.user._id.toString()) {
      const error = new Error(
        "Not authorized to purge this user asset. (Legacy card)",
      );
      error.status = 403;
      return next(error);
    }

    await job.deleteOne();

    clearUserCache(req.user._id);

    res.status(200).json({ message: "Job application cleared successfully" });
  } catch (error) {
    next(error);
  }
};
