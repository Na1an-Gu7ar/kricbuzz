import { AppError } from '../utils/AppError.js';

const WINDOW_MS = 10_000;
const MAX_MESSAGES = 5;

// Map<userId, number[]> of timestamps in ms
const userTimestamps = new Map();

export function resetChatRateLimiter() {
  userTimestamps.clear();
}

export function chatRateLimiter(req, res, next) {
  if (!req.user?._id) {
    return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
  }

  const userId = String(req.user._id);
  const now = Date.now();
  const cutoff = now - WINDOW_MS;

  const existing = userTimestamps.get(userId) || [];
  const recent = existing.filter((ts) => ts > cutoff);

  if (recent.length >= MAX_MESSAGES) {
    const oldestInWindow = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((oldestInWindow + WINDOW_MS - now) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    userTimestamps.set(userId, recent);
    return next(
      new AppError(
        'Rate limit exceeded: maximum 5 messages per 10 seconds',
        429,
        'RATE_LIMITED'
      )
    );
  }

  recent.push(now);
  userTimestamps.set(userId, recent);
  next();
}
