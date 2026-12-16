<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '@iconify/svelte';
	import { config } from '$lib/config';
	import GameRail from '$lib/components/GameRail.svelte';
	import { games } from '$lib/data/games';
	import { getCDNImageUrl } from '$lib/utils/cdn';
	import { getUid } from '$lib/utils/streak';
	import { challengeFor } from '$lib/challenges';

	const challenge = challengeFor();
	// Creators this player follows (uids); the Following tab filters the gallery to them.
	let following: string[] = [];

	let userGames: any[] = [];
	let isLoading = true;
	let error = '';
	let sort: 'new' | 'top' | 'following' = 'new';
	let query = '';

	// Client-side search over the loaded gallery (title, description, creator).
	$: baseGames = sort === 'following' ? userGames.filter((g) => g.creatorUid && following.includes(g.creatorUid)) : userGames;
	$: shownGames = query.trim()
		? baseGames.filter((g) => {
				const q = query.trim().toLowerCase();
				return (
					(g.title || '').toLowerCase().includes(q) ||
					(g.description || '').toLowerCase().includes(q) ||
					(g.creatorName || '').toLowerCase().includes(q)
				);
			})
		: baseGames;

	$: mappedGames = games.map((g) => ({
		...g,
		image: getCDNImageUrl(g.image)
	}));

	// Cover for a game: the captured canvas snapshot if it has one, else generated
	// on-brand art so every game shows a real cover (never a blank tile).
	const coverFor = (g: any) =>
		g.coverUrl || `/api/ai/cover/${g.id}?t=${encodeURIComponent(g.title || 'AI Game')}`;

	/** "~2m 15s" / "~45s" — compact average-playtime label (quality proxy). */
	function fmtPlaytime(sec: number): string {
		if (!sec || sec < 1) return '';
		if (sec < 60) return `~${sec}s`;
		const m = Math.floor(sec / 60);
		const s = sec % 60;
		return s ? `~${m}m ${s}s` : `~${m}m`;
	}

	async function fetchGallery() {
		isLoading = true;
		error = '';
		try {
			// Reads registry.json from OCI; sort is ranked server-side.
			const res = await fetch('/api/ai/gallery?sort=' + (sort === 'top' ? 'top' : 'new'));
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || 'Failed to fetch gallery');
			userGames = data.games || [];
		} catch (err: any) {
			error = err.message;
		} finally {
			isLoading = false;
		}
	}

	function setSort(s: 'new' | 'top' | 'following') {
		if (s === sort) return;
		const refetch = (s === 'top') !== (sort === 'top');
		sort = s;
		if (refetch) fetchGallery();
	}

	async function loadFollowing() {
		try {
			const r = await fetch('/api/follow?uid=' + encodeURIComponent(getUid()));
			const d = await r.json();
			if (r.ok) following = d.following || [];
		} catch {
			/* optional */
		}
	}

	onMount(() => {
		window.scrollTo(0, 0);
		fetchGallery();
		loadFollowing();
	});
</script>

<svelte:head>
</svelte:head>

