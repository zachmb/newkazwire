import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getGameById, getGameLikes, setGameLike } from '$lib/server/oci';
import { validUid } from '$lib/server/uid';
import { getRealIp } from '$lib/server/ip';
import { allowHit, ipKey, canLikeFromIp, noteLike } from '$lib/server/ratelimit';

/** GET ?uid=… → { likes, liked } for this game. */
export const GET: RequestHandler = async ({ params, url }) => {
	const uid = url.searchParams.get('uid') || undefined;
	return json({ success: true, ...(await getGameLikes(params.id, validUid(uid) ? uid : undefined)) });
};

/** POST { uid, like } → like/unlike (one like per player). */
export const POST: RequestHandler = async ({ params, request, getClientAddress }) => {
	try {
		const { uid, like } = await request.json();
		if (!validUid(uid)) return json({ error: 'Missing player id' }, { status: 400 });
		const ip = getRealIp(request, getClientAddress);
		if (!allowHit(`social:${ipKey(ip)}`, 60, 10 * 60_000)) {
			return json({ error: 'Slow down a little and try again in a few minutes.' }, { status: 429 });
		}
		const want = like !== false;
		// Several player ids from one network may like a game (families, schools), but not dozens.
		if (want && !canLikeFromIp(params.id, ip, uid)) {
			return json({ error: 'This game already has the most likes we count from your network.' }, { status: 429 });
		}
		if (!(await getGameById(params.id))) return json({ error: 'Game not found' }, { status: 404 });
		const result = await setGameLike(params.id, uid, want);
		noteLike(params.id, ip, uid, result.liked);
		return json({ success: true, ...result });
	} catch (e: any) {
		console.error('Like failed:', e);
		return json({ error: 'Could not save your like' }, { status: 500 });
	}
};
