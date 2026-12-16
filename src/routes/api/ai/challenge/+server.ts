import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getRegistry, getPlaytimes, toPublicGame, withPlaytime, withRemixInfo } from '$lib/server/oci';
import { moderateStrict, containsHardTerm } from '$lib/server/moderation';
import { challengeFor, previousChallenge, rankEntries } from '$lib/challenges';

/** This week's challenge + ranked entries, and last week's for the winner banner. */
export const GET: RequestHandler = async () => {
	try {
		const current = challengeFor();
		const previous = previousChallenge();
		const [registry, playtimes] = await Promise.all([getRegistry(), getPlaytimes()]);
		const ok = (g: any) =>
			g.health !== 'broken' && !moderateStrict(g.title, { maxLength: 80 }).blocked && !containsHardTerm(g.description);
		const entriesFor = (id: string) =>
			rankEntries(
				withRemixInfo(
					withPlaytime(registry.filter((g) => g.challenge === id && ok(g)).map(toPublicGame), playtimes),
					registry
				)
			);
		return json({
			success: true,
			current,
			previous,
			entries: entriesFor(current.id),
			previousEntries: entriesFor(previous.id).slice(0, 3)
		});
	} catch (e: any) {
		console.error('Challenge fetch failed:', e);
		return json({ error: 'Failed to load the challenge' }, { status: 500 });
	}
};
