const mongoose = require("mongoose");

const validStages = ["Discovery", "Proposal", "Negotiation", "Won", "Lost"];

const dealSchema = new mongoose.Schema(
  {
    dataset_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Dataset",
      required: true,
      index: true,
    },
    deal_id: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    deal_name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    stage: {
      type: String,
      required: true,
      enum: validStages,
      trim: true,
    },
    created_at: {
      type: Date,
      required: true,
    },
    closed_at: {
      type: Date,
      default: null,
      validate: {
        validator: function validateClosedAt(value) {
          if (!value) {
            return true;
          }
          return value > this.created_at;
        },
        message: "closed_at must be after created_at",
      },
    },
    owner: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    region: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
  },
  {
    timestamps: { createdAt: "ingested_at", updatedAt: "updated_at" },
    collection: "deals",
  }
);

dealSchema.index({ dataset_id: 1, deal_id: 1 }, { unique: true });
dealSchema.index({ dataset_id: 1, stage: 1 });
dealSchema.index({ dataset_id: 1, owner: 1 });
dealSchema.index({ dataset_id: 1, region: 1 });

dealSchema.set("toJSON", {
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

module.exports = mongoose.model("Deal", dealSchema);
