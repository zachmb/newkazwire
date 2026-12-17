import { env } from '$env/dynamic/private';
import { cleanDisplayName, isDisplayableGame } from '$lib/server/moderation';

/**
 * OCI PAR base URL used server-side for reads and writes.
 * Hardcoded to the frogbase bucket PAR — set OCI_PAR_URL in env to override.
 * This PAR must have READ + WRITE permissions on the frogbase bucket.
 */
const OCI_PAR_BASE_URL = (
    env.OCI_PAR_URL ||
    'https://objectstorage.us-chicago-1.oraclecloud.com/p/WfZnDpcAp7J5E9byE9rDkZISyiMWqh2qtvMQupM2EaVSuzSqZJLtiUBcLnb4IBFA/n/ax6lk2xbmw8z/b/frogbase/o/'
).replace(/\/$/, '');

const OCI_REGISTRY_PATH = 'user-games/registry.json';
const OCI_IP_LOG_PATH = 'user-games/ip-logs.json';

/** Maximum size of a single AI-generated game HTML file: 512 KB */
const MAX_GAME_SIZE_BYTES = 512 * 1024;

/** Maximum total storage used by all user games: 20 GB */
const MAX_TOTAL_STORAGE_BYTES = 20 * 1024 * 1024 * 1024;

export interface UserGame {
    id: string;
    title: string;
    description: string;
    codeUrl: string;      // URL to the hosted HTML
    creatorIp: string;    // real client IP (server-only — NEVER sent to the browser)
    creatorName?: string; // public display name of the creator ("Anonymous" if none)
    creatorLocation?: string; // coarse "City, CC" derived from the IP (public attribution)
    coverUrl?: string;    // PNG snapshot of the game (canvas frame) for the gallery cover
    createdAt: string;
    sourceGameId?: string; // For remixes
    avgRating: number;
    sizeBytes: number;    // Size of the game HTML file in bytes
    creatorUid?: string;  // public social identity (kazwire_uid) — links a game to a profile
    source?: 'ai' | 'upload'; // how the game entered the gallery (default 'ai')
    regenCount?: number;  // times the game has been regenerated (report-broken + auto health-fix share this cap of 2)
    health?: 'ok' | 'broken' | 'unknown'; // last automated health verdict (renders + non-blank + no fatal error)
    lastHealthAt?: string; // ISO timestamp of the last health check
    healthFixAttempts?: number; // auto health-fix attempts that did NOT yield a working game (bounded)
    // Playtime quality signal — populated at read time from playtimes.json, never stored on the registry entry.
    avgPlaySec?: number;  // average seconds played per session (quality proxy)
    playSessions?: number; // how many play sessions have been recorded
    likes?: number;       // count of players who liked it (deduped by uid in user-content/likes/{id}.json)
    challenge?: string;   // weekly challenge id this game was entered in, e.g. "2026-W51"
    version?: number;     // bumped each time the creator improves the game in place
    ownerKeyHash?: string; // SHA-256 of the publisher's private creator key (server-only; gates in-place updates)
    updatedAt?: string;   // ISO time of the last in-place improvement
    // Read-time only (computed from the registry, never stored):
    remixCount?: number;  // how many published games were remixed from this one
    sourceTitle?: string; // title of the game this one remixes, for "Remixed from"
}

/** A public view of a game with the private creatorIp stripped — what any client
 *  (gallery, play page) is allowed to see. The raw IP must never reach the browser. */
export type PublicUserGame = Omit<UserGame, 'creatorIp' | 'ownerKeyHash'> & {
    editable?: boolean; // the publisher can improve it in place (it has an owner key)
};

export function toPublicGame(g: UserGame): PublicUserGame {
    // Strip the private IP AND the public location — Kazwire no longer shows where
    // creators are (also scrubs any location baked into older records).
    const { creatorIp: _omit, creatorLocation: _loc, ownerKeyHash, ...pub } = g;
    // Names are re-checked on the way out too, so a name that predates a filter
    // update (or slipped past an older one) is shown as "Anonymous".
    return { ...pub, creatorName: cleanDisplayName(pub.creatorName), editable: !!ownerKeyHash };
}

export interface IPLog {
    lastGeneratedAt: string;
}

function sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
}

function getByteLength(content: string | Blob): number {
    if (typeof content === 'string') {
        return new TextEncoder().encode(content).length;
    }
    return content.size;
}

/** Timeout on every OCI round-trip so a stalled bucket can't hang requests. */
const OCI_FETCH_TIMEOUT_MS = 20_000;

async function verifyObjectReadable(
    url: string,
    expectedMinBytes: number,
    pathLabel: string,
    attempts: number = 5
): Promise<void> {
    for (let i = 0; i < attempts; i++) {
        try {
            const response = await fetch(url, {
                method: 'GET',
                cache: 'no-store',
                headers: {
                    'Cache-Control': 'no-cache'
                },
                signal: AbortSignal.timeout(OCI_FETCH_TIMEOUT_MS)
            });

            if (response.ok) {
                const contentLength = response.headers.get('content-length');
                if (!contentLength || Number(contentLength) >= expectedMinBytes) {
                    return;
                }
            }
        } catch {
            // Retry on transient OCI/network issues.
        }

        await sleep(150 * (i + 1));
    }

    throw new Error(`Upload to OCI was not readable after retries (${pathLabel}).`);
}

/**
 * Uploads a file to the Oracle Object Storage bucket using the PAR.
 */
export async function uploadToOCI(path: string, content: string | Blob, contentType: string = 'text/plain') {
    const url = `${OCI_PAR_BASE_URL}/${path}`;

    const response = await fetch(url, {
        method: 'PUT',
        body: content,
        headers: {
            'Content-Type': contentType
        },
        signal: AbortSignal.timeout(OCI_FETCH_TIMEOUT_MS)
    });

    if (!response.ok) {
        const text = await response.text();
        throw new Error(`Failed to upload to OCI (${path}): ${response.status} ${text}`);
    }

    await verifyObjectReadable(url, getByteLength(content), path);

    return url;
}

/**
 * Reads a JSON file from the Oracle Object Storage bucket.
 */
export async function readJsonFromOCI<T>(path: string): Promise<T | null> {
    const url = `${OCI_PAR_BASE_URL}/${path}`;

    try {
        const response = await fetch(url, {
            cache: 'no-store',
            headers: {
                'Cache-Control': 'no-cache'
            },
            signal: AbortSignal.timeout(OCI_FETCH_TIMEOUT_MS)
        });
        if (response.status === 404) return null;
        if (!response.ok) throw new Error(`Status ${response.status}`);
        return await response.json();
    } catch (error) {
        console.error(`Error reading from OCI (${path}):`, error);
        return null;
    }
}

/**
 * Manages the game registry (list of all user games).
 */
export async function getRegistry(): Promise<UserGame[]> {
    const registry = await readJsonFromOCI<UserGame[]>(OCI_REGISTRY_PATH);
    return registry || [];
}

/**
 * Checks storage limits before a new upload.
 * Throws a descriptive error if either limit would be exceeded.
 *
 * @param newGameSizeBytes  The byte length of the game code string (UTF-8).
 * @param registry          Current registry (fetched once by the caller).
 */
