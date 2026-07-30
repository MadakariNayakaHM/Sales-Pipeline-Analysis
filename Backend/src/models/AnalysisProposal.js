const mongoose = require("mongoose");

const analysisProposalSchema = new mongoose.Schema(
  {
    dataset_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Dataset",
      required: true,
      index: true,
    },
    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 180,
    },
    analysis_type: {
      type: String,
      required: true,
      enum: [
        "win_rate_by_owner",
        "win_rate_by_region",
        "stage_conversion",
        "average_cycle_time",
      ],
      index: true,
    },
    reasoning: {
      type: String,
      required: true,
      trim: true,
      maxlength: 4000,
    },
    required_fields: {
      type: [String],
      default: [],
    },
    status: {
      type: String,
      enum: ["proposed", "approved", "rejected", "expired"],
      default: "proposed",
      trim: true,
      lowercase: true,
      index: true,
    },
    approved_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    approved_at: {
      type: Date,
      default: null,
    },
    rejection_reason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
    rejected_at: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    collection: "analysis_proposals",
  }
);

analysisProposalSchema.index({ dataset_id: 1, status: 1, created_at: -1 });

analysisProposalSchema.set("toJSON", {
  transform: (_doc, ret) => {
    ret.proposal_id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("AnalysisProposal", analysisProposalSchema);
