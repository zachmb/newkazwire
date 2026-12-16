import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { getGameById, updateGameInRegistry, uploadToOCI, type UserGame } from '$lib/server/oci';
import { stripMarkdown } from '$lib/server/deepseek';
import { containsHardTerm, visibleText } from '$lib/server/moderation';
import { hashCreatorKey } from '$lib/server/uid';

const MAX_CODE_BYTES = 2 * 1024 * 1024;

/**
 * The creator improves their own published game in place ("make the player faster").
 * The AI Lab generates the new version client-side (streamed, then health-checked by
 * /api/ai/verify) and posts it here. Only the browser that published the game may update
 * it (proven by the creator key, see creatorKey.ts). The link, likes, comments and
 * playtime all stay with the game.
 */
export const POST: RequestHandler = async ({ params, request }) => {
	try {
		const { code: rawCode, creatorKey, cover, health } = await request.json();
		const game = await getGameById(params.id);
		if (!game) return json({ error: 'Game not found' }, { status: 404 });
		// The uid is public, so ownership is proven with the private creator key the
		// publishing browser holds. Games published before keys existed can't be
		// updated in place (they can still be remixed).
		const keyHash = await hashCreatorKey(creatorKey);
		if (!game.ownerKeyHash || !keyHash || keyHash !== game.ownerKeyHash) {
			return json({ error: 'Only the creator can update this game. Remix it instead!' }, { status: 403 });
		}

		const code = stripMarkdown(String(rawCode || ''));
		if (!code || !/<html|<!doctype/i.test(code)) return json({ error: 'Code is required' }, { status: 400 });
		const sizeBytes = new TextEncoder().encode(code).length;
		if (sizeBytes > MAX_CODE_BYTES) return json({ error: 'That game is too large' }, { status: 413 });
		if (containsHardTerm(visibleText(code))) {
			return json({ error: "This game contains content that isn't allowed. Try a different change." }, { status: 400 });
		}

		const version = (game.version || 1) + 1;
		const baseUrl = await uploadToOCI(`user-games/${game.id}.html`, code, 'text/html');
		const patch: Partial<UserGame> = {
			codeUrl: `${baseUrl}?v=u${version}`,
			sizeBytes,
			version,
			updatedAt: new Date().toISOString(),
			health: health === 'ok' || health === 'broken' ? health : 'unknown',
			lastHealthAt: new Date().toISOString()
		};
		try {
			if (typeof cover === 'string' && cover.startsWith('data:image/')) {
				const comma = cover.indexOf(',');
				const bytes = Uint8Array.from(atob(cover.slice(comma + 1)), (c) => c.charCodeAt(0));
				if (bytes.length > 0 && bytes.length <= 2 * 1024 * 1024) {
					const mime = cover.slice(5, comma).split(';')[0] || 'image/png';
					const ext = mime.includes('jpeg') ? 'jpg' : 'png';
					const url = await uploadToOCI(`user-games/${game.id}.${ext}`, new Blob([bytes], { type: mime }), mime);
					patch.coverUrl = `${url.split('?')[0]}?v=${version}`;
				}
			}
		} catch {
			/* keep the old cover */
		}
		await updateGameInRegistry(game.id, patch);
		return json({ success: true, gameId: game.id, version, publicPath: `/ai/user-g/${game.id}` });
	} catch (e: any) {
		console.error('Game update failed:', e);
		return json({ error: e.message || 'Could not update the game' }, { status: 500 });
	}
};
