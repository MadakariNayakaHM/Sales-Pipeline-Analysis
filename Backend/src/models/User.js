const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    full_name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Invalid email format"],
    },
    password_hash: {
      type: String,
      required: true,
    },
    timezone: {
      type: String,
      default: "UTC",
      trim: true,
      maxlength: 80,
    },
    currency: {
      type: String,
      default: "USD",
      uppercase: true,
      trim: true,
      minlength: 3,
      maxlength: 3,
    },
    organization_name: {
      type: String,
      trim: true,
      maxlength: 120,
      default: null,
    },
    is_active: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    collection: "users",
  }
);

userSchema.set("toJSON", {
  transform: (_doc, ret) => {
    ret.user_id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    delete ret.password_hash;
    return ret;
  },
});

module.exports = mongoose.model("User", userSchema);
