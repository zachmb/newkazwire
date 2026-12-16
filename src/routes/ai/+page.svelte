<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/stores';
	import { goto } from '$app/navigation';
	import Icon from '@iconify/svelte';
	import { config } from '$lib/config';
	import { games } from '$lib/data/games';
	import { getCDNImageUrl, CDN_BASE_URL } from '$lib/utils/cdn';
	import { localAiGames, type LocalAiGame } from '$lib/stores/localAiGames';
	import { getUid, getPlayerName, setPlayerName } from '$lib/utils/streak';
	import NameGate from '$lib/components/ai/NameGate.svelte';
	import AiGameCard from '$lib/components/ai/AiGameCard.svelte';
	import { challengeFor } from '$lib/challenges';
	import { getCreatorKey } from '$lib/utils/creatorKey';

	// --- Identity (account-free) ---
	// playerName is the public creator attribution; empty ('' / 'Anonymous') means
	// the player hasn't named themselves yet and the name-gate must run first.
	let playerName = '';
	$: hasName = !!playerName && playerName !== 'Anonymous';

	// --- Mode: build with AI vs. upload your own HTML ---
	let mode: 'create' | 'upload' = 'create';

	let prompt = '';
	let title = '';
	let description = '';
	let isGenerating = false;
	let isPublishing = false;
	let publishSuccess = false;
	let publishedId = '';
	let publishedPublicUrl = '';
	let error = '';
	let generatedGame: any = null;

	// Whether to reveal the name-gate inline (triggered when a gated action is attempted).
	let showNameGate = false;

	// --- Upload state ---
	let uploadTitle = '';
	let uploadDescription = '';
	let uploadCode = '';
	let uploadFileName = '';
	let isUploading = false;
	let uploadError = '';
	let uploadSuccess = false;
	let uploadedId = '';
	let uploadedPublicPath = '';

	/**
	 * Capture the game's first canvas frame as a PNG data URL for the gallery cover.
	 * Renders the code in a hidden SAME-ORIGIN srcdoc iframe (so we can read its
	 * canvas, the public codeUrl is cross-origin and can't be captured), waits for it
	 * to draw, then reads the largest canvas. Best-effort: resolves '' on any failure
	 * so it never blocks publishing.
	 */
	function captureCover(code: string): Promise<string> {
		return new Promise((resolve) => {
			let done = false;
			const finish = (v: string) => { if (!done) { done = true; try { iframe.remove(); } catch {} resolve(v); } };
			const iframe = document.createElement('iframe');
			iframe.setAttribute('sandbox', 'allow-scripts allow-same-origin');
			iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:900px;height:600px;border:0;';
			iframe.srcdoc = code;
			document.body.appendChild(iframe);
			// Reject a blank/near-uniform frame (empty or all-black canvas) so the game
			// falls back to generated cover art instead of shipping a black tile.
			const isBlank = (c: HTMLCanvasElement): boolean => {
				try {
					const s = document.createElement('canvas');
					s.width = 32;
					s.height = 18;
					const ctx = s.getContext('2d');
					if (!ctx) return false;
					ctx.drawImage(c, 0, 0, 32, 18);
					const d = ctx.getImageData(0, 0, 32, 18).data;
					let min = 255, max = 0, sumA = 0;
					for (let i = 0; i < d.length; i += 4) {
						const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
						if (lum < min) min = lum;
						if (lum > max) max = lum;
						sumA += d[i + 3];
					}
					return max - min < 12 || sumA === 0; // uniform color or fully transparent
				} catch {
					return false;
				}
			};
			const grab = () => {
				try {
					const doc = iframe.contentWindow?.document;
					const canvases = doc ? Array.from(doc.querySelectorAll('canvas')) : [];
					const c = canvases.sort((a, b) => (b.width * b.height) - (a.width * a.height))[0];
					if (c && c.width > 0 && c.height > 0 && !isBlank(c)) {
						finish(c.toDataURL('image/png'));
						return;
					}
				} catch {}
				finish('');
			};
			// Give the game ~1.8s to render a frame, then snapshot.
			setTimeout(grab, 1800);
			setTimeout(() => finish(''), 4000); // hard cap
		});
	}

	let communityGames: any[] = [];
	let communityGamesLoading = true;

	// Real cover if the game has one, otherwise the generated cover art (never a blank tile).
	const coverFor = (g: any) =>
		g.coverUrl || `/api/ai/cover/${g.id}?t=${encodeURIComponent(g.title || 'AI Game')}`;

	// The player's own saved AI games (localStorage-backed).
	$: myGames = $localAiGames;

	let remixId = $page.url.searchParams.get('remix');
	// A remix source is either a built-in catalog game or a community (AI Lab) game.
	let sourceGame: { title: string; description: string; creatorName?: string } | null | undefined = remixId
		? games.find((g) => g.href.endsWith(`/${remixId}`))
		: null;
	let sourceIsCommunity = false;
	let sourceCode = ''; // real source of the community game being remixed or improved

	// --- Improve: the creator edits their own published game in place ---
	let improveId: string | null = $page.url.searchParams.get('improve');
	let improveGame: { id: string; title: string; description: string } | null = null;
	let improveLoading = false;
	let updateSuccess = false;

	// --- Weekly challenge ---
	const challenge = challengeFor();
	let enterChallenge = $page.url.searchParams.get('challenge') === challenge.id;

	/** Fetch a community game's metadata + current source. */
	async function loadCommunityGame(id: string) {
		const res = await fetch(`/api/ai/user-g/${encodeURIComponent(id)}`);
		const data = await res.json().catch(() => null);
		if (!res.ok || !data?.game) throw new Error(data?.error || 'Game not found');
		let code = '';
		try {
			const c = await fetch(data.game.codeUrl, { cache: 'no-store' });
			if (c.ok) code = await c.text();
		} catch {
			/* metadata-only remix */
		}
		return { game: data.game, code };
	}

	/** Switch the form to "improve this game" for a game the player published. */
	function startImprove(id: string, title_: string, description_: string, code: string) {
		improveId = id;
		improveGame = { id, title: title_, description: description_ };
		sourceCode = code;
		remixId = null;
		sourceGame = null;
		title = title_;
		description = description_;
		prompt = '';
		generatedGame = null;
		publishSuccess = false;
		updateSuccess = false;
		error = '';
		mode = 'create';
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	function cancelImprove() {
		improveId = null;
		improveGame = null;
		sourceCode = '';
		title = '';
		description = '';
	}

	let streamProgress = 0; // rough char count for a live progress feel
	let fixStatus = ''; // shown while the auto-fix loop repairs a broken first draft

	/** Gate helper: returns true if the player is named; otherwise reveals the gate. */
	function ensureNamed(): boolean {
		const name = getPlayerName();
		playerName = name; // keep reactive UI (hero chip, hints) in sync
		if (name && name !== 'Anonymous') return true;
		showNameGate = true;
		error = '';
		return false;
	}

	function onNameSaved() {
		playerName = getPlayerName();
		showNameGate = false;
	}

	async function handleGenerate() {
		if (!prompt) {
			error = improveId ? 'Describe what you want to change.' : 'Please describe the game you want to make.';
			return;
		}
		// NAME-GATE: a player must name themselves before generating.
		if (!ensureNamed()) return;

		isGenerating = true;
		error = '';
		generatedGame = null;
		publishSuccess = false;
		publishedId = '';
		publishedPublicUrl = '';
		updateSuccess = false;
		streamProgress = 0;

		try {
			// Remix: hand the AI the ACTUAL source game code (best-effort fetch of the
			// static build) so it edits the real game, not a guess from the description.
			let remixCode: string | undefined = sourceCode || undefined;
			if (sourceGame && remixId && !sourceIsCommunity) {
				try {
					const srcRes = await fetch(`${CDN_BASE_URL}/game/static/${remixId}/index.html`);
					if (srcRes.ok) {
						const html = await srcRes.text();
						if (html && html.toLowerCase().includes('<html')) remixCode = html;
					}
				} catch { /* fall back to the description-only remix */ }
			}

			const response = await fetch('/api/ai/generate', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					prompt,
					title,
					description,
					remixContext: improveGame
						? `Title: ${improveGame.title}, Description: ${improveGame.description}`
						: sourceGame
							? `Title: ${sourceGame.title}, Description: ${sourceGame.description}`
							: undefined,
					remixCode
				})
			});

			if (!response.ok || !response.body) {
				const text = await response.text();
				throw new Error(text || 'Failed to generate');
			}

			// --- Consume SSE stream ---
			const reader = response.body.getReader();
			const decoder = new TextDecoder();
			let buffer = '';
			let codeAccumulator = '';

			outer: while (true) {
				const { done, value } = await reader.read();
				if (done) break;

				buffer += decoder.decode(value, { stream: true });
				const lines = buffer.split('\n');
				buffer = lines.pop() ?? '';

				for (const line of lines) {
					if (!line.startsWith('data: ')) continue;
					const payload = line.slice(6);
					if (payload === '[PING]') continue; // heartbeat
					if (payload === '[DONE]') break outer;
					if (payload.startsWith('[ERROR]')) {
						throw new Error(decodeURIComponent(payload.slice(8)));
					}
					// New format: URL-encoded token payload. Fallback keeps compatibility with older streams.
					if (payload.startsWith('[TOK]')) {
						codeAccumulator += decodeURIComponent(payload.slice(5));
					} else {
						codeAccumulator += payload.replace(/\\n/g, '\n');
					}
					streamProgress = codeAccumulator.length;
				}
			}

			// Strip any accidental markdown fences
			let gameCode = codeAccumulator.trim();
			if (gameCode.startsWith('```html')) {
				gameCode = gameCode
					.replace(/^```html/, '')
					.replace(/```$/, '')
					.trim();
			} else if (gameCode.startsWith('```')) {
				gameCode = gameCode.replace(/^```/, '').replace(/```$/, '').trim();
			}

			// AI-generated title: if the player didn't name it, adopt the name the AI
			// gave the game in its own <title> (its start screen). Never leave it blank.
			if (!title.trim()) {
				const m = gameCode.match(/<title>\s*([^<]{1,60}?)\s*<\/title>/i);
				const aiTitle = m && m[1].trim();
				title = aiTitle && !/^(document|untitled|game|snake)$/i.test(aiTitle) ? aiTitle : 'Untitled Game';
			}

			const blob = new Blob([gameCode], { type: 'text/html' });
			const codeUrl = URL.createObjectURL(blob);

			// Save to localStorage for persistence across sessions
			const savedId = localAiGames.saveGame({
				id: crypto.randomUUID(),
				title,
				description: description || '',
				code: gameCode,
				createdAt: new Date().toISOString(),
				prompt
			});

			generatedGame = { title, code: gameCode, localId: savedId, codeUrl };

			// Save to sessionStorage for full-screen playback
			sessionStorage.setItem('ephemeral_ai_game', JSON.stringify({ title, code: gameCode }));

			// HEALTH GATE (server-authoritative): render the game in headless Chromium and
			// verify it's actually LIVE — it animates and/or responds to real injected input
			// and throws no errors — not just "drew one non-blank frame" (a dead title screen
			// passes that). If it's broken the server makes a bounded repair and re-verifies;
			// we adopt the repaired source + its real cover and retry up to twice. The final
			// health verdict is what we publish, so a game in the gallery is one that worked.
			let cover = '';
			let health: 'ok' | 'broken' | 'unknown' = 'unknown';
			let attempt = 0;
			while (attempt < 2) {
				attempt++;
				fixStatus =
					attempt === 1 ? 'Testing your game in a real browser…' : 'First try had a snag — auto-fixing and re-testing…';
				try {
					const vRes = await fetch('/api/ai/verify', {
						method: 'POST',
						headers: { 'Content-Type': 'application/json' },
						body: JSON.stringify({ code: generatedGame.code, title, description })
					});
					const v = await vRes.json().catch(() => null);
					if (!vRes.ok || !v) break; // gate errored; publish what we have (health stays 'unknown')

					// Host has no browser → can't verify server-side; fall back to the local probe.
					if (v.available === false) {
						cover = await captureCover(generatedGame.code);
						health = 'unknown';
						break;
					}

					// Adopt any repaired source the server produced (so local play + publish match).
					if (typeof v.code === 'string' && v.code) {
						generatedGame = { ...generatedGame, code: v.code };
						sessionStorage.setItem('ephemeral_ai_game', JSON.stringify({ title, code: v.code }));
						try {
							// saveGame dedupes by id, so re-saving with savedId updates the local mirror.
							localAiGames.saveGame({ id: savedId, title, description, code: v.code, prompt });
						} catch {
							/* local mirror is best-effort */
						}
					}
					if (typeof v.cover === 'string' && v.cover.startsWith('data:image/')) cover = v.cover;

					if (v.ok) {
						health = 'ok';
						break; // verified working — stop
					}
					health = 'broken';
					// not ok: loop again (the verify route already tried one repair; a second
					// pass re-tests the adopted code and can repair once more) up to the cap.
				} catch {
					break;
				}
			}
			// Fall back to a local cover if the server never produced one (e.g. no browser).
			if (!cover) cover = await captureCover(generatedGame.code);
			fixStatus = '';

			// Every generated game is auto-published to the community gallery with the
			// verified cover + health verdict. Best-effort: a publish hiccup still leaves
			// the game playable locally. An improvement replaces the creator's own game.
			if (improveId) await updateGame(cover, health);
			else await publishGame(cover, health);
		} catch (err: any) {
			error = err.message;
		} finally {
			isGenerating = false;
		}
	}

	async function publishGame(precapturedCover?: string, health: 'ok' | 'broken' | 'unknown' = 'unknown') {
		if (!generatedGame || isPublishing || publishSuccess) return;

		isPublishing = true;
		try {
			// Use the cover captured by the health gate, or snapshot one now (same-origin
			// srcdoc) as a fallback for any caller that didn't pass one.
			const cover = precapturedCover ?? (await captureCover(generatedGame.code));
			const response = await fetch('/api/ai/user-g', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title,
					description,
					code: generatedGame.code,
					sourceGameId: remixId,
					creatorName: getPlayerName(),
					creatorUid: getUid(),
					creatorKey: getCreatorKey(),
					source: 'ai',
					cover,
					// The server-verified health verdict (ok/broken/unknown) from the gate above.
					health,
					challenge: enterChallenge ? challenge.id : undefined
				})
			});

			const data = await response.json();
			if (!response.ok) throw new Error(data.error || 'Failed to publish');

			publishSuccess = true;
			publishedId = data.gameId;
			publishedPublicUrl = data.publicUrl || '';
		} catch (err: any) {
			// Surface but don't block. The game is still playable from this page.
			error = err.message;
		} finally {
			isPublishing = false;
		}
	}

	/** Publish an improvement over the creator's existing game (same link, likes, comments). */
	async function updateGame(cover: string, health: 'ok' | 'broken' | 'unknown') {
		if (!generatedGame || !improveId) return;
		isPublishing = true;
		try {
			const res = await fetch(`/api/ai/user-g/${improveId}/update`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ code: generatedGame.code, creatorKey: getCreatorKey(), cover, health })
			});
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || 'Failed to update');
			updateSuccess = true;
			publishSuccess = true;
			publishedId = improveId;
			publishedPublicUrl = '';
			// The next change builds on this version.
			sourceCode = generatedGame.code;
			prompt = '';
		} catch (err: any) {
			error = err.message;
		} finally {
			isPublishing = false;
		}
	}

	// --- Upload flow ---
	function onFilePicked(e: Event) {
		uploadError = '';
		const input = e.target as HTMLInputElement;
		const file = input.files?.[0];
		if (!file) return;
		uploadFileName = file.name;
		if (!uploadTitle) uploadTitle = file.name.replace(/\.html?$/i, '');
		const reader = new FileReader();
		reader.onload = () => {
			uploadCode = typeof reader.result === 'string' ? reader.result : '';
		};
		reader.onerror = () => { uploadError = 'Could not read that file. Try again or paste the HTML.'; };
		reader.readAsText(file);
	}

	async function handleUpload() {
		uploadError = '';
		if (!uploadTitle.trim()) { uploadError = 'Please give your game a title.'; return; }
		if (!uploadCode.trim()) { uploadError = 'Select a .html file or paste your game code.'; return; }
		if (!uploadCode.toLowerCase().includes('<html') && !uploadCode.toLowerCase().includes('<!doctype')) {
			uploadError = "That doesn't look like an HTML game. It should contain an <html> document.";
			return;
		}
		// NAME-GATE also applies to uploads.
		if (!ensureNamed()) return;

		isUploading = true;
		try {
			const response = await fetch('/api/ai/user-g', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					title: uploadTitle.trim(),
					description: uploadDescription.trim(),
					code: uploadCode,
					creatorName: getPlayerName(),
					creatorUid: getUid(),
					creatorKey: getCreatorKey(),
					source: 'upload'
				})
			});
			const data = await response.json();
			if (!response.ok) throw new Error(data.error || 'Upload failed');

			uploadSuccess = true;
			uploadedId = data.gameId;
			uploadedPublicPath = data.publicPath || (data.gameId ? `/ai/user-g/${data.gameId}` : '');
		} catch (err: any) {
			uploadError = err.message || 'Upload failed';
		} finally {
			isUploading = false;
		}
	}

	function resetUpload() {
		uploadTitle = '';
		uploadDescription = '';
		uploadCode = '';
		uploadFileName = '';
		uploadError = '';
		uploadSuccess = false;
		uploadedId = '';
		uploadedPublicPath = '';
	}

	// --- My Games card actions ---
	function openMyGame(g: LocalAiGame) {
		try {
			sessionStorage.setItem('ephemeral_ai_game', JSON.stringify({ title: g.title, code: g.code }));
		} catch { /* ignore */ }
		goto('/ai/play');
	}

	function remixMyGame(g: LocalAiGame) {
		mode = 'create';
		title = `${g.title} (Remix)`;
		prompt = g.prompt ? `Remix this game: ${g.prompt}` : `Remix and improve "${g.title}".`;
		description = g.description || '';
		generatedGame = null;
		publishSuccess = false;
		error = '';
		window.scrollTo({ top: 0, behavior: 'smooth' });
	}

	onMount(async () => {
		window.scrollTo(0, 0);
		playerName = getPlayerName();
		if (improveId) {
			improveLoading = true;
			try {
				const { game, code } = await loadCommunityGame(improveId);
				if (game.editable && game.creatorUid && game.creatorUid === getUid()) {
					startImprove(game.id, game.title, game.description || '', code);
					window.scrollTo(0, 0);
				} else {
					// Not theirs: offer a remix instead (credited to the original creator).
					improveId = null;
					remixId = game.id;
					sourceIsCommunity = true;
					sourceGame = { title: game.title, description: game.description || '', creatorName: game.creatorName };
					sourceCode = code;
				}
			} catch {
				improveId = null;
				error = "Couldn't load that game to improve.";
			} finally {
				improveLoading = false;
			}
		} else if (remixId && !sourceGame) {
			try {
				const { game, code } = await loadCommunityGame(remixId);
				sourceIsCommunity = true;
				sourceGame = { title: game.title, description: game.description || '', creatorName: game.creatorName };
				sourceCode = code;
			} catch {
				remixId = null;
			}
		}
		try {
			const res = await fetch('/api/ai/gallery');
			const data = await res.json();
			if (res.ok) communityGames = (data.games || []).slice(0, 6);
		} catch {
			// silently fail
		} finally {
			communityGamesLoading = false;
		}
	});
