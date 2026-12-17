import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getFollowing, getFollowerCount, setFollow } from '$lib/server/oci';
import { validUid } from '$lib/server/uid';
import { getRealIp } from '$lib/server/ip';
import { allowHit, ipKey } from '$lib/server/ratelimit';

/**
 * GET ?uid=<me>&target=<creator> → { following: string[], followers, isFollowing }.
 * Either param is optional: uid alone returns who I follow; target alone its follower count.
 */
export const GET: RequestHandler = async ({ url }) => {
	const uid = url.searchParams.get('uid');
	const target = url.searchParams.get('target');
	const following = validUid(uid) ? await getFollowing(uid) : [];
	const followers = validUid(target) ? await getFollowerCount(target) : 0;
	return json({
		success: true,
		following,
		followers,
		isFollowing: validUid(target) ? following.includes(target) : false
	});
};

/** POST { uid, target, follow } → follow/unfollow a creator. */
export const POST: RequestHandler = async ({ request, getClientAddress }) => {
	try {
		const { uid, target, follow } = await request.json();
		if (!validUid(uid) || !validUid(target)) return json({ error: 'Missing player id' }, { status: 400 });
		if (uid === target) return json({ error: "You can't follow yourself" }, { status: 400 });
		if (!allowHit(`social:${ipKey(getRealIp(request, getClientAddress))}`, 60, 10 * 60_000)) {
			return json({ error: 'Slow down a little and try again in a few minutes.' }, { status: 429 });
		}
		const following = await setFollow(uid, target, follow !== false);
		const followers = await getFollowerCount(target);
		return json({ success: true, following, followers, isFollowing: following.includes(target) });
	} catch (e: any) {
		console.error('Follow failed:', e);
		return json({ error: 'Could not update follow' }, { status: 500 });
	}
};
