import mongoose from 'mongoose';

const inningsStateSchema = new mongoose.Schema(
  {
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    runs: { type: Number, default: 0 },
    wickets: { type: Number, default: 0 },
    legalBalls: { type: Number, default: 0 },
    currentStriker: { type: String, default: '' },
    currentNonStriker: { type: String, default: '' },
    currentBowler: { type: String, default: '' },
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
    },
    teamA: {
      name: { type: String, required: true },
      shortName: { type: String, required: true },
    },
    teamB: {
      name: { type: String, required: true },
      shortName: { type: String, required: true },
    },
    status: {
      type: String,
      enum: ['upcoming', 'live', 'innings_break', 'completed'],
      default: 'live',
    },
    oversLimit: {
      type: Number,
      default: 20,
    },
    currentInnings: {
      type: Number,
      enum: [1, 2],
      default: 1,
    },
    targetScore: {
      type: Number,
      default: null,
    },
    innings1: {
      type: inningsStateSchema,
      default: () => ({
        battingTeam: 'Mumbai Strikers',
        bowlingTeam: 'Chennai Royals',
      }),
    },
    innings2: {
      type: inningsStateSchema,
      default: () => ({
        battingTeam: 'Chennai Royals',
        bowlingTeam: 'Mumbai Strikers',
      }),
    },
    resultText: {
      type: String,
      default: '',
    },
    // Atomic DB-backed sequence counter so sequence numbers never reset on restart
    lastSeq: {
      type: Number,
      default: 0,
    },
    isSimulating: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export const Match = mongoose.model('Match', matchSchema);
