const mongoose = require("mongoose");

const datasetIssueSchema = new mongoose.Schema(
  {
    dataset_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Dataset",
      required: true,
      index: true,
    },
    row_index: {
      type: Number,
      required: true,
      min: 0,
    },
    issue_type: {
      type: String,
      enum: ["missing", "duplicate", "inconsistent", "malformed", "suspicious"],
      required: true,
      index: true,
    },
    field: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    record_key: {
      type: String,
      default: null,
      trim: true,
      maxlength: 120,
    },
    raw_record: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: false },
    collection: "dataset_issues",
  }
);

datasetIssueSchema.index({ dataset_id: 1, issue_type: 1 });

datasetIssueSchema.set("toJSON", {
  transform: (_doc, ret) => {
    ret.issue_id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("DatasetIssue", datasetIssueSchema);
