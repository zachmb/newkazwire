import { json } from '@sveltejs/kit';
import type { RequestHandler } from './$types';
import { generateTheme } from '$lib/server/deepseek';
import { moderateStrict } from '$lib/server/moderation';

/** POST /api/ai/theme { prompt } -> { name, background } (a CSS background value). */
export const POST: RequestHandler = async ({ request }) => {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return json({ error: 'Bad request.' }, { status: 400 });
	}
	const prompt = (body as { prompt?: unknown })?.prompt;
	if (typeof prompt !== 'string' || !prompt.trim()) {
		return json({ error: 'Describe the theme you want.' }, { status: 400 });
	}
	if (moderateStrict(prompt, { maxLength: 500 }).blocked) {
		return json({ error: "Let's keep it school-appropriate. Try a different idea." }, { status: 400 });
	}

	try {
		const theme = await generateTheme(prompt.trim());
		return json(theme);
	} catch (e) {
		return json({ error: 'Could not generate a theme right now. Try again in a bit.' }, { status: 500 });
	}
};
