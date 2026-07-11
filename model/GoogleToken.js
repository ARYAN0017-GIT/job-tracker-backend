import mongoose from "mongoose";

const GoogleTokenSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
    },
    access_token: {
      type: String,
      required: true,
    },
    refresh_token: {
      type: String,
      required: true,
    },
    scope: {
      type: String,
    },
    token_type: {
      type: String,
    },
    expiry_date: {
      type: Number,
    },
  },
  { timestamps: true },
);

export default mongoose.model("GoogleToken", GoogleTokenSchema);
