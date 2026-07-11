import mongoose, { Schema } from "mongoose";
import bcrypt from "bcrypt";

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: [true, "Password is required"],
      minlength: [6, "Password must be atleast 6 characters long"],
    },
  },
  {
    timestamps: true,
  },
);

userSchema.pre("save", async function () {
  // Only hash the password if it has been modified or is brand new
  if (!this.isModified("password")) return;

  try {
    // Generate a random cryptographic salt with 10 rounds
    const salt = await bcrypt.genSalt(10);

    // Overwrite the plaintext password with the secure hashed string
    this.password = await bcrypt.hash(this.password, salt);
  } catch (error) {
    throw error;
  }
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const User = mongoose.model("User", userSchema);

export default User;
