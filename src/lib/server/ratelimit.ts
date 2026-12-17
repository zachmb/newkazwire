/**
 * Small in-memory rate limits for account-free social actions (likes, follows).
 *
 * Kazwire has no accounts, so a player id is just a random browser id and a script
 * could mint thousands of them. These limits key on the real client IP instead:
 *   - a sliding-window cap on how many social actions one IP can make, and
 *   - a cap on how many different player ids from one IP can like the same game
 *     (a few, so a shared household or school network still works).
 * State is per process and resets on restart; that is fine for blunting scripts.
 */
import { createHash } from 'node:crypto';

const windows = new Map<string, number[]>();

/** Record one hit for `key`; returns false when `limit` hits already happened in `windowMs`. */
export function allowHit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
	const hits = (windows.get(key) || []).filter((t) => now - t < windowMs);
	if (hits.length >= limit) {
		windows.set(key, hits);
		return false;
	}
	hits.push(now);
	windows.set(key, hits);
	if (windows.size > 50_000) pruneWindows(now);
	return true;
}

function pruneWindows(now: number) {
	for (const [k, hits] of windows) if (!hits.some((t) => now - t < 24 * 3600_000)) windows.delete(k);
}

export function ipKey(ip: string): string {
	return createHash('sha256').update(`kz-social:${ip || 'unknown'}`).digest('hex').slice(0, 24);
}

/** gameId → ipKey → player ids from that IP who currently like the game. */
const likersByIp = new Map<string, Map<string, Set<string>>>();
export const MAX_LIKERS_PER_IP_PER_GAME = 3;

/** True if this IP may add a like from `uid` (already-counted uids always pass). */
export function canLikeFromIp(gameId: string, ip: string, uid: string): boolean {
	const set = likersByIp.get(gameId)?.get(ipKey(ip));
	if (!set) return true;
	return set.has(uid) || set.size < MAX_LIKERS_PER_IP_PER_GAME;
}

export function noteLike(gameId: string, ip: string, uid: string, liked: boolean) {
	const k = ipKey(ip);
	let byIp = likersByIp.get(gameId);
	if (!byIp) likersByIp.set(gameId, (byIp = new Map()));
	let set = byIp.get(k);
	if (!set) byIp.set(k, (set = new Set()));
	if (liked) set.add(uid);
	else set.delete(uid);
	if (!set.size) byIp.delete(k);
	if (!byIp.size) likersByIp.delete(gameId);
}

/** Test hook. */
export function _resetRateLimits() {
	windows.clear();
	likersByIp.clear();
}
