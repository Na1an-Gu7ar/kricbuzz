import { Match } from '../models/Match.js';
import { ChatMessage } from '../models/ChatMessage.js';
import { AppError } from '../utils/AppError.js';
import { ensureDemoMatch } from '../utils/seedDemoMatch.js';
import { moderateChatMessage } from '../ai/moderationService.js';
import { wsManager } from '../websocket/wsServer.js';

export async function getChatMessages(req, res, next) {
  try {
    const { id } = req.params;
    const messages = await ChatMessage.find({ matchId: id })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    res.status(200).json({ messages: messages.reverse() });
  } catch (err) {
    next(err);
  }
}

export async function postChatMessage(req, res, next) {
  try {
    const { id } = req.params;
    const text = req.body.text.trim();

    if (id === 'demo') {
      await ensureDemoMatch();
    }

    const match = await Match.findOne({ matchId: id }).lean();
    if (!match) {
      throw new AppError(`Match '${id}' not found`, 404, 'MATCH_NOT_FOUND');
    }

    // Moderate before persisting or broadcasting
    const moderation = await moderateChatMessage(text);
    if (!moderation.allowed) {
      throw new AppError(
        moderation.reason || 'Message rejected by moderation',
        422,
        'MODERATION_REJECTED'
      );
    }

    const messageDoc = await ChatMessage.create({
      matchId: id,
      userId: req.user._id,
      userName: req.user.name,
      userRole: req.user.role,
      text,
    });

    const message = messageDoc.toObject();

    // Broadcast to all connected match WebSocket clients
    wsManager.broadcastEvent(id, {
      type: 'chat',
      message,
    });

    res.status(201).json({ message });
  } catch (err) {
    next(err);
  }
}
