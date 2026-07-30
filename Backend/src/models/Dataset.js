const mongoose = require("mongoose");

const datasetSchema = new mongoose.Schema(
  {
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    source_type: {
      type: String,
      enum: ["csv", "json", "manual"],
      default: "csv",
      trim: true,
      lowercase: true,
    },
    status: {
      type: String,
      enum: ["uploaded", "validated", "profiled", "archived"],
      default: "uploaded",
      trim: true,
      lowercase: true,
    },
    schema_version: {
      type: String,
      default: "v1",
      trim: true,
      maxlength: 30,
    },
    parent_dataset_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Dataset",
      default: null,
      index: true,
    },
    version_number: {
      type: Number,
      default: 1,
      min: 1,
    },
    total_rows: {
      type: Number,
      default: 0,
      min: 0,
    },
    valid_rows: {
      type: Number,
      default: 0,
      min: 0,
    },
    invalid_rows: {
      type: Number,
      default: 0,
      min: 0,
    },
    import_notes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: null,
    },
    uploaded_at: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    collection: "datasets",
  }
);

datasetSchema.set("toJSON", {
  transform: (_doc, ret) => {
    ret.dataset_id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Dataset", datasetSchema);
