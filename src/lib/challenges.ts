/**
 * Weekly AI game challenges. One theme per ISO week (Monday 00:00 UTC to the next
 * Monday), picked from a fixed rotation, so there is nothing to schedule or curate:
 * the same week always has the same theme on every server and client.
 *
 * A game is entered by publishing it during the week with "Enter this week's
 * challenge" ticked; the server stores the week id on the game. Entries are ranked
 * by average playtime (the gallery's quality signal) once they have a few plays,
 * then by likes.
 */

export interface Challenge {
	id: string; // ISO week, e.g. "2026-W51"
	theme: string;
	blurb: string;
	example: string; // a starter prompt for the AI Lab
	startsAt: string; // ISO
	endsAt: string; // ISO
}

const THEMES: { theme: string; blurb: string; example: string }[] = [
	{ theme: 'One button', blurb: 'The whole game is played with a single key or tap.', example: 'A one-button game where you tap to flip gravity and dodge spikes on the ceiling and floor.' },
	{ theme: 'Cats', blurb: 'Any game where a cat is the star (or the problem).', example: 'A game where you are a cat knocking things off a table before the owner looks back.' },
	{ theme: 'Tiny world', blurb: 'Everything happens on one small screen that never scrolls.', example: 'A tiny island survival game on one screen: gather wood, build a hut, survive the night.' },
	{ theme: 'Speedrun', blurb: 'Games that are all about finishing as fast as possible.', example: 'A 30-second platformer speedrun with a timer, a ghost of your best run and a leaderboard.' },
	{ theme: 'Opposites', blurb: 'Two opposite things: day and night, fire and ice, up and down.', example: 'A puzzle game where you switch between a fire world and an ice world to get past obstacles.' },
	{ theme: 'Space', blurb: 'Rockets, planets, aliens, black holes.', example: 'A game where you slingshot a rocket around planets using gravity to reach the goal.' },
	{ theme: 'Food fight', blurb: 'Food is the weapon, the enemy or the goal.', example: 'A top-down food fight where you throw pizza slices at waves of angry vegetables.' },
	{ theme: 'Under the sea', blurb: 'Fish, submarines, treasure, sharks.', example: 'A submarine game where you collect treasure in a dark cave with a flashlight and avoid sharks.' },
	{ theme: 'Retro arcade', blurb: 'A new game that feels like it came from a 1980s arcade cabinet.', example: 'An arcade game with neon vector graphics where you defend a city from falling meteors.' },
	{ theme: 'Two players', blurb: 'Built for two people on one keyboard.', example: 'A 2-player tank battle on one keyboard with destructible walls and power-ups.' },
	{ theme: 'Weather', blurb: 'Rain, storms, tornadoes and snow change how you play.', example: 'A game where you steer a paper airplane through a storm while the wind keeps changing.' },
	{ theme: 'Monsters', blurb: 'Catch them, fight them, run from them or be one.', example: 'A game where you are a small monster sneaking through a castle without waking the knights.' }
];

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** Monday 00:00 UTC of the week containing `d`. */
function weekStart(d: Date): Date {
	const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
	const day = (t.getUTCDay() + 6) % 7; // Monday = 0
	t.setUTCDate(t.getUTCDate() - day);
	return t;
}

/** ISO-8601 week id ("2026-W51") for the week containing `d`. */
function isoWeekId(d: Date): string {
	const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
	const day = (t.getUTCDay() + 6) % 7;
	t.setUTCDate(t.getUTCDate() - day + 3); // Thursday decides the ISO year
	const year = t.getUTCFullYear();
	const firstThu = new Date(Date.UTC(year, 0, 4));
	const week = 1 + Math.round(((t.getTime() - firstThu.getTime()) / 864e5 - 3 + ((firstThu.getUTCDay() + 6) % 7)) / 7);
	return `${year}-W${String(week).padStart(2, '0')}`;
}

export function challengeFor(date: Date = new Date()): Challenge {
	const start = weekStart(date);
	const idx = Math.floor(start.getTime() / WEEK_MS) % THEMES.length;
	const t = THEMES[(idx + THEMES.length) % THEMES.length];
	return {
		id: isoWeekId(date),
		...t,
		startsAt: start.toISOString(),
		endsAt: new Date(start.getTime() + WEEK_MS).toISOString()
	};
}

export function previousChallenge(date: Date = new Date()): Challenge {
	return challengeFor(new Date(weekStart(date).getTime() - 1));
}

/** Plays needed before an entry's average playtime counts for ranking. */
export const CHALLENGE_MIN_PLAYS = 3;

/** Rank challenge entries: trusted average playtime first, then likes, then newest. */
export function rankEntries<T extends { avgPlaySec?: number; playSessions?: number; likes?: number; createdAt: string }>(
	entries: T[]
): T[] {
	const score = (g: T) => ((g.playSessions || 0) >= CHALLENGE_MIN_PLAYS ? g.avgPlaySec || 0 : -1);
	return [...entries].sort(
		(a, b) =>
			score(b) - score(a) ||
			(b.likes || 0) - (a.likes || 0) ||
			new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
	);
}
