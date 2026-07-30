const mongoose = require("mongoose");

const interpretationItemSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    record_ids: {
      type: [String],
      default: [],
    },
    calculation_ids: {
      type: [String],
      default: [],
    },
  },
  { _id: false }
);

const evidenceRefSchema = new mongoose.Schema(
  {
    record_id: {
      type: String,
      default: null,
      trim: true,
    },
    calculation_id: {
      type: String,
      default: null,
      trim: true,
    },
    note: {
      type: String,
      default: null,
      trim: true,
      maxlength: 1000,
    },
  },
  { _id: false }
);

const analysisSessionSchema = new mongoose.Schema(
  {
    dataset_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Dataset",
      required: true,
      index: true,
    },
    proposal_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AnalysisProposal",
      default: null,
      index: true,
    },
    created_by: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    calculation_type: {
      type: String,
      required: true,
      trim: true,
      enum: [
        "win_rate_by_owner",
        "win_rate_by_region",
        "stage_conversion",
        "average_cycle_time",
        "custom",
      ],
      default: "custom",
    },
    parameters: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    deterministic_result: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      default: {},
    },
    evidence_refs: {
      type: [evidenceRefSchema],
      default: [],
    },
    interpretation: {
      observations: {
        type: [interpretationItemSchema],
        default: [],
      },
      correlations: {
        type: [interpretationItemSchema],
        default: [],
      },
      hypotheses: {
        type: [interpretationItemSchema],
        default: [],
      },
    },
    final_user_notes: {
      type: String,
      trim: true,
      maxlength: 6000,
      default: null,
    },
    decision_confidence: {
      type: Number,
      min: 0,
      max: 100,
      default: null,
    },
    decision_owner: {
      type: String,
      trim: true,
      maxlength: 160,
      default: null,
    },
    decision_action: {
      type: String,
      trim: true,
      maxlength: 1200,
      default: null,
    },
    finalized_at: {
      type: Date,
      default: null,
    },
    user_verdict: {
      type: String,
      enum: ["pending", "accepted", "edited", "rejected"],
      default: "pending",
      trim: true,
      lowercase: true,
    },
    stale_status: {
      type: String,
      enum: ["fresh", "stale", "contradicted"],
      default: "fresh",
      trim: true,
      lowercase: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["draft", "saved", "stale", "contradicted"],
      default: "draft",
      trim: true,
      lowercase: true,
      index: true,
    },
    saved_at: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    collection: "analysis_sessions",
  }
);

analysisSessionSchema.index({ dataset_id: 1, created_at: -1 });
analysisSessionSchema.index({ dataset_id: 1, stale_status: 1 });
analysisSessionSchema.index({ dataset_id: 1, status: 1 });

analysisSessionSchema.set("toJSON", {
  transform: (_doc, ret) => {
    ret.session_id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("AnalysisSession", analysisSessionSchema);