export function checkStorageLimits(newGameSizeBytes: number, registry: UserGame[]): void {
    // 1. Per-game size cap
    if (newGameSizeBytes > MAX_GAME_SIZE_BYTES) {
        const kb = (newGameSizeBytes / 1024).toFixed(1);
        throw new Error(
            `Game file too large (${kb} KB). Maximum allowed size per game is ${MAX_GAME_SIZE_BYTES / 1024} KB.`
        );
    }

    // 2. Total bucket ceiling
    const totalUsed = registry.reduce((sum, g) => sum + (g.sizeBytes || 0), 0);
    if (totalUsed + newGameSizeBytes > MAX_TOTAL_STORAGE_BYTES) {
        const usedGB = (totalUsed / (1024 ** 3)).toFixed(2);
        throw new Error(
            `Community gallery is full (${usedGB} GB used of 20 GB limit). No new games can be published at this time.`
        );
    }
}

// In-process write lock: registry/market updates are read-modify-write on one JSON
// object, so two concurrent requests could clobber each other (lost game / market
// double-spend). Serializing them in this single-node process closes the race.
const _locks = new Map<string, Promise<unknown>>();
export function withLock<T>(key: string, fn: () => Promise<T>): Promise<T> {
    const prev = _locks.get(key) || Promise.resolve();
    const run = prev.then(fn, fn);
    const gate = run.then(() => undefined, () => undefined);
    _locks.set(key, gate);
    // Drop the key once the chain drains so the map can't grow without bound.
    gate.then(() => {
        if (_locks.get(key) === gate) _locks.delete(key);
    });
    return run;
}

export async function addToRegistry(game: UserGame) {
    return withLock('registry', async () => {
    const registry = await getRegistry();
    registry.push(game);
    await uploadToOCI(OCI_REGISTRY_PATH, JSON.stringify(registry), 'application/json');

    // Confirm that the newly written registry is actually readable and includes the game.
    for (let i = 0; i < 5; i++) {
        const latest = await getRegistry();
        if (latest.some((g) => g.id === game.id)) {
            return;
        }
        await sleep(150 * (i + 1));
    }

    throw new Error(`Registry write did not publish game ${game.id} after retries.`);
    });
}

/**
 * IP Rate Limiting Logic (Simplified using a JSON log in OCI).
 */
export async function isIPRateLimited(ip: string): Promise<boolean> {
    const logs = await readJsonFromOCI<Record<string, IPLog>>(OCI_IP_LOG_PATH) || {};
    const userLog = logs[ip];

    if (!userLog) return false;

    const lastDate = new Date(userLog.lastGeneratedAt);
    const now = new Date();

    // One game per day (24h)
    const diffHours = (now.getTime() - lastDate.getTime()) / (1000 * 60 * 60);
    return diffHours < 24;
}

export async function logIPGeneration(ip: string) {
    return withLock('ip-log', async () => {
    const logs = await readJsonFromOCI<Record<string, IPLog>>(OCI_IP_LOG_PATH) || {};
    logs[ip] = { lastGeneratedAt: new Date().toISOString() };
    await uploadToOCI(OCI_IP_LOG_PATH, JSON.stringify(logs), 'application/json');
    });
}

/**
 * Saves batched telemetry events to OCI.
 * Each session is stored in its own file per day, aggregating events as they arrive.
 */
export async function saveTelemetry(sessionId: string, payload: any) {
    return withLock(`telemetry:${sessionId}`, async () => {
    const date = new Date().toISOString().split('T')[0]; // YYYY-MM-DD
    const path = `telemetry/${date}/sessions/${sessionId}.json`;

    // 1. Attempt to read existing session log
    let sessionData = await readJsonFromOCI<any>(path);

    if (!sessionData) {
        // Initial session data structure
        sessionData = {
            sessionId,
            firstSeenAt: payload.receivedAt || new Date().toISOString(),
            lastActiveAt: new Date().toISOString(),
            ua: payload.ua,
            initialUrl: payload.url,
            ip: payload.ip,
            events: []
        };
    }

    // 2. Append new events — capped so a hostile client can't grow a session file
    // without bound (max 100 events per call, 1000 stored per session).
    if (payload.events && Array.isArray(payload.events)) {
        sessionData.events.push(...payload.events.slice(0, 100));
        if (sessionData.events.length > 1000) {
            sessionData.events = sessionData.events.slice(-1000);
        }
    }

    // 3. Update metadata
    sessionData.lastActiveAt = new Date().toISOString();
    sessionData.eventCount = sessionData.events.length;
    // Keep reference to the latest URL visited in this session
    sessionData.currentUrl = payload.url;

    // 4. Save consolidated session back to OCI
    await uploadToOCI(path, JSON.stringify(sessionData), 'application/json');
    });
}

/* ------------------------------------------------------------------ *
 * Play streaks + leaderboard (DB-free, account-free)
 *
 * Storage shape in the frogbase bucket:
 *   user-stats/streaks/{uid}.json   — one file per visitor (private, holds name)
 *       { uid, name, streak, longest, gamesPlayed, lastPlayedDate, updatedAt }
 *   user-stats/leaderboard.json     — a single compact aggregate map, read-modify-write
 *       { [uid]: { name, streak, longest, gamesPlayed, updatedAt } }
 *
 * Listing a bucket isn't available via a PAR, so the leaderboard is maintained
 * as one aggregate file updated best-effort on every ping (mirrors the ip-log
 * read-modify-write pattern above).
 * ------------------------------------------------------------------ */

const OCI_LEADERBOARD_PATH = 'user-stats/leaderboard.json';

/** Per-visitor streak record, stored at user-stats/streaks/{uid}.json */
export interface StreakRecord {
    uid: string;
    name: string;
    streak: number;
    longest: number;
    gamesPlayed: number;
    lastPlayedDate: string; // YYYY-MM-DD (UTC)
    updatedAt: string;      // ISO timestamp
}

/** One row in the compact leaderboard aggregate map. */
export interface LeaderboardRow {
    name: string;
    streak: number;
    longest: number;
    gamesPlayed: number;
    updatedAt: string;
}

/** The public leaderboard entry sent to the browser — no uid, no private fields. */
export interface PublicLeaderboardEntry {
    name: string;
    streak: number;
    longest: number;
    gamesPlayed: number;
}

/** UTC calendar date (YYYY-MM-DD) for a given instant. Streaks roll over at UTC midnight. */
function utcDateString(d: Date = new Date()): string {
    return d.toISOString().split('T')[0];
}

/** Whether `prev` (YYYY-MM-DD) is exactly the calendar day before `today` (YYYY-MM-DD). */
function isYesterday(prev: string, today: string): boolean {
    const t = new Date(`${today}T00:00:00.000Z`);
    const y = new Date(t.getTime() - 24 * 60 * 60 * 1000);
    return utcDateString(y) === prev;
}

/** Clamp/sanitize a display name to something safe + bounded for public display. */
function sanitizeName(name: unknown): string {
    if (typeof name !== 'string') return 'Anonymous';
    const trimmed = name.replace(/[ -]/g, '').trim().slice(0, 24);
    return trimmed || 'Anonymous';
}

/** Reads a single visitor's streak record. Returns null if they've never played. */
export async function getStreak(uid: string): Promise<StreakRecord | null> {
    if (!uid) return null;
    return readJsonFromOCI<StreakRecord>(`user-stats/streaks/${encodeURIComponent(uid)}.json`);
}

