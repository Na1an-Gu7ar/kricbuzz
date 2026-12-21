import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/auth.js';
import { chatRateLimiter } from '../middleware/rateLimiter.js';
import { validateBody, validateQuery } from '../middleware/validate.js';
import {
  listMatches,
  getMatchById,
  getMatchBalls,
} from '../controllers/matchController.js';
import {
  createPrediction,
  getMyPredictions,
  getLeaderboard,
} from '../controllers/predictionController.js';
import {
  getChatMessages,
  postChatMessage,
} from '../controllers/chatController.js';
import { askMatch } from '../controllers/askController.js';
import { simulateMatch } from '../controllers/adminController.js';

const router = Router();

const sinceQuerySchema = z.object({
  since: z.coerce.number().int().min(0).default(0),
});

const predictionSchema = z.object({
  innings: z.union([z.literal(1), z.literal(2)]),
  over: z.number().int().min(1).max(50),
  bucket: z.enum(['0-5', '6-10', '11+']),
});

const chatSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, 'Message cannot be empty')
    .max(300, 'Message cannot exceed 300 characters'),
});

const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Question is too short')
    .max(300, 'Question cannot exceed 300 characters'),
});

const simulateSchema = z.object({
  action: z.enum(['start', 'stop', 'reset', 'step']),
});

router.get('/', listMatches);
router.get('/:id', getMatchById);
router.get('/:id/balls', validateQuery(sinceQuerySchema), getMatchBalls);

router.post(
  '/:id/predictions',
  authenticate,
  validateBody(predictionSchema),
  createPrediction
);
router.get('/:id/predictions', authenticate, getMyPredictions);
router.get('/:id/leaderboard', getLeaderboard);

router.get('/:id/chat', getChatMessages);
router.post(
  '/:id/chat',
  authenticate,
  chatRateLimiter,
  validateBody(chatSchema),
  postChatMessage
);

router.post('/:id/ask', validateBody(askSchema), askMatch);

router.post(
  '/:id/simulate',
  authenticate,
  requireRole('admin'),
  validateBody(simulateSchema),
  simulateMatch
);

export default router;
