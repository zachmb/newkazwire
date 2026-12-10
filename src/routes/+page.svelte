<script lang="ts">
	import { config } from '$lib/config';
	import { getCDNImageUrl } from '$lib/utils/cdn';
	import { userProfile } from '$lib/stores/userProfile';
	import { recentlyPlayed } from '$lib/stores/recentlyPlayed';
	import GameCard from '$lib/components/GameCard.svelte';
	import Cloak from '$lib/components/Cloak.svelte';
	import { siteName } from '$lib/utils/siteName';
	import Icon from '@iconify/svelte';
	import { onMount, tick } from 'svelte';
	import { page } from '$app/stores';

	// The four things you can do, surfaced as quick-access cards in the hero so the
	// landing makes them obvious (game generator, private browser, apps, multiplayer).
	const quickActions = [
		{ label: 'Create with AI', sub: 'Make a game from a prompt', href: '/ai', icon: 'mdi:sparkles' },
		{ label: 'Private browser', sub: 'Open any site', href: '/study', icon: 'mdi:shield-lock' },
		{ label: 'Apps', sub: 'Tools & extras', href: '/apps', icon: 'ri:apps-2-fill' },
		{ label: 'Game rooms', sub: 'Join or create a room', href: '/rooms', icon: 'mdi:account-group' },
		{ label: 'Add a link', sub: 'Add your own mirror', href: '/portal', icon: 'mdi:link-plus' }
	];

	export let data: any;

	type G = { title: string; image: string; href: string; tags?: string[] };
	type Item = { title: string; subtitle?: string; image: string; href: string };

	// The wordmark/tagline stay domain-based (de-brand / anti-filter), but the LAYOUT is
	// restored to the original kazwire.com home: centered hero + horizontal game/app rails.
	$: host = siteName($page.url.hostname);

	$: games = (data.games as any[]).map((g) => ({
		...g,
		title: g.title || 'Untitled',
		image: getCDNImageUrl(g.image, 'game'),
		href: g.href,
		tags: g.tags || []
	})) as G[];

	// Apps rail (original home showed apps first, above the game rails)
	const resolveAppImg = (img: string) =>
		!img ? '' : /^(https?:)?\/\//.test(img) || img.startsWith('/') ? img : getCDNImageUrl(img, 'app');
	$: apps = ((data.apps as any[]) || []).map((a) => ({
		title: a.title,
		subtitle: a.description,
		image: resolveAppImg(a.image),
		href: a.href
	})) as Item[];

	const pinnedIds: string[] = (config as any).pinnedGames || [];
	const idOf = (g: G) => g.href.split('/').pop() || '';

	const toItem = (g: G): Item => ({ title: g.title, image: g.image, href: g.href });

	// Popular = pinned games, in configured order (then fall back to the first games)
	$: popular = (() => {
		const pinned = pinnedIds
			.map((id) => games.find((g) => idOf(g) === id))
			.filter(Boolean) as G[];
		const rest = games.filter((g) => !pinnedIds.includes(idOf(g)));
		return [...pinned, ...rest].slice(0, 18).map(toItem);
	})();

	// Recently played (client store) -> resolved games
	$: recent = ($recentlyPlayed || [])
		.map((r: any) => games.find((g) => idOf(g) === r.id))
		.filter(Boolean)
		.map((g) => toItem(g as G)) as Item[];

	// Favorites
	$: favorites = games
		.filter((g) => $userProfile.favoriteGames.includes(idOf(g)))
		.map(toItem) as Item[];

	// Category rails: a DELIBERATELY ordered, tag-grouped set (not raw tag count,
	// which buries the fun genres under generic buckets like "Casual"). Each entry
	// folds related tags together; a row leads with games where the category is the
	// PRIMARY (first) tag so rows stay distinct instead of all opening with 2048.
	const CATEGORIES: { label: string; tags: string[] }[] = [
		{ label: 'Action', tags: ['Action'] },
		{ label: 'Shooter', tags: ['Shooter', 'FPS'] },
		{ label: 'Multiplayer', tags: ['Multiplayer'] },
		{ label: '3D', tags: ['3D'] },
		{ label: 'Driving & Racing', tags: ['Driving', 'Car', 'Cars', 'Racing'] },
		{ label: 'Sports', tags: ['Sports', 'Soccer'] },
		{ label: 'Horror', tags: ['Horror'] },
		{ label: 'Clicker & Idle', tags: ['Clicker', 'Idle', 'Incremental'] },
		{ label: 'Puzzle & Brain', tags: ['Puzzle', 'Logic', 'Brain', 'Brain Teaser'] },
		{ label: 'Platformer', tags: ['Platformer'] },
		{ label: 'Strategy', tags: ['Strategy'] },
		{ label: 'RPG', tags: ['RPG'] },
		{ label: 'Skill', tags: ['Skill', 'Reflex', 'Reaction'] },
		{ label: '2 Player', tags: ['2-player', 'Two Player'] },
		{ label: 'IO Games', tags: ['IO', 'io'] },
		{ label: 'Minecraft', tags: ['Minecraft'] },
		{ label: 'Adventure', tags: ['Adventure'] },
		{ label: 'Stickman', tags: ['Stickman'] },
		{ label: 'Arcade', tags: ['Arcade'] },
		{ label: 'Casual', tags: ['Casual'] }
	];
	// Keep the home page tight: only the strongest few genre rows (they're ordered
	// by appeal above). The rest stay reachable via the All Games grid, search, and
	// each row's "View More" -> /g?tag=. Trimmed to the top 5 so the page doesn't
	// read as an endless wall of near-identical horizontal rails.
	const MAX_CATEGORY_ROWS = 5;
	$: rails = CATEGORIES.map((c) => {
		const set = new Set(c.tags);
		const inCat = games.filter((g) => (g.tags || []).some((t) => set.has(t)));
		// primary matches (category is the game's first tag) lead the row
		const primary = inCat.filter((g) => set.has((g.tags || [])[0]));
		const secondary = inCat.filter((g) => !set.has((g.tags || [])[0]));
		return {
			label: c.label,
			tag: c.tags[0],
			count: inCat.length,
			games: [...primary, ...secondary].slice(0, 18).map(toItem)
		};
	}).filter((r) => r.count >= 6).slice(0, MAX_CATEGORY_ROWS);

	// Consolidated rails: instead of a vertical stack of titled rows, ONE tabbed row.
	// Each tab is a category; selecting it shows that row's games below. Keyed by
	// label (not index) so async-loaded rows (recent/favorites/community) can't shift
	// the selection. Empty rows are dropped.
	$: railTabs = [
		{ label: 'Popular', href: '/g', items: popular },
		...(recent.length ? [{ label: 'Continue Playing', href: undefined, items: recent }] : []),
		...(favorites.length ? [{ label: 'Your Favorites', href: undefined, items: favorites }] : []),
		{ label: 'Apps', href: '/apps', items: apps },
		...(community.length ? [{ label: 'Community', href: '/ai/gallery', items: community }] : []),
		...rails.map((r) => ({ label: r.label, href: `/g?tag=${encodeURIComponent(r.tag)}`, items: r.games }))
	].filter((t) => t.items && t.items.length);
	let activeLabel = 'Popular';
	$: activeRail = railTabs.find((t) => t.label === activeLabel) || railTabs[0];

	// Sliding orange selector behind the active tab: measure the active button and
	// move an absolutely-positioned indicator to it (CSS transition does the glide).
	let tabEls: HTMLButtonElement[] = [];
	let indicator = { left: 0, width: 0, ready: false };
	function updateIndicator() {
		const i = railTabs.findIndex((t) => t.label === activeRail?.label);
		const el = tabEls[i];
		if (el) indicator = { left: el.offsetLeft, width: el.offsetWidth, ready: true };
	}
	// Re-measure whenever the tab set or selection changes (after the DOM updates).
	$: if (railTabs.length && activeRail) tick().then(updateIndicator);
	onMount(() => {
		updateIndicator();
		const onResize = () => updateIndicator();
		window.addEventListener('resize', onResize);
		return () => window.removeEventListener('resize', onResize);
	});

	// The full library, pinned games first then the rest, so you can scroll to the
	// bottom of the home page and reach EVERY game, not just the capped rails above.
	$: allGames = (() => {
		const pinned = pinnedIds.map((id) => games.find((g) => idOf(g) === id)).filter(Boolean) as G[];
		const rest = games.filter((g) => !pinnedIds.includes(idOf(g)));
		return [...pinned, ...rest];
	})();

	// Lightweight client-side filter for the full grid (439+ games).
	let allQuery = '';
	$: filteredAll = allQuery.trim()
		? allGames.filter((g) => {
				const q = allQuery.toLowerCase();
				return (
					g.title.toLowerCase().includes(q) ||
					(g.tags || []).some((t) => t.toLowerCase().includes(q))
				);
		  })
		: allGames;

	// AI community games (kept as a rail so the flagship new feature stays surfaced)
	let community: Item[] = [];
	onMount(async () => {
		try {
			const res = await fetch('/api/ai/gallery');
			const j = await res.json();
			if (res.ok)
				community = (j.games || []).slice(0, 12).map((g: any) => ({
					title: g.title || 'Untitled',
					// Same cover resolution as /ai/gallery: real coverUrl, else the
					// generated on-brand cover endpoint — so every tile shows art.
					image: g.coverUrl || `/api/ai/cover/${g.id}?t=${encodeURIComponent(g.title || 'AI Game')}`,
					href: '/ai/user-g/' + g.id
				}));
		} catch {
			/* non-critical */
		}
	});