/**
 * Records a daily play ping for a visitor and updates the streak.
 *  - lastPlayedDate === today  -> no streak change, gamesPlayed++ (still a play)
 *  - lastPlayedDate === yesterday -> streak++
 *  - otherwise (gap / first play) -> streak = 1
 * Persists the per-user file, then best-effort updates the leaderboard aggregate.
 * Returns the updated record.
 */
export async function recordStreakPing(uid: string, name: string): Promise<StreakRecord> {
    // Per-player lock: two pings racing would double-count gamesPlayed/coins.
    return withLock(`streak:${uid}`, async () => {
    const today = utcDateString();
    const now = new Date().toISOString();
    const displayName = sanitizeName(name);

    const existing = await getStreak(uid);

    let streak: number;
    if (!existing) {
        streak = 1;
    } else if (existing.lastPlayedDate === today) {
        streak = existing.streak; // already counted today
    } else if (isYesterday(existing.lastPlayedDate, today)) {
        streak = existing.streak + 1;
    } else {
        streak = 1; // missed a day (or more) — reset
    }

    const gamesPlayed = (existing?.gamesPlayed || 0) + 1;
    const longest = Math.max(existing?.longest || 0, streak);

    const record: StreakRecord = {
        uid,
        name: displayName,
        streak,
        longest,
        gamesPlayed,
        lastPlayedDate: today,
        updatedAt: now
    };

    await uploadToOCI(
        `user-stats/streaks/${encodeURIComponent(uid)}.json`,
        JSON.stringify(record),
        'application/json'
    );

    // Best-effort leaderboard aggregate update — never let this fail the ping.
    try {
        await updateLeaderboardEntry(record);
    } catch (err) {
        console.error('Leaderboard aggregate update failed (non-fatal):', err);
    }

    // Award Kazcoins for playing (best-effort): a flat per-play amount, plus a bonus
    // when the daily streak actually increased. Never let coin errors fail the ping.
    try {
        const streakIncreased = !!existing && streak > (existing.streak || 0);
        await adjustCoins(uid, COINS_PER_PLAY + (streakIncreased ? COINS_STREAK_BONUS : 0));
    } catch (err) {
        console.error('Coin award failed (non-fatal):', err);
    }

    return record;
    });
}

/** Read-modify-write the compact leaderboard aggregate for a single visitor. */
async function updateLeaderboardEntry(record: StreakRecord): Promise<void> {
    return withLock('leaderboard', async () => {
    const board =
        (await readJsonFromOCI<Record<string, LeaderboardRow>>(OCI_LEADERBOARD_PATH)) || {};
    board[record.uid] = {
        name: record.name,
        streak: record.streak,
        longest: record.longest,
        gamesPlayed: record.gamesPlayed,
        updatedAt: record.updatedAt
    };
    await uploadToOCI(OCI_LEADERBOARD_PATH, JSON.stringify(board), 'application/json');
    });
}

/**
 * Returns the top N leaderboard entries by current streak (tiebreak: gamesPlayed),
 * with all uid / private fields stripped.
 */
export async function getLeaderboard(limit: number = 20): Promise<PublicLeaderboardEntry[]> {
    const board =
        (await readJsonFromOCI<Record<string, LeaderboardRow>>(OCI_LEADERBOARD_PATH)) || {};
    return Object.values(board)
        .sort((a, b) => b.streak - a.streak || b.gamesPlayed - a.gamesPlayed)
        .slice(0, Math.max(0, limit))
        .map((r) => ({
            name: cleanDisplayName(r.name),
            streak: r.streak,
            longest: r.longest,
            gamesPlayed: r.gamesPlayed
        }));
}

/* ------------------------------------------------------------------ *
 * Registry helpers for updating a single game in place (report-broken regen).
 * ------------------------------------------------------------------ */

export async function getGameById(id: string): Promise<UserGame | null> {
    const registry = await getRegistry();
    return registry.find((g) => g.id === id) || null;
}

/** Patch a single registry entry (read-modify-write). Returns the updated game or null. */
export async function updateGameInRegistry(
    id: string,
    patch: Partial<UserGame>
): Promise<UserGame | null> {
    return withLock('registry', async () => {
    const registry = await getRegistry();
    const idx = registry.findIndex((g) => g.id === id);
    if (idx < 0) return null;
    registry[idx] = { ...registry[idx], ...patch };
    await uploadToOCI(OCI_REGISTRY_PATH, JSON.stringify(registry), 'application/json');
    return registry[idx];
    });
}

/* ------------------------------------------------------------------ *
 * PLAYTIME — a quality proxy for AI games. We accumulate total played time
 * + a session count per game in one compact aggregate file, and surface the
 * AVERAGE seconds/session on the gallery/feed (a genuinely engaging game keeps
 * players longer than a broken or boring one). Kept OUT of the registry so a
 * play ping doesn't rewrite the whole 224-entry games array.
 *
 *   user-games/playtimes.json  — { [gameId]: { totalMs, sessions } }
 * ------------------------------------------------------------------ */

const OCI_PLAYTIMES_PATH = 'user-games/playtimes.json';
/** Ignore absurd pings: a single session over 2h is almost certainly a left-open tab. */
const MAX_PLAY_SESSION_MS = 2 * 60 * 60 * 1000;
/** Pings under 2s aren't a real "play" — don't let bounce traffic dilute the average. */
const MIN_PLAY_SESSION_MS = 2_000;

export interface PlaytimeRec {
    totalMs: number;
    sessions: number;
}

export async function getPlaytimes(): Promise<Record<string, PlaytimeRec>> {
    return (await readJsonFromOCI<Record<string, PlaytimeRec>>(OCI_PLAYTIMES_PATH)) || {};
}

/**
 * Record one play session's duration for a game (clamped to sane bounds). Returns the
 * updated average seconds/session, or null if the ping was too short to count.
 */
export async function recordPlaytime(gameId: string, ms: number): Promise<number | null> {
    if (!gameId || !Number.isFinite(ms)) return null;
    const clamped = Math.min(MAX_PLAY_SESSION_MS, Math.floor(ms));
    if (clamped < MIN_PLAY_SESSION_MS) return null;
    return withLock('playtimes', async () => {
        const map = await getPlaytimes();
        const rec = map[gameId] || { totalMs: 0, sessions: 0 };
        rec.totalMs += clamped;
        rec.sessions += 1;
        map[gameId] = rec;
        await uploadToOCI(OCI_PLAYTIMES_PATH, JSON.stringify(map), 'application/json');
        return Math.round(rec.totalMs / rec.sessions / 1000);
    });
}

/** Attach avgPlaySec + playSessions (from the playtimes aggregate) to public games. */
export function withPlaytime(
    games: PublicUserGame[],
    map: Record<string, PlaytimeRec>
): PublicUserGame[] {
    return games.map((g) => {
        const rec = map[g.id];
        if (!rec || rec.sessions <= 0) return { ...g, avgPlaySec: 0, playSessions: 0 };
        return { ...g, avgPlaySec: Math.round(rec.totalMs / rec.sessions / 1000), playSessions: rec.sessions };
    });
}

