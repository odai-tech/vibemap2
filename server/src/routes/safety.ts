import type { App } from '../lib/http.ts';
import { HttpError } from '../lib/http.ts';
import { q, transaction } from '../lib/db.ts';
import { newId, requireAuth } from '../lib/auth.ts';
import { rateLimit } from '../lib/ratelimit.ts';
import { asRecord, oneOf, optStr, str } from '../lib/validate.ts';
import { blockedUsersList, pairKey, userRow } from '../lib/repo.ts';
import { REPORT_REASONS, REPORT_TARGETS } from '../../../shared/types.ts';

function ensureReportTargetExists(targetType: string, targetId: string, userId: string): void {
  if (targetType === 'pin') {
    if (!q('SELECT 1 AS x FROM pins WHERE id = ? AND deleted = 0').get(targetId)) {
      throw new HttpError(404, 'Pin not found');
    }
  } else if (targetType === 'user') {
    if (targetId === userId) throw new HttpError(400, 'You cannot report yourself');
    if (!userRow(targetId)) throw new HttpError(404, 'User not found');
  } else if (targetType === 'message') {
    if (!q('SELECT 1 AS x FROM messages WHERE id = ?').get(targetId)) {
      throw new HttpError(404, 'Message not found');
    }
  } else if (targetType === 'dm') {
    const row = q('SELECT a, b FROM dm_messages WHERE id = ?').get(targetId) as { a: string; b: string } | undefined;
    if (!row || (row.a !== userId && row.b !== userId)) {
      throw new HttpError(404, 'Message not found');
    }
  }
}

export function safetyRoutes(app: App): void {
  app.get('/api/me/blocks', (ctx) => {
    const userId = requireAuth(ctx);
    return { blocks: blockedUsersList(userId) };
  });

  app.post('/api/users/:id/block', (ctx) => {
    const userId = requireAuth(ctx);
    const targetId = ctx.params.id;
    if (targetId === userId) throw new HttpError(400, 'You cannot block yourself');
    if (!userRow(targetId)) throw new HttpError(404, 'User not found');

    const [a, b] = pairKey(userId, targetId);
    const now = Date.now();
    transaction(() => {
      q('INSERT OR IGNORE INTO user_blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)').run(
        userId,
        targetId,
        now,
      );
      q('DELETE FROM friendships WHERE a = ? AND b = ?').run(a, b);
      // Remove mutual pin memberships where one of them is the host.
      q(
        `DELETE FROM pin_members WHERE user_id = ? AND pin_id IN (SELECT id FROM pins WHERE author_id = ?)`,
      ).run(targetId, userId);
      q(
        `DELETE FROM pin_members WHERE user_id = ? AND pin_id IN (SELECT id FROM pins WHERE author_id = ?)`,
      ).run(userId, targetId);
    });
    return { ok: true };
  });

  app.delete('/api/users/:id/block', (ctx) => {
    const userId = requireAuth(ctx);
    q('DELETE FROM user_blocks WHERE blocker_id = ? AND blocked_id = ?').run(userId, ctx.params.id);
    return { ok: true };
  });

  app.post('/api/reports', (ctx) => {
    const userId = requireAuth(ctx);
    rateLimit(`report:${userId}`, 15, 10 * 60_000);
    const body = asRecord(ctx.body);
    const targetType = oneOf(body.targetType, 'targetType', REPORT_TARGETS);
    const targetId = str(body.targetId, 'targetId', { min: 1, max: 80 });
    const reason = oneOf(body.reason, 'reason', REPORT_REASONS);
    const details = optStr(body.details, 'details', { max: 400 });

    ensureReportTargetExists(targetType, targetId, userId);

    const existing = q(
      'SELECT 1 AS x FROM reports WHERE reporter_id = ? AND target_type = ? AND target_id = ?',
    ).get(userId, targetType, targetId);
    if (!existing) {
      q(
        'INSERT INTO reports (id, reporter_id, target_type, target_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ).run(newId('rep'), userId, targetType, targetId, reason, details, Date.now());
    }

    return { ok: true, hiddenPinId: targetType === 'pin' ? targetId : undefined };
  });
}
