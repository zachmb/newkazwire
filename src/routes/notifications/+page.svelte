<script lang="ts">
	import { onMount } from 'svelte';
	import GameRail from '$lib/components/GameRail.svelte';
	import { games } from '$lib/data/games';
	import { config } from '$lib/config';
	import Icon from '@iconify/svelte';
	import { getCDNImageUrl } from '$lib/utils/cdn';

	$: mappedGames = games.map((g) => ({
		...g,
		image: getCDNImageUrl(g.image)
	}));

	onMount(() => {
		window.scrollTo(0, 0);
	});

	// Mock changelog data
	const updates = [
		{
			date: 'Feb 17, 2026',
			version: 'v2.2.0',
			title: 'Database Integration',
			description:
				'Games are now dynamically pulled from our database, ensuring faster load times and real-time updates for all content.',
			tags: ['Backend', 'Database'],
			type: 'feature'
		},
		{
			date: 'Feb 15, 2026',
			version: 'v2.1.0',
			title: 'Performance Improvements',
			description:
				'We have optimized the game loading times and fixed some minor bugs in the backend.',
			tags: ['Performance', 'Fix'],
			type: 'improvement'
		},
		{
			date: 'Feb 10, 2026',
			version: 'v2.0.5',
			title: 'New Games Added',
			description:
				'Added 5 new puzzle games to the collection. Check them out in the strategy section!',
			tags: ['New Content', 'Games'],
			type: 'feature'
		},
		{
			date: 'Jan 28, 2026',
			version: 'v2.0.0',
			title: 'Major UI Overhaul',
			description:
				'Complete redesign of the user interface for a better experience on mobile devices.',
			tags: ['UI/UX', 'Major'],
			type: 'feature'
		}
	];

	function getTypeBadge(type: string) {
		switch (type) {
			case 'feature':
				return 'badge-secondary';
			case 'improvement':
				return 'badge-accent';
			case 'fix':
				return 'badge-primary';
			default:
				return 'badge-ghost';
		}
	}
</script>

<svelte:head>
</svelte:head>

<div class="font-sans min-h-screen bg-base-200 p-4 text-base-content">
	<div class="mx-auto grid max-w-[1800px] grid-cols-1 gap-6 lg:grid-cols-[1fr_5fr_2fr]">
		<!-- Left Rail -->
		<aside class="hidden h-full lg:block">
			<GameRail games={mappedGames} />
		</aside>

		<!-- Main Content -->
		<main class="flex flex-col gap-6">
			<div class="card bg-base-100 shadow-xl">
				<div class="card-body">
					<div class="mb-4 flex items-center justify-between">
						<div>
							<h1 class="card-title text-4xl">Changelog</h1>
							<p class="mt-2 text-lg text-base-content/60">Latest updates, features, and improvements.</p>
						</div>
						<div class="hidden md:block">
							<Icon icon="lucide:sparkles" class="h-12 w-12 text-accent" />
						</div>
					</div>

					<div class="flex flex-col gap-4">
						{#each updates as update}
							<div class="card border border-base-300 bg-base-200">
								<div class="card-body gap-2">
									<div class="flex flex-wrap items-center gap-2">
										<span class="font-mono text-sm font-bold text-base-content/50">{update.date}</span>
										<span class="badge badge-ghost">{update.version}</span>
										{#each update.tags as tag}
											<span class="badge {getTypeBadge(update.type)}">{tag}</span>
										{/each}
									</div>

									<h3 class="card-title text-2xl">{update.title}</h3>
									<p class="text-lg leading-relaxed text-base-content/80">
										{update.description}
									</p>
								</div>
							</div>
						{/each}
					</div>
				</div>
			</div>
		</main>

		<!-- Right Column -->
		<aside class="flex flex-col gap-6">
			<div class="flex flex-col gap-4">
				<h3 class="px-2 text-lg font-black tracking-tight text-base-content">Recommended</h3>
				<div class="grid grid-cols-2 gap-3">
					{#each mappedGames.slice(0, 6) as game}
						<a
							href={game.href}
							class="group relative aspect-square w-full overflow-hidden rounded-xl border border-base-content/10 bg-base-100 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
						>
							<img src={game.image} alt={game.title} class="h-full w-full object-cover" />
							<div
								class="absolute inset-x-0 bottom-0 bg-black/60 p-2 opacity-0 transition-opacity duration-200 group-hover:opacity-100"
							>
								<span class="block truncate text-[10px] font-bold text-white">
									{game.title}
								</span>
							</div>
						</a>
					{/each}
				</div>
			</div>
		</aside>
	</div>
</div>