<div class="font-sans min-h-screen bg-base-200 p-4 text-base-content">
	<div class="mx-auto grid max-w-[1800px] grid-cols-1 gap-6 lg:grid-cols-[1fr_7fr]">
		<!-- Left Rail (same 1/8 width as the rest of the site) -->
		<aside class="hidden h-full min-w-0 lg:block">
			<GameRail games={mappedGames} />
		</aside>

		<!-- Main Content -->
		<main class="flex min-w-0 flex-col gap-6">
			<!-- Header -->
			<div class="card bg-base-100 border border-base-300">
				<div class="card-body">
				<div class="flex items-start justify-between gap-6">
					<div>
						<h1 class="card-title text-4xl">Community Gallery</h1>
						<p class="mt-2 text-lg text-base-content/60">
							Play and review games built by the community.
						</p>
						<a href="/ai/challenge" class="mt-3 inline-flex items-center gap-2 text-sm font-semibold hover:text-primary">
							<Icon icon="mdi:trophy-outline" class="text-primary" />
							This week's challenge: <span class="text-primary">{challenge.theme}</span>
							<Icon icon="mdi:arrow-right" />
						</a>
					</div>
					<Icon icon="mdi:view-gallery" class="hidden h-12 w-12 flex-none text-accent md:block" />
				</div>

				<!-- Controls: search left, sort + create right -->
				<div class="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<input
						type="search"
						bind:value={query}
						placeholder="Search games…"
						aria-label="Search community games"
						class="input input-bordered sm:w-72"
					/>
					<div class="flex items-center gap-3">
						<!-- Sort / recommendation toggle -->
						<div class="join">
							<button
								on:click={() => setSort('top')}
								class="btn join-item {sort === 'top' ? 'btn-primary' : ''}"
							>
								<Icon icon="mdi:fire" /> Top
							</button>
							<button
								on:click={() => setSort('new')}
								class="btn join-item {sort === 'new' ? 'btn-primary' : ''}"
							>
								<Icon icon="mdi:clock-outline" /> Newest
							</button>
							<button
								on:click={() => setSort('following')}
								class="btn join-item {sort === 'following' ? 'btn-primary' : ''}"
							>
								<Icon icon="mdi:account-heart-outline" /> Following
							</button>
						</div>
						<a href="/ai" class="btn btn-primary">
							<Icon icon="mdi:creation" />
							Create
						</a>
					</div>
				</div>
				</div>
			</div>

			<div class="min-h-[400px]">
				{#if isLoading}
					<div class="flex h-64 flex-col items-center justify-center gap-4">
						<span class="loading loading-spinner loading-lg text-primary"></span>
						<p class="font-bold">Loading community magic...</p>
					</div>
				{:else if error}
					<div class="alert alert-error">
						<Icon icon="mdi:alert-circle" />
						<span>{error}</span>
					</div>
				{:else if userGames.length === 0}
					<div class="flex h-64 flex-col items-center justify-center gap-4 text-center text-base-content/40">
						<Icon icon="mdi:controller-off" class="text-8xl" />
						<h3 class="text-2xl font-bold">No AI games yet!</h3>
						<p>Be the first to create one in the Lab.</p>
					</div>
				{:else if sort === 'following' && baseGames.length === 0}
					<div class="flex h-64 flex-col items-center justify-center gap-3 text-center">
						<Icon icon="mdi:account-heart-outline" class="text-6xl opacity-20" />
						<h3 class="text-xl font-bold opacity-60">{following.length ? 'No games from creators you follow yet' : "You aren't following anyone yet"}</h3>
						<p class="max-w-sm text-sm opacity-60">Open a game you like and hit Follow next to the creator's name. Their new games will show up here.</p>
						<button class="btn btn-sm" on:click={() => setSort('top')}>Browse top games</button>
					</div>
				{:else if shownGames.length === 0}
					<div class="flex h-64 flex-col items-center justify-center gap-3 text-center">
						<Icon icon="mdi:magnify" class="text-6xl opacity-20" />
						<h3 class="text-xl font-bold opacity-60">Nothing matches “{query}”</h3>
						<button class="btn btn-sm" on:click={() => (query = '')}>Clear search</button>
					</div>
				{:else}
					<div class="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
						{#each shownGames as game}
							<a href="/ai/user-g/{game.id}" class="card overflow-hidden border border-base-300 bg-base-100 shadow-sm transition-shadow hover:shadow-lg">
								<figure class="relative aspect-video bg-base-300">
									<img
										src={coverFor(game)}
										alt={game.title}
										loading="lazy"
										class="h-full w-full object-cover"
									/>
									{#if game.sourceGameId}
										<div class="badge badge-accent absolute right-2 top-2">REMIX</div>
									{/if}
								</figure>
								<div class="card-body p-4">
									<h3 class="card-title truncate">{game.title}</h3>
									<!-- Creator attribution: name + coarse location for every public game. -->
									<div class="flex items-center gap-1 text-xs font-semibold opacity-60">
										<Icon icon="mdi:account-circle" class="text-sm" />
										<span class="truncate">{game.creatorName || 'Anonymous'}{#if game.creatorLocation} · {game.creatorLocation}{/if}</span>
									</div>
									<p class="line-clamp-2 h-10 text-sm opacity-60">{game.description}</p>
									<div class="card-actions mt-2 items-center justify-between border-t border-base-300 pt-4">
										<div class="flex items-center gap-3">
											<div class="flex items-center gap-1 text-primary" title="{game.likes || 0} like{game.likes === 1 ? '' : 's'}">
												<Icon icon="mdi:heart" />
												<span class="font-bold">{game.likes || 0}</span>
											</div>
											<div class="flex items-center gap-1 text-xs font-bold opacity-60" title="{game.playSessions || 0} play{game.playSessions === 1 ? '' : 's'}">
												<Icon icon="mdi:play" />
												<span>{game.playSessions || 0}</span>
											</div>
											{#if game.remixCount}
												<div class="flex items-center gap-1 text-xs font-bold opacity-60" title="Remixed {game.remixCount} time{game.remixCount === 1 ? '' : 's'}">
													<Icon icon="mdi:source-fork" />
													<span>{game.remixCount}</span>
												</div>
											{/if}
											{#if game.avgPlaySec && game.playSessions}
												<!-- Avg playtime: how long people actually stick with it (quality proxy). -->
												<div class="flex items-center gap-1 text-xs font-bold opacity-60" title="{game.playSessions} play{game.playSessions === 1 ? '' : 's'}">
													<Icon icon="mdi:timer-outline" />
													<span>{fmtPlaytime(game.avgPlaySec)}</span>
												</div>
											{/if}
										</div>
										<span class="text-xs opacity-40">{new Date(game.createdAt).toLocaleDateString()}</span>
									</div>
								</div>
							</a>
						{/each}
					</div>
				{/if}
			</div>
		</main>
	</div>
</div>