/* ------------------------------------------------------------------ *
 * SOCIAL LAYER (DB-free, account-free) — posts feed, per-game comments +
 * replies, community notes, and public profiles. All keyed by the client's
 * kazwire_uid + a public display name. Storage in the frogbase bucket:
 *
 *   community/posts.json                         — global posts feed (capped array)
 *   user-content/comments/{gameId}.json          — threaded comments for a game
 *   user-content/notes/{gameId}.json             — community notes for a game
 *   user-stats/profiles.json                     — { [uid]: PublicProfile } aggregate
 *
 * All user text is expected to be moderated by the caller (src/lib/server/moderation).
 * ------------------------------------------------------------------ */

const OCI_POSTS_PATH = 'community/posts.json';
const OCI_PROFILES_PATH = 'user-stats/profiles.json';
const MAX_POSTS_KEPT = 500;

export interface RepostRef {
    id: string;
    uid: string;
    author: string;
    text: string;
    gameId?: string;
    gameTitle?: string;
    createdAt: string;
}

export interface Post {
    id: string;
    uid: string;        // author's kazwire_uid (public — used only to link to their profile)
    author: string;
    location?: string;
    text: string;
    gameId?: string;    // optional shared game (AI game id)
    gameTitle?: string;
    link?: string;      // optional user-supplied link (http/https only, validated server-side)
    createdAt: string;
    likes: number;
    replies?: Reply[];      // inline replies to this post
    repostCount?: number;   // times this post was reposted
    repostOf?: RepostRef;   // set when THIS post is a repost of another
}

export interface Reply {
    id: string;
    uid: string;
    author: string;
    location?: string;
    text: string;
    createdAt: string;
    likes: number;
}

export interface Comment extends Reply {
    replies: Reply[];
}

export interface CommunityNote {
    id: string;
    uid: string;
    author: string;
    text: string;
    createdAt: string;
    helpful: number;
    notHelpful: number;
}

export interface PublicProfile {
    uid: string;
    name: string;
    location?: string;
    gamesCreated: number;
    postsCount: number;
    commentsCount: number;
    joinedAt: string;
    lastActiveAt: string;
}

function newId(): string {
    return (globalThis.crypto?.randomUUID?.() as string) || Math.random().toString(36).slice(2);
}

/* ---- Posts feed ---- */

export async function getPosts(limit = 100): Promise<Post[]> {
    const posts = (await readJsonFromOCI<Post[]>(OCI_POSTS_PATH)) || [];
    return posts
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, Math.max(0, limit))
        .map(({ location: _l, ...p }) => ({
            ...p,
            author: cleanDisplayName(p.author),
            replies: p.replies?.map((r) => ({ ...r, author: cleanDisplayName(r.author) })),
            repostOf: p.repostOf ? { ...p.repostOf, author: cleanDisplayName(p.repostOf.author) } : undefined
        })); // location removed
}

export async function addPost(p: Omit<Post, 'id' | 'createdAt' | 'likes'>): Promise<Post> {
    return withLock('posts', async () => {
    const posts = (await readJsonFromOCI<Post[]>(OCI_POSTS_PATH)) || [];
    const post: Post = { ...p, id: newId(), createdAt: new Date().toISOString(), likes: 0 };
    posts.push(post);
    // Keep the feed bounded (newest kept) so the file never grows without limit.
    const trimmed = posts
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, MAX_POSTS_KEPT);
    await uploadToOCI(OCI_POSTS_PATH, JSON.stringify(trimmed), 'application/json');
    return post;
    });
}

export async function likePost(id: string, delta = 1): Promise<number | null> {
    return withLock('posts', async () => {
    const posts = (await readJsonFromOCI<Post[]>(OCI_POSTS_PATH)) || [];
    const post = posts.find((p) => p.id === id);
    if (!post) return null;
    post.likes = Math.max(0, (post.likes || 0) + delta);
    await uploadToOCI(OCI_POSTS_PATH, JSON.stringify(posts), 'application/json');
    return post.likes;
    });
}

/** Add a reply to a post. Returns the reply, or null if the post is gone. */
export async function addPostReply(
    postId: string,
    r: Omit<Reply, 'id' | 'createdAt' | 'likes'>
): Promise<Reply | null> {
    return withLock('posts', async () => {
    const posts = (await readJsonFromOCI<Post[]>(OCI_POSTS_PATH)) || [];
    const post = posts.find((p) => p.id === postId);
    if (!post) return null;
    const reply: Reply = { ...r, id: newId(), createdAt: new Date().toISOString(), likes: 0 };
    post.replies = post.replies || [];
    post.replies.push(reply);
    await uploadToOCI(OCI_POSTS_PATH, JSON.stringify(posts), 'application/json');
    return reply;
    });
}

/** Repost an existing post: bumps the original's repostCount and creates a new feed
 *  entry that embeds a reference to the original. Returns the new repost. */
export async function repostPost(
    postId: string,
    by: { uid: string; author: string; location?: string }
): Promise<Post | null> {
    return withLock('posts', async () => {
    const posts = (await readJsonFromOCI<Post[]>(OCI_POSTS_PATH)) || [];
    const original = posts.find((p) => p.id === postId);
    if (!original) return null;
    // Repost the ROOT (avoid nesting reposts of reposts).
    const root = original.repostOf
        ? original.repostOf
        : {
              id: original.id,
              uid: original.uid,
              author: original.author,
              text: original.text,
              gameId: original.gameId,
              gameTitle: original.gameTitle,
              createdAt: original.createdAt
          };
    const target = posts.find((p) => p.id === root.id);
    if (target) target.repostCount = (target.repostCount || 0) + 1;

    const repost: Post = {
        id: newId(),
        uid: by.uid,
        author: by.author,
        location: by.location,
        text: '',
        createdAt: new Date().toISOString(),
        likes: 0,
        repostOf: root
    };
    posts.push(repost);
    const trimmed = posts
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(0, MAX_POSTS_KEPT);
    await uploadToOCI(OCI_POSTS_PATH, JSON.stringify(trimmed), 'application/json');
    return repost;
    });
}

/* ---- Per-game comments + replies ---- */

function commentsPath(gameId: string): string {
    return `user-content/comments/${encodeURIComponent(gameId)}.json`;
}

export async function getComments(gameId: string): Promise<Comment[]> {
    const comments = (await readJsonFromOCI<Comment[]>(commentsPath(gameId))) || [];
    return comments
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .map(({ location: _l, replies, ...c }) => ({
            ...c,
            author: cleanDisplayName(c.author),
            replies: (replies || []).map(({ location: _rl, ...r }) => ({ ...r, author: cleanDisplayName(r.author) })) // location removed
        }));
}

export async function addComment(
    gameId: string,
    c: Omit<Comment, 'id' | 'createdAt' | 'likes' | 'replies'>
): Promise<Comment> {
    return withLock(`comments:${gameId}`, async () => {
    const comments = (await readJsonFromOCI<Comment[]>(commentsPath(gameId))) || [];
    const comment: Comment = {
        ...c,
        id: newId(),
        createdAt: new Date().toISOString(),
        likes: 0,
        replies: []
    };
    comments.push(comment);
    await uploadToOCI(commentsPath(gameId), JSON.stringify(comments), 'application/json');
    return comment;
    });
}

