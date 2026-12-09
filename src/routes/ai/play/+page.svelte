<script lang="ts">
	import { onMount, tick } from 'svelte';
	import Icon from '@iconify/svelte';
	import { config } from '$lib/config';
	import HeroGameCard from '$lib/components/HeroGameCard.svelte';
	import { getCDNImageUrl } from '$lib/utils/cdn';
	import GameRail from '$lib/components/GameRail.svelte';
	import { games } from '$lib/data/games';

	let gameData: { title: string; code: string } | null = null;
	let codeUrl = '';
	let isPlaying = false;

	$: mappedGames = games.map((g) => ({
		...g,
		image: getCDNImageUrl(g.image)
	}));

	onMount(() => {
		const stored = sessionStorage.getItem('ephemeral_ai_game');
		if (stored) {
			try {
				gameData = JSON.parse(stored);
				if (gameData?.code) {
					const blob = new Blob([gameData.code], { type: 'text/html' });
					codeUrl = URL.createObjectURL(blob);
				}
			} catch (e) {
				console.error('Failed to parse ephemeral game data', e);
			}
		}
	});

	// --- Fullscreen / Expand Logic (matching g/[id] page) ---

	let frameContainer: HTMLDivElement;
	let expanded: boolean = false;

	async function expandiFrame() {
		if (!isPlaying) {
			isPlaying = true;
			await tick();
		}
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

	// --- Share Modal ---
	let showShareModal = false;
</script>

<svelte:head>
</svelte:head>

<div
	class="font-sans relative min-h-screen overflow-hidden bg-base-200 p-4 text-base-content"
>
	<div
		class="relative z-10 mx-auto grid max-w-[1800px] grid-cols-1 gap-6 lg:grid-cols-[1fr_5fr_2fr]"
	>
		<!-- Left Rail: Navigation -->
		<aside class="hidden h-full min-w-0 lg:block">
			<GameRail games={mappedGames} />
		</aside>

		<!-- Main Content: Game Player -->
		<main class="flex min-w-0 flex-col gap-6">
			{#if gameData}
				<HeroGameCard
					game={{
						name: gameData.title,
						developer: 'AI',
						image: '/logo.png'
					}}
					id="ai-game-player"
					bind:playing={isPlaying}
					on:play={expandiFrame}
					on:share={() => (showShareModal = true)}
					on:fullscreen={toggleFakeFullscreen}
				>
					<div
						id="frame"
						class="relative h-full w-full overflow-hidden rounded-lg bg-black"
						bind:this={frameContainer}
					>
						<iframe
							src={codeUrl}
							class="h-full w-full"
							title={gameData.title}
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
							class="modal-box text-center"
							on:click|stopPropagation
							on:keydown|stopPropagation
							role="dialog"
							aria-modal="true"
							tabindex="-1"
						>
							<h3 class="text-2xl font-bold">Share this AI Game!</h3>
							<p class="py-4 text-sm opacity-60">
								Note: AI games are session-based and cannot be linked directly.
							</p>
							<div class="modal-action justify-center">
								<button class="btn btn-neutral" on:click={() => (showShareModal = false)}>
									Close
								</button>
							</div>
						</div>
					</div>
				{/if}

				<!-- Info & Attribution -->
				<div class="card bg-base-100 border border-base-300">
					<div class="card-body flex-col justify-between gap-6 md:flex-row md:items-center">
						<div class="flex items-center gap-4">
							<Icon icon="mdi:robot" class="text-4xl text-primary" />
							<div>
								<h2 class="card-title">{gameData.title}</h2>
								<p class="flex items-center gap-1 text-sm font-bold text-base-content/50">
									Generated by <span class="text-primary">AI</span>
								</p>
							</div>
						</div>
						<div class="card-actions">
							<a href="/ai" class="btn btn-primary">
								<Icon icon="mdi:creation" />
								Create Another
							</a>
						</div>
					</div>
				</div>
			{:else}
				<div class="card h-[60vh] items-center justify-center bg-base-100 border border-base-300 text-center">
					<div class="card-body items-center justify-center gap-6">
						<Icon icon="mdi:robot-dead" class="text-9xl opacity-10" />
						<div>
							<h2 class="card-title opacity-60">Game Not Found</h2>
							<p class="opacity-50">The ephemeral game data has expired or was not found.</p>
						</div>
						<a href="/ai" class="btn btn-primary">Return to AI Lab</a>
					</div>
				</div>
			{/if}
		</main>

		<!-- Right Column: Recs -->
		<aside class="flex flex-col gap-6">
			<!-- Recommended Games -->
			<div class="flex flex-col gap-4">
				<h3 class="px-2 text-lg font-bold text-base-content">Recommended</h3>
				<div class="grid grid-cols-2 gap-3">
					{#each mappedGames.slice(0, 6) as game}
						<a href={game.href} class="card bg-base-100 border border-base-300">
							<figure class="h-[140px]">
								<img src={game.image} alt={game.title} class="h-full w-full object-cover" />
							</figure>
						</a>
					{/each}
				</div>
			</div>
		</aside>
	</div>
</div>
