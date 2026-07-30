const mongoose = require("mongoose");

const datasetProfileSchema = new mongoose.Schema(
  {
    dataset_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Dataset",
      required: true,
      index: true,
    },
    profile_version: {
      type: Number,
      default: 1,
      min: 1,
    },
    generated_at: {
      type: Date,
      default: Date.now,
    },
    quality: {
      missing_count: { type: Number, default: 0, min: 0 },
      duplicate_count: { type: Number, default: 0, min: 0 },
      malformed_count: { type: Number, default: 0, min: 0 },
      unknown_stage_count: { type: Number, default: 0, min: 0 },
    },
    stage_distribution: {
      type: Map,
      of: Number,
      default: {},
    },
    amount_stats: {
      min: { type: Number, default: 0 },
      max: { type: Number, default: 0 },
      mean: { type: Number, default: 0 },
      median: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
    },
    coverage: {
      owner_count: { type: Number, default: 0, min: 0 },
      region_count: { type: Number, default: 0, min: 0 },
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: null,
    },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: false },
    collection: "dataset_profiles",
  }
);

datasetProfileSchema.index({ dataset_id: 1, generated_at: -1 });

datasetProfileSchema.set("toJSON", {
  transform: (_doc, ret) => {
    ret.profile_id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("DatasetProfile", datasetProfileSchema);