export async function addReply(
    gameId: string,
    commentId: string,
    r: Omit<Reply, 'id' | 'createdAt' | 'likes'>
): Promise<Reply | null> {
    return withLock(`comments:${gameId}`, async () => {
    const comments = (await readJsonFromOCI<Comment[]>(commentsPath(gameId))) || [];
    const parent = comments.find((c) => c.id === commentId);
    if (!parent) return null;
    const reply: Reply = { ...r, id: newId(), createdAt: new Date().toISOString(), likes: 0 };
    parent.replies = parent.replies || [];
    parent.replies.push(reply);
    await uploadToOCI(commentsPath(gameId), JSON.stringify(comments), 'application/json');
    return reply;
    });
}

export async function likeComment(
    gameId: string,
    commentId: string,
    replyId?: string,
    delta = 1
): Promise<number | null> {
    return withLock(`comments:${gameId}`, async () => {
    const comments = (await readJsonFromOCI<Comment[]>(commentsPath(gameId))) || [];
    const parent = comments.find((c) => c.id === commentId);
    if (!parent) return null;
    let target: Reply | Comment | undefined = parent;
    if (replyId) target = (parent.replies || []).find((r) => r.id === replyId);
    if (!target) return null;
    target.likes = Math.max(0, (target.likes || 0) + delta);
    await uploadToOCI(commentsPath(gameId), JSON.stringify(comments), 'application/json');
    return target.likes;
    });
}

/* ---- Community notes ---- */

function notesPath(gameId: string): string {
    return `user-content/notes/${encodeURIComponent(gameId)}.json`;
}

