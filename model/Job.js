import mongoose from "mongoose";

const jobSchema = new mongoose.Schema(
  {
    company: {
      type: String,
      required: [true, "Company name is required"],
      trim: true,
    },
    role: {
      type: String,
      required: [true, "Job role is required"],
      trim: true,
    },
    status: {
      type: String,
      required: [true, "Job status is required"],
      enum: {
        values: ["applied", "interview", "offer", "rejected"],
        message: "{value} is not valid job status",
      },
      default: "applied",
    },
    location: {
      type: String,
      required: [true, "Location is required"],
      trim: true,
    },
    source: {
      type: String,
      enum: ["manual", "gmail"],
      default: "manual",
    },

    dateApplied: {
      type: Date,
      default: Date.now,
    },

    userId: {
      type: String,
      required: [true, "User ID ownership is required for multi-user tracking"],
    },
  },
  {
    timestamps: true,
  },
);

jobSchema.index({ userId: 1, status: 1 });

const Job = mongoose.model("Job", jobSchema);

export default Job;
