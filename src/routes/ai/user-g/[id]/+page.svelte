<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { page } from '$app/stores';
	import Icon from '@iconify/svelte';
	import { config } from '$lib/config';
	import GameRail from '$lib/components/GameRail.svelte';
	import { games } from '$lib/data/games';
	import { getCDNImageUrl } from '$lib/utils/cdn';
	import HeroGameCard from '$lib/components/HeroGameCard.svelte';
	import { pingStreak, getUid } from '$lib/utils/streak';
	import CommunityNotes from '$lib/components/social/CommunityNotes.svelte';
	import CommentSection from '$lib/components/social/CommentSection.svelte';

	export let data: { game: any; related?: any };

	// Seed from the SSR load so the <title> + first paint have the real game; the
	// client fetch below still refreshes it (and drives play-counting).
	let game: any = data?.game ?? null;
	let isLoading = !game;
	let error = '';

	// Keep in sync on client-side navigation to another game (load reruns, data changes).
	$: if (data?.game && data.game.id !== game?.id) {
		game = data.game;
		isLoading = false;
	}

	// Discovery under the game: its remixes and the creator's other games.
	$: related = data?.related ?? null;
	const coverFor = (g: any) =>
		g.coverUrl || `/api/ai/cover/${g.id}?t=${encodeURIComponent(g.title || 'AI Game')}`;
	$: creatorLabel = game?.creatorName && game.creatorName !== 'Anonymous' ? game.creatorName : 'this creator';
	let isPlaying = false;

	// --- Likes, follows, ownership (account-free: keyed by the local kazwire_uid) ---
	let myUid = '';
	let likes = 0;
	let liked = false;
	let likeBusy = false;
	let followers = 0;
	let isFollowing = false;
	let followBusy = false;
	$: isCreator = !!game?.creatorUid && !!myUid && game.creatorUid === myUid;
	// Improving in place needs the private creator key (games published before keys can only be remixed).
	$: isOwner = isCreator && !!game?.editable;
	$: canFollow = !!game?.creatorUid && !!myUid && !isCreator;

	async function loadSocial() {
		if (!game?.id) return;
		likes = game.likes || 0;
		try {
			const r = await fetch(`/api/ai/user-g/${game.id}/like?uid=${encodeURIComponent(myUid)}`);
			const d = await r.json();
			if (r.ok) { likes = d.likes; liked = d.liked; }
		} catch { /* keep registry count */ }
		if (game.creatorUid) {
			try {
				const r = await fetch(`/api/follow?uid=${encodeURIComponent(myUid)}&target=${encodeURIComponent(game.creatorUid)}`);
				const d = await r.json();
				if (r.ok) { followers = d.followers; isFollowing = d.isFollowing; }
			} catch { /* optional */ }
		}
	}

	async function toggleLike() {
		if (likeBusy || !myUid) return;
		likeBusy = true;
		const want = !liked;
		// Optimistic: flip now, reconcile with the server's count.
		liked = want;
		likes += want ? 1 : -1;
		try {
			const r = await fetch(`/api/ai/user-g/${game.id}/like`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ uid: myUid, like: want })
			});
			const d = await r.json();
			if (!r.ok) throw new Error(d.error || 'Could not save your like');
			likes = d.likes;
			liked = d.liked;
		} catch (e: any) {
			liked = !want;
			likes += want ? -1 : 1;
			showToast(e.message || 'Could not save your like', 'error');
		} finally {
			likeBusy = false;
		}
	}

	async function toggleFollow() {
		if (followBusy || !canFollow) return;
		followBusy = true;
		try {
			const r = await fetch('/api/follow', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ uid: myUid, target: game.creatorUid, follow: !isFollowing })
			});
			const d = await r.json();
			if (!r.ok) throw new Error(d.error || 'Could not follow');
			isFollowing = d.isFollowing;
			followers = d.followers;
			if (isFollowing) showToast(`Following ${game.creatorName}. Their new games show up in your Following tab.`);
		} catch (e: any) {
			showToast(e.message || 'Could not follow', 'error');
		} finally {
			followBusy = false;
		}
	}

	// --- Fullscreen / Expand Logic (matching g/[id] page) ---
	let frameContainer: HTMLDivElement;
	let expanded: boolean = false;

	async function expandiFrame() {
		// Always await the render before touching frameContainer: HeroGameCard's
		// bind:playing sets isPlaying before dispatching 'play', so a guarded tick()
		// would be skipped and the fullscreen styling would never apply (game off-screen).
		isPlaying = true;
		pingStreak();
		await tick();
		if (!frameContainer) return;
		document.body.style.overflow = 'hidden';
		frameContainer.style.position = 'fixed';
		frameContainer.style.top = '0px';
		frameContainer.style.bottom = '0px';
		frameContainer.style.left = '0px';
		frameContainer.style.right = '0px';
		frameContainer.style.height = '100%';
		frameContainer.style.width = '100%';
		frameContainer.style.zIndex = '500';
		frameContainer.style.border = 'none';
		expanded = true;
	}

	function shrinkiFrame() {
		if (!frameContainer) return;
		document.body.style.overflow = 'auto';
		frameContainer.style.position = 'relative';
		frameContainer.style.top = 'auto';
		frameContainer.style.bottom = 'auto';
		frameContainer.style.left = 'auto';
		frameContainer.style.right = 'auto';
		frameContainer.style.height = '100%';
		frameContainer.style.width = '100%';
		frameContainer.style.zIndex = '';
		frameContainer.style.border = 'none';
		expanded = false;
	}

	let isFakeFullscreen = false;
	function toggleFakeFullscreen() {
		if (!frameContainer) return;
		isFakeFullscreen = !isFakeFullscreen;
		if (isFakeFullscreen) {
			document.body.style.overflow = 'hidden';
			frameContainer.style.position = 'fixed';
			frameContainer.style.inset = '0';
			frameContainer.style.height = '100vh';
			frameContainer.style.width = '100vw';
			frameContainer.style.zIndex = '9999';
		} else {
			document.body.style.overflow = '';
			frameContainer.style.position = 'relative';
			frameContainer.style.inset = 'auto';
			frameContainer.style.height = '100%';
			frameContainer.style.width = '100%';
			frameContainer.style.zIndex = '';
		}
	}

	// Lightweight toast (replaces blocking alert() dialogs).
	let toast = '';
	let toastKind: 'success' | 'error' = 'success';
	let toastTimer: ReturnType<typeof setTimeout>;
	function showToast(msg: string, kind: 'success' | 'error' = 'success') {
		toast = msg;
		toastKind = kind;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = ''), 3200);
	}

	let showShareModal = false;
	let shareCopied = false;

	function shareLink(): string {
		return `https://kazwire.com/ai/user-g/${game?.id ?? $page.params.id}`;
	}

	async function copyShareLink() {
		try {
			await navigator.clipboard.writeText(shareLink());
			shareCopied = true;
			setTimeout(() => (shareCopied = false), 2000);
		} catch {
			// clipboard blocked: the link is still shown to copy manually
		}
	}

	// Opening Share auto-copies the link (with a "Copied!" confirmation).
	function openShare() {
		showShareModal = true;
		copyShareLink();
	}

	$: mappedGames = games.map((g) => ({
		...g,
		image: getCDNImageUrl(g.image)
	}));

	async function fetchGame() {
		try {
			const res = await fetch(`/api/ai/user-g/${$page.params.id}`);
			const body = await res.json();
			if (!res.ok) throw new Error(body.error || 'Failed to fetch game');
			game = body.game;
			if (body.related) related = body.related;
		} catch (err: any) {
			error = err.message;
		} finally {
			isLoading = false;
		}
	}

	// --- Report broken → regenerate ---
	let isReporting = false;

	async function reportBroken() {
		if (isReporting) return;
		isReporting = true;
		try {
			const res = await fetch(`/api/ai/user-g/${$page.params.id}/report`, {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({})
			});
			const data = await res.json();

			if (res.status === 429) {
				showToast(data.error || 'This game has hit its regeneration limit for now.', 'error');
				return;
			}
			if (!res.ok || !data?.success) {
				throw new Error(data?.error || 'Could not regenerate the game');
			}

			const remaining = data.remaining ?? 0;
			showToast(`Fixed the game! ${remaining} regeneration${remaining === 1 ? '' : 's'} left`);

			// Reload the fixed build: re-fetch, then cache-bust the iframe src so the
			// browser doesn't serve the old broken bundle.
			await fetchGame();
			if (game?.codeUrl) {
				const sep = game.codeUrl.includes('?') ? '&' : '?';
				// Reassign `game` (not just the property) so the iframe `src` re-renders.
				game = { ...game, codeUrl: `${game.codeUrl}${sep}v=${Date.now()}` };
			}
		} catch (err: any) {
			showToast(err.message || 'Something went wrong', 'error');
		} finally {
			isReporting = false;
		}
	}

	// --- Playtime tracking (quality proxy) ---
	// Accumulate ACTIVE (tab-visible) time on the game, then report it once when the
	// player leaves so the gallery can rank + show average playtime per game.
	let playStart = 0; // 0 = not counting; else the ms timestamp the current segment began
	let accumMs = 0;
	let playtimeSent = false;

	function startCounting() {
		if (playStart === 0) playStart = Date.now();
	}
	function pauseCounting() {
		if (playStart !== 0) {
			accumMs += Date.now() - playStart;
			playStart = 0;
		}
	}
	function flushPlaytime() {
		pauseCounting();
		const id = game?.id;
		if (playtimeSent || !id || accumMs < 2000) return;
		playtimeSent = true;
		const body = JSON.stringify({ gameId: id, ms: accumMs });
		try {
			// sendBeacon survives the page unload; fetch keepalive is the fallback.
			if (navigator.sendBeacon) {
				navigator.sendBeacon('/api/ai/playtime', new Blob([body], { type: 'application/json' }));
			} else {
				fetch('/api/ai/playtime', {
					method: 'POST',
					headers: { 'Content-Type': 'application/json' },
					body,
					keepalive: true
				});
			}
		} catch {
			/* telemetry is best-effort */
		}
	}

	/** "~2m 15s" / "~45s" — compact average-playtime label. */
	function fmtPlaytime(sec: number): string {
		if (!sec || sec < 1) return '';
		if (sec < 60) return `~${sec}s`;
		const m = Math.floor(sec / 60);
		const s = sec % 60;
		return s ? `~${m}m ${s}s` : `~${m}m`;
	}

	onMount(() => {
		window.scrollTo(0, 0);
		// The SSR load usually already provided the game; only fetch if it didn't.
		myUid = getUid();
		const afterLoad = () => {
			if (game?.id) {
				startCounting();
				loadSocial();
			}
		};
		if (game) afterLoad();
		else fetchGame().then(afterLoad);

		// Pause/resume across tab visibility so idle background time isn't counted.
		const onVis = () => (document.hidden ? pauseCounting() : startCounting());
		// Report on the terminal events (leaving the page / SPA navigation away).
		const onHide = () => flushPlaytime();
		document.addEventListener('visibilitychange', onVis);
		window.addEventListener('pagehide', onHide);

		return () => {
			document.removeEventListener('visibilitychange', onVis);
			window.removeEventListener('pagehide', onHide);
			flushPlaytime();
		};
	});