export async function getNotes(gameId: string): Promise<CommunityNote[]> {
    const notes = (await readJsonFromOCI<CommunityNote[]>(notesPath(gameId))) || [];
    // Most-helpful first (helpful minus notHelpful), then newest.
    return notes.sort(
        (a, b) =>
            b.helpful - b.notHelpful - (a.helpful - a.notHelpful) ||
            new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
}

export async function addNote(
    gameId: string,
    n: Omit<CommunityNote, 'id' | 'createdAt' | 'helpful' | 'notHelpful'>
): Promise<CommunityNote> {
    return withLock(`notes:${gameId}`, async () => {
    const notes = (await readJsonFromOCI<CommunityNote[]>(notesPath(gameId))) || [];
    const note: CommunityNote = {
        ...n,
        id: newId(),
        createdAt: new Date().toISOString(),
        helpful: 0,
        notHelpful: 0
    };
    notes.push(note);
    await uploadToOCI(notesPath(gameId), JSON.stringify(notes), 'application/json');
    return note;
    });
}

export async function voteNote(
    gameId: string,
    noteId: string,
    vote: 'helpful' | 'notHelpful'
): Promise<CommunityNote | null> {
    return withLock(`notes:${gameId}`, async () => {
    const notes = (await readJsonFromOCI<CommunityNote[]>(notesPath(gameId))) || [];
    const note = notes.find((n) => n.id === noteId);
    if (!note) return null;
    if (vote === 'helpful') note.helpful = (note.helpful || 0) + 1;
    else note.notHelpful = (note.notHelpful || 0) + 1;
    await uploadToOCI(notesPath(gameId), JSON.stringify(notes), 'application/json');
    return note;
    });
}

/* ---- Public profiles + search ---- */

export async function getProfile(uid: string): Promise<PublicProfile | null> {
    if (!uid) return null;
    const profiles =
        (await readJsonFromOCI<Record<string, PublicProfile>>(OCI_PROFILES_PATH)) || {};
    const p = profiles[uid];
    if (!p) return null;
    const { location: _l, ...rest } = p; // location removed from public profiles
    return { ...rest, name: cleanDisplayName(rest.name) } as PublicProfile;
}

/**
 * Upsert a profile and optionally bump activity counters. Best-effort read-modify-write.
 * `bump` keys: gamesCreated | postsCount | commentsCount.
 */
export async function upsertProfile(
    uid: string,
    name: string,
    location: string | undefined,
    bump: Partial<Pick<PublicProfile, 'gamesCreated' | 'postsCount' | 'commentsCount'>> = {}
): Promise<PublicProfile | null> {
    if (!uid) return null;
    return withLock('profiles', async () => {
    const profiles =
        (await readJsonFromOCI<Record<string, PublicProfile>>(OCI_PROFILES_PATH)) || {};
    const now = new Date().toISOString();
    const existing = profiles[uid];
    const profile: PublicProfile = {
        uid,
        name: name || existing?.name || 'Anonymous',
        location: location || existing?.location,
        gamesCreated: (existing?.gamesCreated || 0) + (bump.gamesCreated || 0),
        postsCount: (existing?.postsCount || 0) + (bump.postsCount || 0),
        commentsCount: (existing?.commentsCount || 0) + (bump.commentsCount || 0),
        joinedAt: existing?.joinedAt || now,
        lastActiveAt: now
    };
    profiles[uid] = profile;
    await uploadToOCI(OCI_PROFILES_PATH, JSON.stringify(profiles), 'application/json');
    return profile;
    });
}

/** Search public profiles by name substring (case-insensitive). */
export async function searchProfiles(query: string, limit = 20): Promise<PublicProfile[]> {
    const q = (query || '').trim().toLowerCase();
    if (!q) return [];
    const profiles =
        (await readJsonFromOCI<Record<string, PublicProfile>>(OCI_PROFILES_PATH)) || {};
    return Object.values(profiles)
        .filter((p) => p.name.toLowerCase().includes(q))
        .sort((a, b) => new Date(b.lastActiveAt).getTime() - new Date(a.lastActiveAt).getTime())
        .slice(0, Math.max(0, limit))
        .map(({ location: _l, ...p }) => ({ ...p, name: cleanDisplayName(p.name) }) as PublicProfile); // location removed
}

/* ------------------------------------------------------------------ *
 * COINS + ITEM SHOP (virtual currency — NOT real money).
 *
 * Players earn Kazcoins by playing (hooked into the streak ping). They can list
 * items in the shop and buy each other's items; the seller earns the coins. Storage:
 *   user-stats/wallets.json          — { [uid]: { coins, updatedAt } }
 *   community/shop.json              — Item[] (active listings)
 *   user-stats/inventory/{uid}.json  — string[] of owned itemIds (idempotency key)
 *
 * Money-safety (even for virtual coins): buying checks balance + ownership, records
 * ownership FIRST (idempotency — a retry can't double-buy), then debits the buyer and
 * credits the seller. If a later step fails the buyer keeps the item uncharged
 * (fail-toward-the-user). Coins never go negative.
 * ------------------------------------------------------------------ */

const OCI_WALLETS_PATH = 'user-stats/wallets.json';
const OCI_SHOP_PATH = 'community/shop.json';

const COINS_PER_PLAY = 5;      // awarded once per streak ping (a real game open)
const COINS_STREAK_BONUS = 10; // extra when the daily streak increases
const MAX_ITEM_PRICE = 100_000;

export interface Wallet {
    coins: number;
    updatedAt: string;
    lastDaily?: string; // YYYY-MM-DD (UTC) of the last claimed daily bonus
}

const DAILY_BONUS = 25;

export interface ShopItem {
    id: string;
    sellerUid: string;
    sellerName: string;
    title: string;
    description: string;
    icon: string;       // an iconify id or short emoji
    price: number;      // in Kazcoins
    createdAt: string;
    active: boolean;
    soldCount: number;
}

export async function getWallet(uid: string): Promise<Wallet> {
    if (!uid) return { coins: 0, updatedAt: new Date().toISOString() };
    const wallets = (await readJsonFromOCI<Record<string, Wallet>>(OCI_WALLETS_PATH)) || {};
    return wallets[uid] || { coins: 0, updatedAt: new Date().toISOString() };
}

/** Adjust a uid's coin balance by delta (clamped at 0). Returns the new balance. */
export async function adjustCoins(uid: string, delta: number): Promise<number> {
    if (!uid) return 0;
    // All wallets live in one JSON file: serialize every balance change or two
    // concurrent adjustments clobber each other (lost or minted coins).
    return withLock('wallets', async () => {
    const wallets = (await readJsonFromOCI<Record<string, Wallet>>(OCI_WALLETS_PATH)) || {};
    const current = wallets[uid]?.coins || 0;
    const next = Math.max(0, current + delta);
    // Preserve other wallet fields (e.g. lastDaily) — only touch coins/updatedAt.
    wallets[uid] = { ...wallets[uid], coins: next, updatedAt: new Date().toISOString() };
    await uploadToOCI(OCI_WALLETS_PATH, JSON.stringify(wallets), 'application/json');
    return next;
    });
}

export interface DailyResult { claimed: boolean; amount: number; coins: number; }

/** Grant a once-per-UTC-day coin bonus. Idempotent within a day (no double claim). */
export async function claimDaily(uid: string): Promise<DailyResult> {
    if (!uid) return { claimed: false, amount: 0, coins: 0 };
    // Same 'wallets' lock as adjustCoins: without it two racing claims both pass
    // the lastDaily check and the bonus pays twice.
    return withLock('wallets', async () => {
    const wallets = (await readJsonFromOCI<Record<string, Wallet>>(OCI_WALLETS_PATH)) || {};
    const today = utcDateString();
    const w = wallets[uid] || { coins: 0, updatedAt: new Date().toISOString() };
    if (w.lastDaily === today) return { claimed: false, amount: 0, coins: w.coins };
    w.coins = (w.coins || 0) + DAILY_BONUS;
    w.lastDaily = today;
    w.updatedAt = new Date().toISOString();
    wallets[uid] = w;
    await uploadToOCI(OCI_WALLETS_PATH, JSON.stringify(wallets), 'application/json');
    return { claimed: true, amount: DAILY_BONUS, coins: w.coins };
    });
}

async function getInventory(uid: string): Promise<string[]> {
    if (!uid) return [];
    return (await readJsonFromOCI<string[]>(`user-stats/inventory/${encodeURIComponent(uid)}.json`)) || [];
}

async function saveInventory(uid: string, items: string[]): Promise<void> {
    await uploadToOCI(
        `user-stats/inventory/${encodeURIComponent(uid)}.json`,
        JSON.stringify(items),
        'application/json'
    );
}

export async function getShopItems(): Promise<ShopItem[]> {
    const items = (await readJsonFromOCI<ShopItem[]>(OCI_SHOP_PATH)) || [];
    return items
        .filter((i) => i.active)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export async function addShopItem(
    item: Omit<ShopItem, 'id' | 'createdAt' | 'active' | 'soldCount'>
): Promise<ShopItem> {
    return withLock('shop', async () => {
    const items = (await readJsonFromOCI<ShopItem[]>(OCI_SHOP_PATH)) || [];
    const price = Math.max(1, Math.min(MAX_ITEM_PRICE, Math.floor(item.price || 0)));
    const newItem: ShopItem = {
        ...item,
        price,
        id: newId(),
        createdAt: new Date().toISOString(),
        active: true,
        soldCount: 0
    };
    items.push(newItem);
    await uploadToOCI(OCI_SHOP_PATH, JSON.stringify(items), 'application/json');
    return newItem;
    });
}

export interface BuyResult {
    ok: boolean;
    error?: string;
    balance?: number;
    item?: ShopItem;
}

/* ------------------------------------------------------------------ *
 * KAZMARKET — a "stock market" for games/creations/posts (Giggles-style).
 * Players invest Kazcoins early; if others pile in afterward the price rises and
 * they can sell for a profit. Prices follow a LINEAR BONDING CURVE integrated
 * symmetrically for buy & sell, so there's no instant round-trip arbitrage — you
 * only profit when demand actually grows after you. Storage:
 *   market/assets.json          — { [assetId]: MarketAsset }
 *   market/positions/{uid}.json — { [assetId]: { shares, cost } }
 * Virtual coins only; buy debits the wallet, sell credits it (fail-toward-user).
 * ------------------------------------------------------------------ */

const OCI_MARKET_PATH = 'market/assets.json';
const PRICE_BASE = 5;       // price of the very first share
const PRICE_SLOPE = 0.25;   // price gained per outstanding share (steep enough that demand
                            // moves the price meaningfully — early investors profit when
                            // others pile in; still a symmetric curve so no instant arb).
const MAX_HISTORY = 120;

export interface PricePoint { t: number; p: number; }
export interface MarketAsset {
    id: string;              // e.g. "game:retro-bowl", "ai:{uuid}", "post:{id}"
    kind: 'game' | 'ai' | 'post';
    title: string;
    shares: number;          // total outstanding shares
    invested: number;        // lifetime coins invested (for volume display)
    priceHistory: PricePoint[];
    createdAt: string;
    updatedAt: string;
}
export interface Position { shares: number; cost: number; }

function priceAt(shares: number): number {
    return PRICE_BASE + PRICE_SLOPE * Math.max(0, shares);
}
/** Coins to buy `ds` shares starting from `s0` (integral of the price curve). */
function costToBuy(s0: number, ds: number): number {
    return PRICE_BASE * ds + PRICE_SLOPE * (s0 * ds + (ds * ds) / 2);
}
/** Shares obtained for spending `coins` starting from `s0` (invert the integral). */
function sharesForCoins(s0: number, coins: number): number {
    const b = PRICE_BASE + PRICE_SLOPE * s0;
    return (Math.sqrt(b * b + 2 * PRICE_SLOPE * coins) - b) / PRICE_SLOPE;
}

async function getMarket(): Promise<Record<string, MarketAsset>> {
    return (await readJsonFromOCI<Record<string, MarketAsset>>(OCI_MARKET_PATH)) || {};
}
async function saveMarket(m: Record<string, MarketAsset>): Promise<void> {
    await uploadToOCI(OCI_MARKET_PATH, JSON.stringify(m), 'application/json');
}
async function getPositions(uid: string): Promise<Record<string, Position>> {
    if (!uid) return {};
    return (await readJsonFromOCI<Record<string, Position>>(`market/positions/${encodeURIComponent(uid)}.json`)) || {};
}
async function savePositions(uid: string, p: Record<string, Position>): Promise<void> {
    await uploadToOCI(`market/positions/${encodeURIComponent(uid)}.json`, JSON.stringify(p), 'application/json');
}

export interface PublicAsset {
    id: string; kind: string; title: string; price: number; shares: number;
    invested: number; history: PricePoint[]; change: number;
}
function toPublicAsset(a: MarketAsset): PublicAsset {
    const price = priceAt(a.shares);
    const first = a.priceHistory[0]?.p ?? price;
    const change = first > 0 ? ((price - first) / first) * 100 : 0;
    return {
        id: a.id, kind: a.kind, title: a.title, price: Math.round(price * 100) / 100,
        shares: Math.round(a.shares * 100) / 100, invested: Math.round(a.invested),
        history: a.priceHistory.slice(-40), change: Math.round(change * 10) / 10
    };
}

/** Top market assets by lifetime volume (then recency). */
export async function listMarket(limit = 60): Promise<PublicAsset[]> {
    const m = await getMarket();
    return Object.values(m)
        .sort((a, b) => b.invested - a.invested || new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
        .slice(0, limit)
        .map(toPublicAsset);
}

export interface MarketPortfolio {
    coins: number;
    positions: Array<{ assetId: string; kind: string; title: string; shares: number; cost: number; price: number; value: number }>;
}
export async function getPortfolio(uid: string): Promise<MarketPortfolio> {
    const coins = (await getWallet(uid)).coins;
    const positions = await getPositions(uid);
    const m = await getMarket();
    const out = Object.entries(positions)
        .filter(([, p]) => p.shares > 0)
        .map(([assetId, p]) => {
            const a = m[assetId];
            const price = a ? priceAt(a.shares) : 0;
            return {
                assetId, kind: a?.kind || 'game', title: a?.title || assetId,
                shares: Math.round(p.shares * 100) / 100, cost: Math.round(p.cost),
                price: Math.round(price * 100) / 100, value: Math.round(p.shares * price)
            };
        });
    return { coins, positions: out };
}

/* ------------------------------------------------------------------ *
 * Admin stats — aggregate counts across every store (password-gated caller).
 * ------------------------------------------------------------------ */
export interface AdminStats {
    aiGames: number;
    totalStorageMB: number;
    posts: number;
    players: number;
    coinsInCirculation: number;
    wallets: number;
    shopItems: number;
    shopSales: number;
    marketAssets: number;
    marketInvested: number;
    gameHealth: { ok: number; broken: number; unchecked: number; noCover: number };
    topStreaks: PublicLeaderboardEntry[];
    recentGames: Array<{ id: string; title: string; creatorName?: string; creatorLocation?: string; createdAt: string; source?: string }>;
}

export async function getAdminStats(): Promise<AdminStats> {
    const [registry, posts, profiles, wallets, shop, market, leaderboard] = await Promise.all([
        getRegistry(),
        readJsonFromOCI<Post[]>(OCI_POSTS_PATH),
        readJsonFromOCI<Record<string, PublicProfile>>(OCI_PROFILES_PATH),
        readJsonFromOCI<Record<string, Wallet>>(OCI_WALLETS_PATH),
        readJsonFromOCI<ShopItem[]>(OCI_SHOP_PATH),
        readJsonFromOCI<Record<string, MarketAsset>>(OCI_MARKET_PATH),
        getLeaderboard(10)
    ]);
    const walletMap = wallets || {};
    const shopArr = shop || [];
    const marketMap = market || {};
    const totalBytes = registry.reduce((s, g) => s + (g.sizeBytes || 0), 0);

    // Game-health breakdown (AI games only; uploads aren't health-checked).
    const aiGamesList = registry.filter((g) => g.source !== 'upload');
    const gameHealth = {
        ok: aiGamesList.filter((g) => g.health === 'ok').length,
        broken: aiGamesList.filter((g) => g.health === 'broken').length,
        unchecked: aiGamesList.filter((g) => g.health !== 'ok' && g.health !== 'broken').length,
        noCover: aiGamesList.filter((g) => !g.coverUrl).length
    };

    return {
        aiGames: registry.length,
        totalStorageMB: Math.round((totalBytes / (1024 * 1024)) * 10) / 10,
        posts: (posts || []).length,
        players: Object.keys(profiles || {}).length,
        coinsInCirculation: Object.values(walletMap).reduce((s, w) => s + (w.coins || 0), 0),
        wallets: Object.keys(walletMap).length,
        shopItems: shopArr.length,
        shopSales: shopArr.reduce((s, i) => s + (i.soldCount || 0), 0),
        marketAssets: Object.keys(marketMap).length,
        marketInvested: Object.values(marketMap).reduce((s, a) => s + (a.invested || 0), 0),
        gameHealth,
        topStreaks: leaderboard,
        recentGames: registry
            .slice()
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 10)
            .map((g) => ({ id: g.id, title: g.title, creatorName: g.creatorName, creatorLocation: g.creatorLocation, createdAt: g.createdAt, source: g.source }))
    };
}

export interface TradeResult { ok: boolean; error?: string; balance?: number; asset?: PublicAsset; shares?: number; }

export async function tradeMarket(
    uid: string,
    args: { assetId: string; kind?: 'game' | 'ai' | 'post'; title?: string; action: 'buy' | 'sell'; amount: number }
): Promise<TradeResult> {
    if (!uid) return { ok: false, error: 'Missing player id.' };
    const { assetId, action } = args;
    const amount = Number(args.amount);
    if (!assetId || !Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Invalid trade.' };
    // Serialize trades: concurrent read-modify-writes on the shared market/wallet
    // JSON could double-spend shares/coins. One at a time in this process.
    return withLock('market', () => tradeMarketUnlocked(uid, args, action, amount));
}

async function tradeMarketUnlocked(
    uid: string,
    args: { assetId: string; kind?: 'game' | 'ai' | 'post'; title?: string; action: 'buy' | 'sell'; amount: number },
    action: 'buy' | 'sell',
    amount: number
): Promise<TradeResult> {
    const { assetId } = args;

    const m = await getMarket();
    const now = new Date().toISOString();
    let asset = m[assetId];

    if (action === 'buy') {
        const coins = Math.floor(amount);
        const wallet = await getWallet(uid);
        if (wallet.coins < coins) return { ok: false, error: `Not enough Kazcoins (need ${coins}, you have ${wallet.coins}).`, balance: wallet.coins };
        if (!asset) {
            if (!args.kind || !args.title) return { ok: false, error: 'Unknown asset.' };
            asset = { id: assetId, kind: args.kind, title: String(args.title).slice(0, 80), shares: 0, invested: 0, priceHistory: [{ t: Date.now(), p: priceAt(0) }], createdAt: now, updatedAt: now };
        }
        const ds = sharesForCoins(asset.shares, coins);
        if (!Number.isFinite(ds) || ds <= 0) return { ok: false, error: 'Trade too small.' };

        // Debit first (checked above), then grant shares; refund if the write fails.
        const balance = await adjustCoins(uid, -coins);
        try {
            asset.shares += ds;
            asset.invested += coins;
            asset.updatedAt = now;
            asset.priceHistory.push({ t: Date.now(), p: priceAt(asset.shares) });
            if (asset.priceHistory.length > MAX_HISTORY) asset.priceHistory = asset.priceHistory.slice(-MAX_HISTORY);
            m[assetId] = asset;
            await saveMarket(m);
            const positions = await getPositions(uid);
            const pos = positions[assetId] || { shares: 0, cost: 0 };
            pos.shares += ds; pos.cost += coins;
            positions[assetId] = pos;
            await savePositions(uid, positions);
        } catch (err) {
            await adjustCoins(uid, coins); // refund
            return { ok: false, error: 'Trade failed, refunded.' };
        }
        return { ok: true, balance, asset: toPublicAsset(asset), shares: Math.round(ds * 100) / 100 };
    }

    // SELL
    if (!asset) return { ok: false, error: 'Asset not found.' };
    const positions = await getPositions(uid);
    const pos = positions[assetId];
    if (!pos || pos.shares <= 0) return { ok: false, error: 'You have no shares to sell.' };
    const ds = Math.min(Number(amount), pos.shares);
    const refund = Math.max(0, Math.floor(costToBuy(asset.shares - ds, ds)));

    asset.shares = Math.max(0, asset.shares - ds);
    asset.updatedAt = now;
    asset.priceHistory.push({ t: Date.now(), p: priceAt(asset.shares) });
    if (asset.priceHistory.length > MAX_HISTORY) asset.priceHistory = asset.priceHistory.slice(-MAX_HISTORY);
    m[assetId] = asset;
    await saveMarket(m);

    const remaining = pos.shares - ds;
    pos.cost = remaining > 0 ? Math.round(pos.cost * (remaining / pos.shares)) : 0;
    pos.shares = remaining;
    if (pos.shares <= 0) delete positions[assetId];
    else positions[assetId] = pos;
    await savePositions(uid, positions);

    const balance = await adjustCoins(uid, refund);
    return { ok: true, balance, asset: toPublicAsset(asset), shares: Math.round(ds * 100) / 100 };
}

/**
 * Buy an item: the buyer pays coins, the seller earns them. Idempotent + fail-safe:
 *   1. validate (exists/active, not self-buy, not already owned, enough coins)
 *   2. record ownership FIRST (a retry then short-circuits at "already owned")
 *   3. debit buyer, credit seller (buyer keeps the item even if a credit hiccups)
 */
export async function buyShopItem(uid: string, itemId: string): Promise<BuyResult> {
    if (!uid) return { ok: false, error: 'Missing player id.' };
    // Serialize purchases: two concurrent buys racing the balance check could
    // both pass it, or clobber the shop soldCount / inventory writes.
    return withLock('shop', async () => {
    const items = (await readJsonFromOCI<ShopItem[]>(OCI_SHOP_PATH)) || [];
    const item = items.find((i) => i.id === itemId);
    if (!item || !item.active) return { ok: false, error: 'That item is no longer available.' };
    if (item.sellerUid === uid) return { ok: false, error: 'You cannot buy your own item.' };

    const inventory = await getInventory(uid);
    if (inventory.includes(itemId)) {
        const bal = (await getWallet(uid)).coins;
        return { ok: false, error: 'You already own this item.', balance: bal };
    }

    const wallet = await getWallet(uid);
    if (wallet.coins < item.price) {
        return { ok: false, error: `Not enough Kazcoins (need ${item.price}, you have ${wallet.coins}).`, balance: wallet.coins };
    }

    // 1) Ownership first = idempotency guard against double-buy on retry.
    inventory.push(itemId);
    await saveInventory(uid, inventory);

    // 2) Debit buyer, 3) credit seller, 4) bump sold count (best-effort after ownership).
    const balance = await adjustCoins(uid, -item.price);
    try {
        await adjustCoins(item.sellerUid, item.price);
        item.soldCount = (item.soldCount || 0) + 1;
        await uploadToOCI(OCI_SHOP_PATH, JSON.stringify(items), 'application/json');
    } catch (err) {
        console.error('buyShopItem: seller credit / soldCount update failed (non-fatal):', err);
    }

    return { ok: true, balance, item };
    });
}



/* ------------------------------------------------------------------ *
 * COMMUNITY: likes, follows, remix counts.
 *
 *   user-content/likes/{gameId}.json  — string[] of uids who liked the game (dedupe);
 *                                       the count is mirrored onto the registry entry
 *                                       so the gallery can show it without N reads.
 *   community/follows.json            — { [followerUid]: string[] of followed uids }
 * ------------------------------------------------------------------ */

const OCI_FOLLOWS_PATH = 'community/follows.json';
const MAX_FOLLOWING = 500;

function likesPath(gameId: string): string {
    return `user-content/likes/${encodeURIComponent(gameId)}.json`;
}

export async function getGameLikes(gameId: string, uid?: string): Promise<{ likes: number; liked: boolean }> {
    const uids = (await readJsonFromOCI<string[]>(likesPath(gameId))) || [];
    return { likes: uids.length, liked: !!uid && uids.includes(uid) };
}

/** Like or unlike a game for one uid (idempotent). Returns the new count + state. */
export async function setGameLike(
    gameId: string,
    uid: string,
    like: boolean
): Promise<{ likes: number; liked: boolean }> {
    const result = await withLock(`likes:${gameId}`, async () => {
        const uids = (await readJsonFromOCI<string[]>(likesPath(gameId))) || [];
        const has = uids.includes(uid);
        if (like === has) return { likes: uids.length, liked: has, changed: false };
        const next = like ? [...uids, uid] : uids.filter((u) => u !== uid);
        await uploadToOCI(likesPath(gameId), JSON.stringify(next), 'application/json');
        return { likes: next.length, liked: like, changed: true };
    });
    if (result.changed) await updateGameInRegistry(gameId, { likes: result.likes });
    return { likes: result.likes, liked: result.liked };
}

async function getFollowsMap(): Promise<Record<string, string[]>> {
    return (await readJsonFromOCI<Record<string, string[]>>(OCI_FOLLOWS_PATH)) || {};
}

export async function getFollowing(uid: string): Promise<string[]> {
    if (!uid) return [];
    return (await getFollowsMap())[uid] || [];
}

export async function getFollowerCount(uid: string): Promise<number> {
    if (!uid) return 0;
    const map = await getFollowsMap();
    let n = 0;
    for (const list of Object.values(map)) if (list.includes(uid)) n++;
    return n;
}

/** Follow or unfollow a creator (idempotent). Returns the follower's updated list. */
export async function setFollow(follower: string, target: string, follow: boolean): Promise<string[]> {
    return withLock('follows', async () => {
        const map = await getFollowsMap();
        const list = map[follower] || [];
        const has = list.includes(target);
        if (follow === has) return list;
        const next = follow ? [...list, target].slice(-MAX_FOLLOWING) : list.filter((u) => u !== target);
        map[follower] = next;
        if (!next.length) delete map[follower];
        await uploadToOCI(OCI_FOLLOWS_PATH, JSON.stringify(map), 'application/json');
        return next;
    });
}

/** Attach remixCount (published remixes of each game) and sourceTitle (what it remixes). */
export function withRemixInfo(games: PublicUserGame[], registry: UserGame[]): PublicUserGame[] {
    const counts: Record<string, number> = {};
    const titles: Record<string, string> = {};
    for (const g of registry) {
        titles[g.id] = g.title;
        // Count only remixes people can actually see, so the number matches the list.
        if (g.sourceGameId && isDisplayableGame(g)) counts[g.sourceGameId] = (counts[g.sourceGameId] || 0) + 1;
    }
    return games.map((g) => ({
        ...g,
        remixCount: counts[g.id] || 0,
        sourceTitle: g.sourceGameId ? titles[g.sourceGameId] : undefined
    }));
}
