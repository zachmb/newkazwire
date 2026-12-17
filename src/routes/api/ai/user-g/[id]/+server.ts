import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getRegistry, getPlaytimes, toPublicGame, withPlaytime, withRemixInfo } from '$lib/server/oci';
import { moderateStrict, containsHardTerm, isDisplayableGame } from '$lib/server/moderation';

const RELATED_LIMIT = 8;

export const GET: RequestHandler = async ({ params }) => {
    try {
        const registry = await getRegistry();
        const game = registry.find((g) => g.id === params.id);

        if (!game) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        // Don't serve a direct link to an inappropriate game (older games predate
        // the publish-time moderation gate).
        if (moderateStrict(game.title, { maxLength: 80 }).blocked || containsHardTerm(game.description)) {
            return json({ error: 'Game not found' }, { status: 404 });
        }

        // Strip the raw creatorIp, and attach avg playtime (quality proxy) for the page.
        const playtimes = await getPlaytimes();
        const [pub] = withRemixInfo(withPlaytime([toPublicGame(game)], playtimes), registry);

        // Discovery: published remixes of this game, and the creator's other games.
        // Newest first; same display filter as the gallery.
        const newest = (a: { createdAt: string }, b: { createdAt: string }) =>
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        const listed = registry.filter((g) => g.id !== game.id && isDisplayableGame(g));
        const remixes = listed.filter((g) => g.sourceGameId === game.id).sort(newest);
        const byCreator = game.creatorUid
            ? listed.filter((g) => g.creatorUid === game.creatorUid && g.sourceGameId !== game.id).sort(newest)
            : [];
        const publicList = (list: typeof registry) =>
            withRemixInfo(withPlaytime(list.slice(0, RELATED_LIMIT).map(toPublicGame), playtimes), registry);

        return json({
            success: true,
            game: pub,
            related: {
                remixes: publicList(remixes),
                remixTotal: remixes.length,
                moreByCreator: publicList(byCreator),
                creatorTotal: byCreator.length
            }
        });
    } catch (error: any) {
        console.error('Game fetch failure:', error);
        return json({ error: 'Failed to fetch game' }, { status: 500 });
    }
};