</script>

<svelte:head>
</svelte:head>

<div class="font-sans min-h-screen bg-base-200 p-4 text-base-content">
	<div class="mx-auto grid max-w-[1800px] grid-cols-1 gap-6 lg:grid-cols-[1fr_5fr_2fr]">
		<!-- Left Rail -->
		<aside class="hidden h-full min-w-0 lg:block">
			<GameRail games={mappedGames} />
		</aside>

		<!-- Main Content -->
		<main class="flex min-w-0 flex-col gap-6">
			{#if isLoading}
				<div class="card h-96 items-center justify-center bg-base-100 border border-base-300">
					<div class="card-body items-center justify-center gap-4">
						<span class="loading loading-spinner loading-lg text-primary"></span>
						<p class="font-bold">Loading game...</p>
					</div>
				</div>
			{:else if error}
				<div class="alert alert-error">
					<Icon icon="mdi:alert-circle" class="text-2xl" />
					<div class="flex flex-col">
						<span class="font-bold">Error loading game</span>
						<span>{error}</span>
					</div>
				</div>
			{:else if game}
				<div class="flex flex-col gap-6">
					<!-- Player Card -->
					<HeroGameCard
						game={{
							name: game.title,
							developer: game.creatorName || 'AI',
							image: '/logo.png'
						}}
						id={game.id}
						bind:playing={isPlaying}
						on:play={expandiFrame}
						on:share={openShare}
						on:fullscreen={toggleFakeFullscreen}
					>
						<div
							id="frame"
							class="relative h-full w-full overflow-hidden rounded-lg bg-black"
							bind:this={frameContainer}
						>
							<iframe
								src={game.codeUrl}
								class="h-full w-full"
								title={game.title}
								allow="accelerometer; gamepad; gyroscope; camera; microphone; clipboard-write; display-capture; fullscreen"
							/>
						</div>
					</HeroGameCard>

					<!-- Exit Expanded Button -->
					{#if expanded && !isFakeFullscreen}
						<button
							class="btn btn-circle btn-error fixed left-4 top-4 z-[501] shadow-lg"
							on:click={shrinkiFrame}
							aria-label="Exit Fullscreen"
						>
							<Icon icon="mdi:close" class="h-6 w-6 text-white" />
						</button>
					{/if}

					<!-- Exit Fake Fullscreen Button -->
					{#if isFakeFullscreen}
						<button
							class="btn btn-circle btn-error fixed right-4 top-4 z-[10000] shadow-lg"
							on:click={toggleFakeFullscreen}
							aria-label="Exit Fullscreen"
						>
							<Icon icon="mdi:close" class="h-6 w-6 text-white" />
						</button>
					{/if}

					<!-- Share Modal -->
					{#if showShareModal}
						<div
							class="modal modal-open"
							on:click={() => (showShareModal = false)}
							on:keydown={(e) => e.key === 'Escape' && (showShareModal = false)}
							role="button"
							tabindex="0"
						>
							<div
								class="modal-box max-w-2xl text-center"
								on:click|stopPropagation
								on:keydown|stopPropagation
								role="dialog"
								aria-modal="true"
								tabindex="-1"
							>
								<h3 class="text-2xl font-bold">Share this game!</h3>
								<p class="py-2 text-sm opacity-60">
									{#if shareCopied}<span class="font-bold text-success">Link copied to your clipboard ✓</span>{:else}Link copied, or copy it again below.{/if}
								</p>
								<div class="join mb-4 w-full">
									<input
										readonly
										value={shareLink()}
										class="input input-bordered join-item w-full flex-1 truncate font-mono text-sm"
										on:focus={(e) => e.currentTarget.select()}
									/>
									<button class="btn btn-primary join-item" on:click={copyShareLink}>
										<Icon icon={shareCopied ? 'mdi:check' : 'mdi:content-copy'} />
										{shareCopied ? 'Copied!' : 'Copy link'}
									</button>
								</div>
								<div class="modal-action justify-center">
									<button class="btn btn-neutral" on:click={() => (showShareModal = false)}>
										Close
									</button>
								</div>
							</div>
						</div>
					{/if}

					<!-- Game Info & Review -->
					<div class="grid grid-cols-1 gap-6 md:grid-cols-2">
						<!-- Info -->
						<div class="card bg-base-100 border border-base-300">
							<div class="card-body">
							<div class="flex items-center justify-between">
								<h1 class="card-title text-3xl">{game.title}</h1>
								<button
									type="button"
									class="btn btn-ghost btn-sm gap-1 text-lg font-bold {liked ? 'text-primary' : ''}"
									on:click={toggleLike}
									disabled={likeBusy || isCreator}
									aria-pressed={liked}
									aria-label={liked ? 'Unlike' : 'Like'}
								>
									<Icon icon={liked ? 'mdi:heart' : 'mdi:heart-outline'} />
									<span>{likes}</span>
								</button>
							</div>
							{#if game.sourceGameId && game.sourceTitle}
								<a href="/ai/user-g/{game.sourceGameId}" class="flex w-fit items-center gap-1 text-sm font-semibold text-base-content/60 hover:text-primary">
									<Icon icon="mdi:source-fork" /> Remixed from {game.sourceTitle}
								</a>
							{/if}
							{#if game.challenge}
								<a href="/ai/challenge" class="badge badge-primary badge-outline gap-1"><Icon icon="mdi:trophy-outline" />Challenge entry · {game.challenge}</a>
							{/if}
							<p class="leading-relaxed text-base-content/70">{game.description}</p>
							<div class="mt-4 flex flex-wrap gap-8">
								<div class="flex flex-col gap-1">
									<div class="text-xs font-bold uppercase tracking-wider opacity-40">Created by</div>
									{#if game.creatorUid}
										<!-- Attribution links to the creator's public profile -->
										<div class="flex flex-wrap items-center gap-2">
											<a
												href="/u/{game.creatorUid}"
												class="flex items-center gap-1.5 font-bold underline-offset-2 transition-colors hover:text-primary hover:underline"
											>
												<Icon icon="mdi:account-circle" class="text-primary" />
												{game.creatorName || 'Anonymous'}{#if game.creatorLocation}<span class="opacity-50">· {game.creatorLocation}</span>{/if}
											</a>
											{#if canFollow}
												<button
													type="button"
													class="btn btn-xs {isFollowing ? 'btn-ghost' : 'btn-outline btn-primary'}"
													on:click={toggleFollow}
													disabled={followBusy}
												>{isFollowing ? 'Following' : 'Follow'}</button>
											{/if}
										</div>
									{:else}
										<div class="flex items-center gap-1.5 font-bold">
											<Icon icon="mdi:account-circle" class="text-primary" />
											{game.creatorName || 'Anonymous'}{#if game.creatorLocation}<span class="opacity-50">· {game.creatorLocation}</span>{/if}
										</div>
									{/if}
								</div>
								<div class="flex flex-col gap-1">
									<div class="text-xs font-bold uppercase tracking-wider opacity-40">Created on</div>
									<div class="font-bold">{new Date(game.createdAt).toLocaleDateString()}</div>
								</div>
								<div class="flex flex-col gap-1">
									<div class="text-xs font-bold uppercase tracking-wider opacity-40">Plays</div>
									<div class="font-bold">{(game.playSessions || 0).toLocaleString()}</div>
								</div>
								{#if game.remixCount}
									<div class="flex flex-col gap-1">
										<div class="text-xs font-bold uppercase tracking-wider opacity-40">Remixes</div>
										<div class="font-bold">{game.remixCount}</div>
									</div>
								{/if}
								{#if game.avgPlaySec && game.playSessions}
									<!-- Average playtime: a proxy for how engaging the game actually is. -->
									<div class="flex flex-col gap-1">
										<div class="text-xs font-bold uppercase tracking-wider opacity-40">Avg. playtime</div>
										<div class="flex items-center gap-1 font-bold text-primary" title="{game.playSessions} play{game.playSessions === 1 ? '' : 's'}">
											<Icon icon="mdi:timer-outline" />
											{fmtPlaytime(game.avgPlaySec)}
										</div>
									</div>
								{/if}
							</div>

							<div class="card-actions mt-6">
								{#if isOwner}
									<a href="/ai?improve={game.id}" class="btn btn-primary">
										<Icon icon="mdi:pencil" />
										Improve your game
									</a>
									<a href="/ai?remix={game.id}" class="btn btn-outline">
										<Icon icon="mdi:source-fork" />
										Remix
									</a>
								{:else}
									<a href="/ai?remix={game.id}" class="btn btn-primary">
										<Icon icon="mdi:auto-fix" />
										Remix this Game
									</a>
								{/if}
								<button
									class="btn btn-outline"
									on:click={reportBroken}
									disabled={isReporting}
								>
									{#if isReporting}
										<span class="loading loading-spinner loading-sm"></span>
										Regenerating…
									{:else}
										<Icon icon="mdi:wrench-outline" />
										Report broken
									{/if}
								</button>
								<a
									href={`/market?asset=ai:${game.id}&kind=ai&title=${encodeURIComponent(game.title)}`}
									class="btn btn-outline"
									title="Invest Kazcoins in this creation on KazMarket"
								>
									<Icon icon="mdi:chart-line" /> Invest
								</a>
							</div>
							</div>
						</div>

						<!-- Like -->
						<div class="card self-start bg-base-100 border border-base-300">
							<div class="card-body">
							<h3 class="card-title">Did you have fun?</h3>
							<p class="text-sm opacity-60">
								{#if isCreator}Likes from players show up here and on your profile.{:else}A like helps {game.creatorName && game.creatorName !== 'Anonymous' ? game.creatorName : 'the creator'} climb the Top list.{/if}
							</p>
							<div class="flex items-center gap-4">
								<button
									type="button"
									class="btn btn-lg {liked ? 'btn-primary' : 'btn-outline'}"
									on:click={toggleLike}
									disabled={likeBusy || isCreator}
									aria-pressed={liked}
								>
									<Icon icon={liked ? 'mdi:heart' : 'mdi:heart-outline'} class="text-2xl" />
									{liked ? 'Liked' : 'Like'}
								</button>
								<span class="text-sm font-bold opacity-60">{likes} {likes === 1 ? 'like' : 'likes'}</span>
							</div>
							</div>
						</div>
					</div>

					{#if related?.remixes?.length || related?.moreByCreator?.length}
						{#each [
							{ key: 'remixes', title: 'Remixes of this game', total: related.remixTotal, list: related.remixes, more: '' },
							{ key: 'creator', title: `More by ${creatorLabel}`, total: related.creatorTotal, list: related.moreByCreator, more: game.creatorUid ? `/u/${game.creatorUid}` : '' }
						] as section (section.key)}
							{#if section.list?.length}
								<section class="flex flex-col gap-3">
									<div class="flex items-baseline justify-between gap-2">
										<h3 class="text-lg font-bold">{section.title} <span class="text-sm font-semibold opacity-50">{section.total}</span></h3>
										{#if section.more && section.total > section.list.length}
											<a href={section.more} class="link link-hover text-sm font-semibold opacity-70">See all</a>
										{/if}
									</div>
									<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
										{#each section.list as g (g.id)}
											<a href="/ai/user-g/{g.id}" class="card overflow-hidden border border-base-300 bg-base-100 shadow-sm transition-shadow hover:shadow-lg">
												<figure class="aspect-video bg-base-300">
													<img src={coverFor(g)} alt={g.title} loading="lazy" class="h-full w-full object-cover" />
												</figure>
												<div class="flex flex-col gap-1 p-3">
													<div class="truncate text-sm font-bold">{g.title}</div>
													<div class="flex items-center gap-3 text-xs font-bold opacity-60">
														{#if section.key === 'remixes'}<span class="truncate">by {g.creatorName || 'Anonymous'}</span>{/if}
														<span class="flex items-center gap-1 text-primary"><Icon icon="mdi:heart" />{g.likes || 0}</span>
														<span class="flex items-center gap-1"><Icon icon="mdi:play" />{g.playSessions || 0}</span>
													</div>
												</div>
											</a>
										{/each}
									</div>
								</section>
							{/if}
						{/each}
					{/if}

					<!-- Community context + discussion -->
					<CommunityNotes gameId={game.id} />
					<CommentSection gameId={game.id} />
				</div>
			{/if}
		</main>

		<!-- Toast -->
		{#if toast}
			<div class="toast toast-center toast-bottom z-[2000]">
				<div
					class="alert {toastKind === 'success' ? 'alert-success' : 'alert-error'}"
					role="status"
				>
					<Icon icon={toastKind === 'success' ? 'mdi:check-circle' : 'mdi:alert-circle'} class="text-lg" />
					<span>{toast}</span>
				</div>
			</div>
		{/if}

		<!-- Right Column -->
		<aside class="flex flex-col gap-6">
			<div class="card bg-base-100 border border-base-300">
				<div class="card-body">
					<h3 class="card-title text-lg">Pro Tip</h3>
					<p class="text-sm leading-relaxed opacity-70">
						Like a game but wish it had a boss, more levels or a different look? Hit Remix and tell the AI what to change. Your remix credits the original creator.
					</p>
				</div>
			</div>
		</aside>
	</div>
</div>
