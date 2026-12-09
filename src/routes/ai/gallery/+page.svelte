<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '@iconify/svelte';
	import { config } from '$lib/config';
	import GameRail from '$lib/components/GameRail.svelte';
	import { games } from '$lib/data/games';
	import { getCDNImageUrl } from '$lib/utils/cdn';

	let userGames: any[] = [];
	let isLoading = true;
	let error = '';
	let sort: 'new' | 'top' = 'new';
	let query = '';

	// Client-side search over the loaded gallery (title, description, creator).
	$: shownGames = query.trim()
		? userGames.filter((g) => {
				const q = query.trim().toLowerCase();
				return (
					(g.title || '').toLowerCase().includes(q) ||
					(g.description || '').toLowerCase().includes(q) ||
					(g.creatorName || '').toLowerCase().includes(q)
				);
			})
		: userGames;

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
			const res = await fetch('/api/ai/gallery?sort=' + sort);
			const data = await res.json();
			if (!res.ok) throw new Error(data.error || 'Failed to fetch gallery');
			userGames = data.games || [];
		} catch (err: any) {
			error = err.message;
		} finally {
			isLoading = false;
		}
	}

	function setSort(s: 'new' | 'top') {
		if (s === sort) return;
		sort = s;
		fetchGallery();
	}

	onMount(() => {
		window.scrollTo(0, 0);
		fetchGallery();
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
						</div>
						<a href="/ai" class="btn btn-primary">
							<Icon icon="mdi:creation" />
							Create
						</a>
					</div>
				</div>
				</div>
			</div>

			<div class="card min-h-[400px] bg-base-100 border border-base-300">
				<div class="card-body">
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
											<div class="flex items-center gap-1 text-primary">
												<Icon icon="mdi:star" />
												<span class="font-bold">{game.avgRating || 'New'}</span>
											</div>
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
			</div>
		</main>
	</div>
</div>
