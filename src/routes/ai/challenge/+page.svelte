<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '@iconify/svelte';
	import GameRail from '$lib/components/GameRail.svelte';
	import { games } from '$lib/data/games';
	import { getCDNImageUrl } from '$lib/utils/cdn';
	import { challengeFor, CHALLENGE_MIN_PLAYS, type Challenge } from '$lib/challenges';

	// Render the theme immediately (it's deterministic), then load entries.
	let current: Challenge = challengeFor();
	let previous: Challenge | null = null;
	let entries: any[] = [];
	let previousEntries: any[] = [];
	let isLoading = true;
	let error = '';
	let now = Date.now();

	$: mappedGames = games.map((g) => ({ ...g, image: getCDNImageUrl(g.image) }));

	const coverFor = (g: any) =>
		g.coverUrl || `/api/ai/cover/${g.id}?t=${encodeURIComponent(g.title || 'AI Game')}`;

	function timeLeft(endsAt: string): string {
		const ms = new Date(endsAt).getTime() - now;
		if (ms <= 0) return 'ending now';
		const d = Math.floor(ms / 864e5);
		const h = Math.floor((ms % 864e5) / 36e5);
		if (d >= 1) return `${d} day${d === 1 ? '' : 's'} ${h}h left`;
		const m = Math.floor((ms % 36e5) / 6e4);
		return `${h}h ${m}m left`;
	}

	function fmtPlaytime(sec: number): string {
		if (!sec || sec < 1) return '';
		if (sec < 60) return `~${sec}s`;
		const m = Math.floor(sec / 60);
		const s = sec % 60;
		return s ? `~${m}m ${s}s` : `~${m}m`;
	}

	const creator = (g: any) => (g.creatorName && g.creatorName !== 'Anonymous' ? g.creatorName : 'a player');

	onMount(() => {
		window.scrollTo(0, 0);
		const tick = setInterval(() => (now = Date.now()), 60_000);
		(async () => {
			try {
				const res = await fetch('/api/ai/challenge');
				const data = await res.json();
				if (!res.ok) throw new Error(data.error || 'Failed to load the challenge');
				current = data.current;
				previous = data.previous;
				entries = data.entries || [];
				previousEntries = data.previousEntries || [];
			} catch (e: any) {
				error = e.message;
			} finally {
				isLoading = false;
			}
		})();
		return () => clearInterval(tick);
	});
</script>

<svelte:head>
	<title>Weekly challenge: {current.theme} | Kazwire AI Lab</title>
</svelte:head>

