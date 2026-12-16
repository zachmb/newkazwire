import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getProfile, getStreak, getRegistry, getPosts, toPublicGame, getPlaytimes, withPlaytime, withRemixInfo, getFollowerCount } from '$lib/server/oci';
import { cleanDisplayName } from '$lib/server/moderation';

/**
 * Public profile for a uid: merges the profile aggregate with play-streak stats, the
 * user's created games, and their recent posts. No private fields (IP) are exposed.
 */
export const GET: RequestHandler = async ({ params }) => {
    const uid = params.uid;
    const profile = await getProfile(uid);
    const streak = await getStreak(uid);

    if (!profile && !streak) {
        return json({ error: 'Profile not found' }, { status: 404 });
    }

    const registry = await getRegistry();
    const [playtimes, followers] = await Promise.all([getPlaytimes(), getFollowerCount(uid)]);
    const mine = withRemixInfo(
        withPlaytime(
            registry
                .filter((g) => g.creatorUid === uid && g.health !== 'broken')
                .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                .map(toPublicGame),
            playtimes
        ),
        registry
    );
    const games = mine.slice(0, 24);
    // Creator totals across ALL their games (not just the 24 shown).
    const totalPlays = mine.reduce((n, g) => n + (g.playSessions || 0), 0);
    const totalLikes = mine.reduce((n, g) => n + (g.likes || 0), 0);
    const totalRemixes = mine.reduce((n, g) => n + (g.remixCount || 0), 0);

    const allPosts = await getPosts(500);
    const posts = allPosts.filter((p) => p.uid === uid).slice(0, 20);

    const name = cleanDisplayName(profile?.name || streak?.name || 'Anonymous');
    return json({
        success: true,
        profile: {
            uid,
            name,
            location: profile?.location,
            gamesCreated: Math.max(profile?.gamesCreated ?? 0, mine.length),
            followers,
            totalPlays,
            totalLikes,
            totalRemixes,
            postsCount: profile?.postsCount ?? posts.length,
            commentsCount: profile?.commentsCount ?? 0,
            gamesPlayed: streak?.gamesPlayed ?? 0,
            streak: streak?.streak ?? 0,
            longestStreak: streak?.longest ?? 0,
            joinedAt: profile?.joinedAt,
            lastActiveAt: profile?.lastActiveAt ?? streak?.updatedAt
        },
        games,
        posts
    });
};
