import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getGameById, getGameLikes, setGameLike } from '$lib/server/oci';
import { validUid } from '$lib/server/uid';

/** GET ?uid=… → { likes, liked } for this game. */
export const GET: RequestHandler = async ({ params, url }) => {
	const uid = url.searchParams.get('uid') || undefined;
	return json({ success: true, ...(await getGameLikes(params.id, validUid(uid) ? uid : undefined)) });
};

/** POST { uid, like } → like/unlike (one like per player). */
export const POST: RequestHandler = async ({ params, request }) => {
	try {
		const { uid, like } = await request.json();
		if (!validUid(uid)) return json({ error: 'Missing player id' }, { status: 400 });
		if (!(await getGameById(params.id))) return json({ error: 'Game not found' }, { status: 404 });
		return json({ success: true, ...(await setGameLike(params.id, uid, like !== false)) });
	} catch (e: any) {
		console.error('Like failed:', e);
		return json({ error: 'Could not save your like' }, { status: 500 });
	}
};