</script>

<svelte:head>
</svelte:head>

<div class="min-h-screen bg-base-200 p-4 font-sans text-base-content">
	<div class="mx-auto flex w-full max-w-3xl flex-col gap-6">
		<!-- Header: one clear title, theme link kept small/secondary -->
		<div class="flex flex-col gap-3 pt-2 sm:flex-row sm:items-start sm:justify-between">
			<div class="min-w-0">
				<h1 class="text-3xl font-bold">AI Lab</h1>
				<p class="text-base-content/60">
					Describe a game and the AI builds it in seconds. Everything you make is shared to the community gallery.
				</p>
			</div>
			<div class="flex flex-none items-center gap-2">
				{#if hasName}
					<span class="badge badge-primary badge-lg gap-1"><Icon icon="mdi:account-circle" />{playerName}</span>
				{/if}
				<a href="/ai/theme" class="btn btn-ghost btn-sm"><Icon icon="mdi:palette" /> Make a theme</a>
			</div>
		</div>

		<!-- Name gate (shown when a gated action is attempted without a name) -->
		{#if showNameGate && !hasName}
			<NameGate on:saved={onNameSaved} />
		{/if}

			{#if mode === 'create'}
				<div class="flex flex-col gap-6">
					<!-- Generation Form -->
					<section class="card bg-base-100 border border-base-300 shadow-sm">
						<div class="card-body">
							<h2 class="card-title">{improveGame ? 'Improve your game' : 'Create a new game'}</h2>

						{#if improveLoading}
							<div class="alert"><span class="loading loading-spinner loading-sm"></span> Loading your game…</div>
						{:else if improveGame}
							<div class="alert">
								<span class="badge badge-primary">Improving</span>
								<a href="/ai/user-g/{improveGame.id}" class="truncate font-bold hover:underline">{improveGame.title}</a>
								<button type="button" class="btn btn-ghost btn-xs ml-auto" on:click|preventDefault={cancelImprove}>Start a new game instead</button>
							</div>
							<p class="text-sm text-base-content/60">The AI edits your current version. The link, likes and comments stay the same.</p>
						{:else if sourceGame}
							<div class="alert">
								<span class="badge badge-primary">Remixing</span>
								<span class="min-w-0 truncate"><span class="font-bold">{sourceGame.title}</span>{#if sourceGame.creatorName && sourceGame.creatorName !== 'Anonymous'}<span class="opacity-60">{` by ${sourceGame.creatorName}`}</span>{/if}</span>
								<button
									type="button"
									class="btn btn-ghost btn-xs ml-auto"
									on:click|preventDefault={() => { remixId = null; sourceGame = null; sourceCode = ''; sourceIsCommunity = false; }}
								>Cancel remix</button>
							</div>
						{/if}

						<div class="flex w-full flex-col gap-4">
							<label class="form-control w-full">
								<span class="label-text text-base font-semibold">{improveGame ? 'What do you want to change?' : sourceGame ? 'What should the remix change?' : 'What game do you want to make?'}</span>
								<textarea
									class="textarea textarea-bordered h-32 w-full text-base"
									placeholder={improveGame || sourceGame ? 'e.g. Make the player faster, add a boss fight, add sound effects…' : 'e.g. A neon-style space shooter where you dodge asteroids and collect power-ups...'}
									bind:value={prompt}
									disabled={isGenerating}
								/>
							</label>

							{#if !improveGame}
							<label class="form-control w-full">
								<span class="label-text">Title <span class="opacity-60">(optional — the AI names it for you)</span></span>
								<input
									type="text"
									placeholder="Leave blank and the AI will name it"
									class="input input-bordered w-full"
									bind:value={title}
									disabled={isGenerating}
								/>
							</label>

							<!-- Weekly challenge entry -->
							<div class="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-box border border-base-300 px-4 py-3 text-sm">
								<label class="flex cursor-pointer items-center gap-2">
									<input type="checkbox" class="checkbox checkbox-primary checkbox-sm" bind:checked={enterChallenge} disabled={isGenerating} />
									<span>Enter this week's challenge: <b>{challenge.theme}</b></span>
								</label>
								<span class="text-base-content/50">{challenge.blurb}</span>
								<span class="ml-auto flex gap-3">
									{#if !prompt}
										<button type="button" class="link link-hover font-semibold" on:click={() => { prompt = challenge.example; enterChallenge = true; }}>Use an example</button>
									{/if}
									<a href="/ai/challenge" class="link link-primary font-semibold">See entries</a>
								</span>
							</div>
							{/if}

							{#if !hasName && !showNameGate}
								<p class="text-sm text-base-content/60">
									You'll be asked to add your name before generating. It's shown as the creator.
								</p>
							{/if}

							{#if error}
								<div class="alert alert-error">
									<Icon icon="mdi:alert-circle" />
									<span>{error}</span>
								</div>
							{/if}

							<button
								type="button"
								class="btn btn-primary"
								on:click|preventDefault={handleGenerate}
								disabled={isGenerating}
							>
								{#if isGenerating}
									<span class="loading loading-spinner"></span>
									{improveGame ? 'Updating your game…' : 'Generating your game…'}
								{:else}
									<Icon icon="mdi:auto-fix" />
									{improveGame ? 'Update game' : sourceGame ? 'Generate remix' : 'Generate game'}
								{/if}
							</button>
							<div class="flex flex-wrap items-center justify-between gap-2 text-xs text-base-content/50">
								<span>Free to use.</span>
								<button type="button" class="link link-hover font-semibold" on:click={() => (mode = 'upload')}>or upload your own HTML game</button>
							</div>
						</div>
						</div>
					</section>

					<!-- Result / progress: only appears once there's something to show -->
					{#if isGenerating || generatedGame}
					<section class="card bg-base-100 border border-base-300">
						<div class="card-body">
						{#if isGenerating}
							<div class="flex flex-col gap-6">
								<div class="alert">
									<span class="loading loading-spinner loading-lg text-primary"></span>
									<div>
										<h3 class="font-bold">AI is coding your game...</h3>
										<p class="text-sm text-base-content/60">
											{#if fixStatus}{fixStatus}{:else if streamProgress > 0}{streamProgress.toLocaleString()} characters written...{:else}Connecting to AI... this takes ~2 minutes{/if}
										</p>
									</div>
								</div>

								{#if communityGames.length > 0}
									<div>
										<p class="mb-3 text-sm font-bold text-base-content/50">Play community games while you wait:</p>
										<div class="grid grid-cols-3 gap-2">
											{#each communityGames as g}
												<a href="/ai/user-g/{g.id}" target="_blank" class="flex flex-col gap-1">
													<img src={coverFor(g)} alt="" loading="lazy" class="aspect-video w-full rounded-lg border border-base-300 bg-base-200 object-cover" />
													<span class="line-clamp-1 text-xs font-bold">{g.title}</span>
												</a>
											{/each}
										</div>
										<a href="/ai/gallery" target="_blank" class="link link-primary mt-3 flex items-center justify-center gap-1 text-xs font-bold">
											See all community games <Icon icon="mdi:arrow-right" class="text-xs" />
										</a>
									</div>
								{:else if !communityGamesLoading}
									<div class="flex flex-col items-center gap-3 py-8 text-center text-base-content/40">
										<Icon icon="mdi:controller" class="text-6xl" />
										<p class="text-sm font-bold">No community games yet.<br />Yours will be the first!</p>
									</div>
								{:else}
									<div class="flex justify-center py-8">
										<span class="loading loading-spinner loading-md text-primary"></span>
									</div>
								{/if}
							</div>
						{:else if generatedGame}
							<div class="flex flex-col gap-6">
								<div class="flex flex-wrap items-center justify-between gap-3">
									<h3 class="card-title text-success">{updateSuccess ? 'Game updated!' : 'Game ready!'}</h3>
									<div class="card-actions">
										{#if isPublishing}
											<span class="btn btn-ghost no-animation">
												<span class="loading loading-spinner loading-sm"></span>
												Publishing…
											</span>
										{:else if !publishSuccess}
											<button type="button" class="btn btn-accent" on:click|preventDefault={() => (improveId ? updateGame('', 'unknown') : publishGame())}>
												<Icon icon="mdi:cloud-upload" />
												Retry publish
											</button>
										{/if}
										<a class="btn btn-primary" href="/ai/play">
											Open game
											<Icon icon="mdi:play" />
										</a>
									</div>
								</div>

								{#if publishSuccess}
									<div class="alert alert-success">
										<Icon icon="mdi:check-circle" />
										<div class="flex flex-col">
											<span class="font-bold">{updateSuccess ? 'Your game is updated. Same link, new version.' : 'Published to the community gallery!'}</span>
											<a href={publishedPublicUrl || `/ai/user-g/${publishedId}`} class="link break-all font-bold">
												{publishedPublicUrl || `View public page & share`}
											</a>
										</div>
									</div>
									{#if publishedId && !improveGame}
										<div class="flex flex-wrap items-center justify-between gap-3 rounded-box border border-base-300 px-4 py-3">
											<div>
												<div class="font-bold">Not quite right?</div>
												<div class="text-sm text-base-content/60">Tell the AI what to change: faster, harder, a boss, sound effects…</div>
											</div>
											<button
												type="button"
												class="btn btn-outline btn-sm"
												on:click={() => startImprove(publishedId, title, description, generatedGame.code)}
											>
												<Icon icon="mdi:pencil" /> Make changes
											</button>
										</div>
									{/if}
								{/if}
								<div class="aspect-video w-full overflow-hidden rounded-box border border-base-300 bg-black">
									<iframe
										id="game-preview"
										title="AI Generated Game"
										class="h-full w-full border-0"
										srcdoc={generatedGame.code}
										sandbox="allow-scripts allow-modals allow-pointer-lock"
									/>
								</div>
							</div>
						{/if}
						</div>
					</section>
					{/if}
				</div>
			{:else}
				<!-- UPLOAD MODE -->
				<section class="card bg-base-100 border border-base-300 shadow-sm">
					<div class="card-body">
					<div class="flex items-center justify-between gap-2">
						<h2 class="card-title">Upload your own game</h2>
						<button type="button" class="link link-hover text-sm font-semibold" on:click={() => (mode = 'create')}>← Build with AI</button>
					</div>

					{#if uploadSuccess}
						<div class="flex flex-col items-center gap-5 py-8 text-center">
							<Icon icon="mdi:check-circle" class="text-5xl text-success" />
							<div>
								<h3 class="card-title justify-center text-success">Game uploaded!</h3>
								<p class="mt-1 text-base-content/60">Your game is live in the community gallery.</p>
							</div>
							<div class="flex flex-wrap justify-center gap-3">
								<a class="btn btn-primary" href={uploadedPublicPath}>
									<Icon icon="mdi:play" /> Open your game
								</a>
								<button type="button" class="btn btn-ghost" on:click={resetUpload}>
									<Icon icon="mdi:plus" /> Upload another
								</button>
							</div>
						</div>
					{:else}
						<p class="text-base-content/60">
							Have a self-contained HTML game? Upload the <code class="rounded bg-base-200 px-1.5 py-0.5 text-sm">.html</code> file or paste its code below. It should be a single file that runs on its own.
						</p>

						<div class="grid grid-cols-1 gap-5 lg:grid-cols-2">
							<div class="flex flex-col gap-4">
								<label class="form-control w-full">
									<span class="label-text">Game title</span>
									<input
										type="text"
										placeholder="My awesome game"
										class="input input-bordered w-full"
										bind:value={uploadTitle}
										disabled={isUploading}
									/>
								</label>

								<label class="form-control w-full">
									<span class="label-text">Description <span class="opacity-60">(optional)</span></span>
									<textarea
										class="textarea textarea-bordered h-24 w-full"
										placeholder="A short line about how it plays..."
										bind:value={uploadDescription}
										disabled={isUploading}
									/>
								</label>

								<div class="form-control w-full">
									<span class="label-text">Choose a .html file</span>
									<label class="flex cursor-pointer items-center gap-3 rounded-box border border-base-300 p-4">
										<Icon icon="mdi:file-code-outline" class="text-3xl text-primary" />
										<span class="min-w-0 flex-1">
											<span class="block truncate font-bold">{uploadFileName || 'Click to select a .html file'}</span>
											<span class="block text-xs text-base-content/50">or paste your code on the right</span>
										</span>
										<input type="file" accept=".html,text/html" class="hidden" on:change={onFilePicked} disabled={isUploading} />
									</label>
								</div>
							</div>

							<label class="form-control w-full">
								<span class="label-text">Or paste HTML</span>
								<textarea
									class="textarea textarea-bordered h-full min-h-[16rem] w-full font-mono text-sm"
									placeholder={'<!DOCTYPE html>\n<html>...</html>'}
									bind:value={uploadCode}
									disabled={isUploading}
								/>
							</label>
						</div>

						{#if !hasName && !showNameGate}
							<p class="text-sm text-base-content/60">
								You'll be asked to add your name before uploading. It's shown as the creator.
							</p>
						{/if}

						{#if uploadError}
							<div class="alert alert-error">
								<Icon icon="mdi:alert-circle" />
								<span>{uploadError}</span>
							</div>
						{/if}

						<button
							type="button"
							class="btn btn-primary"
							on:click|preventDefault={handleUpload}
							disabled={isUploading}
						>
							{#if isUploading}
								<span class="loading loading-spinner"></span>
								Uploading...
							{:else}
								<Icon icon="mdi:cloud-upload" />
								Upload game
							{/if}
						</button>
					{/if}
					</div>
				</section>
			{/if}

			<!-- My AI Games -->
			<section class="flex flex-col gap-4">
				<div class="flex items-center justify-between gap-2">
					<h2 class="text-lg font-bold">My AI games</h2>
					{#if myGames.length > 0}
						<span class="badge badge-lg">{myGames.length}</span>
					{/if}
				</div>

				{#if myGames.length > 0}
					<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
						{#each myGames as g (g.id)}
							<AiGameCard game={g} on:open={(e) => openMyGame(e.detail)} on:remix={(e) => remixMyGame(e.detail)} />
						{/each}
					</div>
				{:else}
					<div class="flex flex-col items-center gap-2 rounded-box border border-dashed border-base-300 py-8 text-center text-base-content/50">
						<Icon icon="mdi:gamepad-variant-outline" class="text-4xl" />
						<p class="text-sm">No games yet. Build one above and it'll show up here.</p>
					</div>
				{/if}
			</section>

			<!-- Community creations (a horizontal rail, not a competing sidebar) -->
			<section class="flex flex-col gap-3">
				<div class="flex items-center justify-between gap-2">
					<h2 class="text-lg font-bold">Community creations</h2>
					<a href="/ai/gallery" class="link link-primary text-sm font-bold">See all</a>
				</div>
				{#if communityGamesLoading}
					<div class="flex justify-center py-6"><span class="loading loading-spinner loading-md text-primary"></span></div>
				{:else if communityGames.length > 0}
					<div class="no-scrollbar flex gap-3 overflow-x-auto pb-1">
						{#each communityGames as g}
							<a href="/ai/user-g/{g.id}" class="card w-44 flex-none overflow-hidden border border-base-300 bg-base-100 transition-shadow hover:shadow-md">
								<img src={coverFor(g)} alt="" loading="lazy" class="aspect-video w-full bg-base-200 object-cover" />
								<div class="card-body gap-0.5 p-3">
									<div class="line-clamp-1 text-sm font-bold">{g.title}</div>
									<div class="truncate text-xs text-base-content/50">by {g.creatorName && g.creatorName !== 'Anonymous' ? g.creatorName : 'a player'}</div>
								</div>
							</a>
						{/each}
					</div>
				{:else}
					<p class="text-sm text-base-content/60">No published AI games yet. Yours could be the first.</p>
				{/if}
			</section>

			<!-- How it works (compact footer, de-emphasized) -->
			<section class="card border border-base-300 bg-base-100">
				<div class="card-body gap-3">
					<h2 class="text-sm font-bold uppercase tracking-wide opacity-50">How it works</h2>
					<div class="grid gap-4 sm:grid-cols-3">
						<div class="flex items-start gap-2"><span class="badge badge-primary">1</span><p class="text-sm">Describe the game you want (or upload your own HTML file).</p></div>
						<div class="flex items-start gap-2"><span class="badge badge-primary">2</span><p class="text-sm">The AI writes a complete, playable game in one file — nothing to install.</p></div>
						<div class="flex items-start gap-2"><span class="badge badge-primary">3</span><p class="text-sm">Play it instantly; it's auto-shared to the gallery to remix.</p></div>
					</div>
				</div>
			</section>
	</div>
</div>
