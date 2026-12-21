import mongoose from 'mongoose';

const predictionSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    innings: {
      type: Number,
      enum: [1, 2],
      required: true,
    },
    over: {
      type: Number,
      required: true,
      min: 1,
    },
    bucket: {
      type: String,
      enum: ['0-5', '6-10', '11+'],
      required: true,
    },
    points: {
      type: Number,
      default: null,
    },
    actualRuns: {
      type: Number,
      default: null,
    },
    status: {
      type: String,
      enum: ['pending', 'scored'],
      default: 'pending',
    },
  },
  { timestamps: true }
);

// Enforce at most one prediction per user per match, innings, and over
predictionSchema.index(
  { matchId: 1, userId: 1, innings: 1, over: 1 },
  { unique: true }
);
// Fast lookup when scoring all pending predictions for a completed over
predictionSchema.index({ matchId: 1, status: 1, innings: 1, over: 1 });
// Fast leaderboard aggregation
predictionSchema.index({ matchId: 1, userId: 1, points: 1 });

export const Prediction = mongoose.model('Prediction', predictionSchema);