<div class="font-sans min-h-screen bg-base-200 p-4 text-base-content">
	<div class="mx-auto grid max-w-[1800px] grid-cols-1 gap-6 lg:grid-cols-[1fr_7fr]">
		<aside class="hidden h-full min-w-0 lg:block">
			<GameRail games={mappedGames} />
		</aside>

		<main class="flex min-w-0 flex-col gap-6">
			<!-- This week's theme -->
			<div class="card bg-base-100 border border-base-300">
				<div class="card-body">
					<div class="flex flex-wrap items-start justify-between gap-4">
						<div class="min-w-0">
							<div class="text-xs font-bold uppercase tracking-wider opacity-40">Weekly challenge · {current.id}</div>
							<h1 class="card-title mt-1 text-4xl">{current.theme}</h1>
							<p class="mt-2 text-lg text-base-content/60">{current.blurb}</p>
						</div>
						<div class="flex flex-none flex-col items-start gap-2 sm:items-end">
							<span class="badge badge-lg gap-1"><Icon icon="mdi:timer-outline" />{timeLeft(current.endsAt)}</span>
							<a href="/ai?challenge={current.id}" class="btn btn-primary">
								<Icon icon="mdi:auto-fix" /> Make an entry
							</a>
						</div>
					</div>
					<div class="mt-4 grid gap-4 border-t border-base-300 pt-4 text-sm sm:grid-cols-3">
						<div class="flex items-start gap-2"><span class="badge badge-primary">1</span><p>Build a game in the AI Lab that fits the theme, with "Enter this week's challenge" ticked.</p></div>
						<div class="flex items-start gap-2"><span class="badge badge-primary">2</span><p>Share it. Entries are ranked by how long people actually play them, then by likes.</p></div>
						<div class="flex items-start gap-2"><span class="badge badge-primary">3</span><p>The top entry when the week ends wins, and is shown here all next week.</p></div>
					</div>
				</div>
			</div>

			<!-- Last week's winners -->
			{#if previous && previousEntries.length > 0}
				<section class="card bg-base-100 border border-base-300">
					<div class="card-body">
						<h2 class="card-title"><Icon icon="mdi:trophy" class="text-primary" /> Last week: {previous.theme}</h2>
						<div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
							{#each previousEntries as g, i (g.id)}
								<a href="/ai/user-g/{g.id}" class="flex items-center gap-3 rounded-box border border-base-300 p-2 transition-shadow hover:shadow-md">
									<img src={coverFor(g)} alt="" loading="lazy" class="aspect-video w-24 flex-none rounded-lg object-cover" />
									<div class="min-w-0">
										<div class="text-xs font-bold {i === 0 ? 'text-primary' : 'opacity-50'}">{i === 0 ? 'Winner' : `#${i + 1}`}</div>
										<div class="truncate font-bold">{g.title}</div>
										<div class="truncate text-xs opacity-60">by {creator(g)}</div>
									</div>
								</a>
							{/each}
						</div>
					</div>
				</section>
			{/if}

			<!-- Entries -->
			<section class="flex flex-col gap-4">
				<h2 class="flex items-center gap-2 text-xl font-bold">
					Entries
					{#if !isLoading}<span class="badge badge-neutral">{entries.length}</span>{/if}
				</h2>
				{#if isLoading}
					<div class="flex h-48 items-center justify-center"><span class="loading loading-spinner loading-lg text-primary"></span></div>
				{:else if error}
					<div class="alert alert-error"><Icon icon="mdi:alert-circle" /><span>{error}</span></div>
				{:else if entries.length === 0}
					<div class="flex flex-col items-center gap-3 rounded-box border border-dashed border-base-300 py-12 text-center">
						<Icon icon="mdi:trophy-outline" class="text-5xl opacity-30" />
						<p class="font-bold opacity-60">No entries yet. Yours could be the first.</p>
						<a href="/ai?challenge={current.id}" class="btn btn-primary btn-sm"><Icon icon="mdi:auto-fix" /> Make an entry</a>
					</div>
				{:else}
					<div class="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4">
						{#each entries as g, i (g.id)}
							<a href="/ai/user-g/{g.id}" class="card overflow-hidden border border-base-300 bg-base-100 shadow-sm transition-shadow hover:shadow-lg">
								<figure class="relative aspect-video bg-base-300">
									<img src={coverFor(g)} alt={g.title} loading="lazy" class="h-full w-full object-cover" />
									<div class="badge absolute left-2 top-2 {i === 0 && (g.playSessions || 0) >= CHALLENGE_MIN_PLAYS ? 'badge-primary' : 'badge-neutral'}">#{i + 1}</div>
								</figure>
								<div class="card-body gap-1 p-4">
									<h3 class="card-title truncate text-base">{g.title}</h3>
									<div class="truncate text-xs font-semibold opacity-60">by {creator(g)}</div>
									<div class="mt-2 flex items-center gap-3 border-t border-base-300 pt-3 text-xs font-bold">
										<span class="flex items-center gap-1 text-primary"><Icon icon="mdi:heart" />{g.likes || 0}</span>
										<span class="flex items-center gap-1 opacity-60"><Icon icon="mdi:play" />{g.playSessions || 0}</span>
										{#if (g.playSessions || 0) >= CHALLENGE_MIN_PLAYS}
											<span class="flex items-center gap-1 opacity-60"><Icon icon="mdi:timer-outline" />{fmtPlaytime(g.avgPlaySec)}</span>
										{:else}
											<span class="opacity-40">needs {CHALLENGE_MIN_PLAYS - (g.playSessions || 0)} more play{CHALLENGE_MIN_PLAYS - (g.playSessions || 0) === 1 ? '' : 's'} to rank</span>
										{/if}
									</div>
								</div>
							</a>
						{/each}
					</div>
				{/if}
			</section>
		</main>
	</div>
</div>
