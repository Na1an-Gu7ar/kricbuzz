import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
    },
    seq: {
      type: Number,
      required: true,
    },
    innings: {
      type: Number,
      enum: [1, 2],
      required: true,
    },
    over: {
      type: Number,
      required: true, // 1-indexed over number (1..oversLimit)
    },
    ball: {
      type: Number,
      required: true, // 1..6 for legal balls; 0 or current legal ball count for extras
    },
    batter: {
      type: String,
      required: true,
    },
    nonStriker: {
      type: String,
      default: '',
    },
    bowler: {
      type: String,
      required: true,
    },
    runs: {
      type: Number,
      required: true, // Total runs scored on this delivery (batRuns + extras)
    },
    batRuns: {
      type: Number,
      default: 0,
    },
    extras: {
      type: Number,
      default: 0,
    },
    extraType: {
      type: String,
      enum: [null, 'wide', 'noball', 'bye', 'legbye'],
      default: null,
    },
    isLegal: {
      type: Boolean,
      required: true,
    },
    isWicket: {
      type: Boolean,
      default: false,
    },
    wicketType: {
      type: String,
      enum: [null, 'bowled', 'caught', 'lbw', 'runout', 'stumped'],
      default: null,
    },
    totalRuns: {
      type: Number,
      required: true,
    },
    scoreAfter: {
      type: Number,
      required: true,
    },
    wicketsAfter: {
      type: Number,
      required: true,
    },
    oversAfter: {
      type: String,
      required: true,
    },
    timestamp: {
      type: Date,
      default: Date.now,
    },
    commentary: {
      type: String,
      default: '',
    },
    commentaryStatus: {
      type: String,
      enum: ['pending', 'ready', 'fallback', 'failed'],
      default: 'pending',
    },
  },
  { timestamps: false }
);

// Unique sequence number per match + fast replay query index
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
// Fast over-level aggregation for prediction scoring and match stats
ballSchema.index({ matchId: 1, innings: 1, over: 1 });

export const Ball = mongoose.model('Ball', ballSchema);