</script>

<svelte:head>
	<meta property="og:title" content={siteName($page.url.hostname)} />
	<meta name="description" content={config.branding.description} />
	<meta property="og:description" content={config.branding.description} />
</svelte:head>

<div class="min-h-screen w-full bg-base-100">
	<!-- HERO: stock daisyUI hero with the wordmark + tagline. -->
	<section class="kz-wide pb-8 pt-8 md:pt-12">
		<div class="hero">
			<div class="hero-content w-full flex-col gap-8 py-10 lg:flex-row lg:items-stretch lg:justify-between">
				<!-- Left: wordmark + tagline + primary CTA -->
				<div class="flex items-center gap-6">
					<img src="/logo.png" alt="" class="h-24 w-24 flex-none rounded-box object-contain sm:h-28 sm:w-28" />
					<div class="max-w-xl">
						<h1 class="text-4xl font-bold tracking-tight [overflow-wrap:anywhere] sm:text-6xl"><Cloak text={host} /></h1>
						<p class="py-4 text-lg leading-relaxed opacity-70 sm:text-xl">
							IYKYK ;)
						</p>
						<a href="#games" class="btn btn-primary">
							<Icon icon="mdi:gamepad-variant" class="text-lg" />
							Browse {games.length}+ games
						</a>
					</div>
				</div>

				<!-- Right: quick-access destinations grouped in a single card. The hero
				     itself has no background now, so this is one box on the page bg. -->
				<!-- Hidden in portrait (phones) but shown in landscape (chromebooks/tablets). -->
				<div class="card w-full bg-base-200 portrait:hidden lg:max-w-sm">
					<div class="card-body flex flex-col gap-1 p-3">
						{#each quickActions as q, i}
							<a href={q.href} class="btn btn-ghost h-auto min-h-0 justify-start gap-3 py-2 normal-case">
								<Icon icon={q.icon} class="text-xl {i % 2 === 0 ? 'text-primary' : 'text-secondary'}" />
								<span class="flex flex-col items-start">
									<span class="text-sm font-semibold leading-tight">{q.label}</span>
									<span class="text-xs font-normal opacity-60">{q.sub}</span>
								</span>
							</a>
						{/each}
					</div>
				</div>
			</div>
		</div>
	</section>

	<!-- RAILS: every category folded into ONE tabbed row — pick a tab to see that row. -->
	<div class="kz-wide flex flex-col gap-9 scroll-mt-24 pb-16 md:gap-11" id="games">
		<section>
			<!-- Tab strip: one row of category picks with an orange selector that slides
			     to the chosen tab (absolute indicator + CSS transition). -->
			<div role="tablist" class="no-scrollbar relative mb-4 flex gap-1 overflow-x-auto rounded-box bg-base-200 p-1">
				<div
					class="pointer-events-none absolute bottom-1 top-1 rounded-btn bg-primary transition-all duration-300 ease-out {indicator.ready ? 'opacity-100' : 'opacity-0'}"
					style="left: {indicator.left}px; width: {indicator.width}px;"
				></div>
				{#each railTabs as t, i (t.label)}
					<button
						type="button"
						role="tab"
						bind:this={tabEls[i]}
						class="relative z-10 whitespace-nowrap rounded-btn px-4 py-1.5 text-sm font-semibold transition-colors {activeRail?.label === t.label ? 'text-primary-content' : 'opacity-70 hover:opacity-100'}"
						on:click={() => (activeLabel = t.label)}
					>
						{t.label}
					</button>
				{/each}
			</div>

			{#if activeRail}
				<div class="mb-3 flex items-center justify-between">
					<h2 class="text-2xl font-bold">{activeRail.label}</h2>
					{#if activeRail.href}
						<a href={activeRail.href} class="btn btn-ghost btn-sm">View more</a>
					{/if}
				</div>
				<div class="no-scrollbar flex gap-3 overflow-x-auto pb-2">
					{#each activeRail.items as g (g.href)}
						<div class="w-36 flex-none sm:w-44">
							<GameCard title={g.title} image={g.image} href={g.href} />
						</div>
					{/each}
				</div>
			{/if}
		</section>

		<!-- ALL GAMES: the full library in one grid so you can scroll to the very
		     bottom and reach every game. Filter box narrows the 400+ tiles. -->
		<section id="all-games" class="scroll-mt-24">
			<div class="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<h2 class="text-2xl font-bold capitalize">All games <span class="text-base font-semibold opacity-50">({allGames.length})</span></h2>
				<label class="input input-bordered flex w-full items-center gap-2 sm:w-72">
					<Icon icon="mdi:magnify" class="text-lg opacity-50" />
					<input type="text" bind:value={allQuery} placeholder="Search all games…" class="grow bg-transparent" />
				</label>
			</div>

			{#if filteredAll.length}
				<div class="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
					{#each filteredAll as g (g.href)}
						<div class="aspect-square">
							<GameCard title={g.title} image={g.image} href={g.href} />
						</div>
					{/each}
				</div>
			{:else}
				<p class="py-10 text-center text-base-content/50">No games match “{allQuery}”.</p>
			{/if}
		</section>
	</div>
</div>
