<script lang="ts">
	// @ts-nocheck
	import { config } from '$lib/config';
	import Icon from '@iconify/svelte';
	import GameRail from '$lib/components/GameRail.svelte';
	import { userProfile } from '$lib/stores/userProfile';
	import { recentlyPlayed } from '$lib/stores/recentlyPlayed';
	import { localAiGames } from '$lib/stores/localAiGames';
	import { games } from '$lib/data/games';
	import { getCDNImageUrl } from '$lib/utils/cdn';
	import { customThemes, activeThemeId, applyTheme, removeTheme } from '$lib/stores/customThemes';
	import { goto } from '$app/navigation';
	import { onMount } from 'svelte';
	import { getUid, getPlayerName, setPlayerName } from '$lib/utils/streak';
	import ItemShop from '$lib/components/ItemShop.svelte';
	import KazMarket from '$lib/components/KazMarket.svelte';
	import PlayerSearch from '$lib/components/PlayerSearch.svelte';
	import Identicon from '$lib/components/Identicon.svelte';

	// ── Real identity (server-keyed, account-free) ──
	let uid = '';
	let displayName = 'Anonymous';

	// ── Real stats (populated onMount from the streak + profile endpoints) ──
	let statsLoading = true;
	let currentStreak = 0;
	let longestStreak = 0;
	let gamesPlayed = 0;
	let gamesCreated = 0;
	let postsCount = 0;
	let commentsCount = 0;

	let isEditingUsername = false;
	let newUsername = '';
	let recentGamesList = [];
	let activeTab = 'profile';
	let shopView = 'items'; // 'items' (Kazcoin item shop) | 'market' (KazMarket)
	let walletCoins = 0; // real server Kazcoin balance (earned by playing)

	onMount(async () => {
		uid = getUid();
		displayName = getPlayerName();
		newUsername = displayName === 'Anonymous' ? '' : displayName;
		if (!uid) {
			statsLoading = false;
			return;
		}

		// Real Kazcoin wallet balance (server-authoritative).
		try {
			const res = await fetch(`/api/wallet?uid=${encodeURIComponent(uid)}`);
			if (res.ok) { const d = await res.json(); if (d?.success) walletCoins = d.coins ?? 0; }
		} catch { /* offline */ }

		// Streak stats: current + longest streak + total games played.
		try {
			const res = await fetch(`/api/streak?uid=${encodeURIComponent(uid)}`);
			if (res.ok) {
				const data = await res.json();
				if (data?.success) {
					currentStreak = data.streak ?? 0;
					longestStreak = data.longest ?? 0;
					gamesPlayed = data.gamesPlayed ?? 0;
				}
			}
		} catch {
			/* offline: leave zeros */
		}

		// Profile aggregate: games created, posts, comments. 404 for a brand-new user.
		try {
			const res = await fetch(`/api/profile/${encodeURIComponent(uid)}`);
			if (res.ok) {
				const data = await res.json();
				const p = data?.profile;
				if (p) {
					gamesCreated = p.gamesCreated ?? 0;
					postsCount = p.postsCount ?? 0;
					commentsCount = p.commentsCount ?? 0;
					// Prefer the server's streak-derived counts if they're higher (fresh source).
					gamesPlayed = Math.max(gamesPlayed, p.gamesPlayed ?? 0);
					currentStreak = Math.max(currentStreak, p.streak ?? 0);
					longestStreak = Math.max(longestStreak, p.longestStreak ?? 0);
					// Adopt the server-stored name only if this browser has none set yet.
					if (p.name && getPlayerName() === 'Anonymous') displayName = p.name;
				}
			}
			// A 404 is expected for a user with no created content. Zeros stand.
		} catch {
			/* offline: leave zeros */
		}

		statsLoading = false;

		// Real leaderboard: top players by current streak.
		try {
			const res = await fetch('/api/leaderboard');
			if (res.ok) {
				const data = await res.json();
				if (data?.success && Array.isArray(data.leaders)) leaders = data.leaders;
			}
		} catch {
			/* offline: leave empty */
		}
		leaderboardLoading = false;
	});

	// ── Real leaderboard (top players by streak) ──
	let leaders = [];
	let leaderboardLoading = true;


	let publishingIds = new Set();
	let successfullyPublishedIds = new Set();
	let publishError = '';

	const TABS = [
		{ id: 'profile',     label: 'Profile',     icon: 'mdi:account' },
		{ id: 'ai-games',    label: 'AI Games',    icon: 'mdi:robot' },
		{ id: 'shop',        label: 'Shop',        icon: 'mdi:store' },
		{ id: 'players',     label: 'Players',     icon: 'mdi:account-search' },
		{ id: 'leaderboard', label: 'Leaderboard', icon: 'mdi:trophy' }
	];

	function playLocalGame(game) {
		sessionStorage.setItem('ephemeral_ai_game', JSON.stringify({ title: game.title, code: game.code }));
		window.location.href = '/ai/play';
	}

	async function handlePublish(game) {
		if (publishingIds.has(game.id)) return;
		publishError = '';
		publishingIds.add(game.id);
		publishingIds = new Set(publishingIds);
		try {
			const response = await fetch('/api/ai/user-g', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ title: game.title, description: game.description || '', code: game.code })
			});
			const data = await response.json();
			if (!response.ok) throw new Error(data.error || 'Failed to publish');
			successfullyPublishedIds.add(game.id);
			successfullyPublishedIds = new Set(successfullyPublishedIds);
			const destination = data.publicPath || `/ai/user-g/${data.gameId}`;
			await goto(destination);
			if (window.location.pathname !== destination) window.location.assign(data.publicUrl || destination);
		} catch (err) {
			publishError = err.message;
		} finally {
			publishingIds.delete(game.id);
			publishingIds = new Set(publishingIds);
		}
	}

	function saveUsername() {
		setPlayerName(newUsername);
		displayName = getPlayerName();
		// Mirror into the local profile store so other UI (leaderboard row) stays in sync.
		userProfile.updateUsername(displayName);
		isEditingUsername = false;
	}

	function startEditing() {
		newUsername = displayName === 'Anonymous' ? '' : displayName;
		isEditingUsername = true;
	}

	$: mappedGames = games.map((g) => ({ ...g, image: getCDNImageUrl(g.image) }));

	$: {
		const recentIds = $recentlyPlayed.map((g) => g.id);
		recentGamesList = recentIds
			.map((id) => mappedGames.find((g) => g.href.endsWith(`/${id}`)))
			.filter((g) => !!g);
	}

	$: xpInLevel = ($userProfile.xp ?? 0) % 100;

	// Real client-store counts.
	$: favoritesCount = ($userProfile.favoriteGames ?? []).length;
	$: aiGamesCount = $localAiGames.length;
	$: recentlyPlayedCount = recentGamesList.length;
</script>

<svelte:head>
</svelte:head>

<div class="min-h-screen bg-base-200 p-4">
	<div class="mx-auto grid max-w-[1800px] grid-cols-1 gap-6 lg:grid-cols-[1fr_5fr_2fr]">

		<!-- Left Rail -->
		<aside class="hidden h-full min-w-0 lg:block">
			<GameRail games={mappedGames} />
		</aside>

		<!-- Main Content -->
		<main class="flex min-w-0 flex-col gap-4">

			<!-- ── HERO / PROFILE CARD ── -->
			<div class="card bg-base-100 shadow-xl">
				<div class="card-body">
					<!-- Top row: avatar + name + coins -->
					<div class="flex flex-col gap-6 sm:flex-row sm:items-center">

						<!-- Avatar -->
						<div class="relative shrink-0">
							<Identicon seed={uid || displayName} class="w-24 ring ring-accent ring-offset-2 ring-offset-base-100" />
							<span class="badge badge-accent absolute -bottom-2 left-1/2 -translate-x-1/2 font-bold">
								LVL {$userProfile.level}
							</span>
						</div>

						<!-- Name -->
						<div class="flex-1">
							{#if isEditingUsername}
								<div class="flex flex-wrap items-center gap-2">
									<input
										type="text"
										class="input input-bordered w-full max-w-xs font-bold"
										bind:value={newUsername}
										on:keydown={(e) => e.key === 'Enter' && saveUsername()}
									/>
									<button class="btn btn-primary btn-sm" on:click={saveUsername}>Save</button>
									<button class="btn btn-ghost btn-sm" on:click={() => (isEditingUsername = false)}>Cancel</button>
								</div>
							{:else}
								<div class="group flex items-center gap-2">
									<h1 class="text-4xl font-bold tracking-tight">{displayName}</h1>
									<button
										class="btn btn-ghost btn-sm btn-circle opacity-0 transition-opacity group-hover:opacity-100"
										on:click={startEditing}
										aria-label="Edit display name"
									><Icon icon="mdi:pencil" /></button>
								</div>
							{/if}
							<div class="mt-1 flex flex-wrap items-center gap-3">
								<p class="text-sm text-base-content/60">Joined {$userProfile.joinDate}</p>
								{#if uid}
									<a href="/u/{uid}" class="btn btn-ghost btn-xs gap-1">
										<Icon icon="mdi:open-in-new" class="text-sm" />View public profile
									</a>
								{/if}
							</div>
						</div>

						<!-- Coins -->
						<div class="stats">
							<div class="stat">
								<div class="stat-figure text-warning"><Icon icon="mdi:currency-usd-circle" class="text-3xl" /></div>
								<div class="stat-value text-2xl">{walletCoins.toLocaleString()}</div>
								<div class="stat-title">Coins</div>
							</div>
						</div>
					</div>

					<!-- XP bar -->
					<div class="mt-6">
						<div class="mb-1.5 flex justify-between text-xs font-bold text-base-content/60">
							<span>{xpInLevel} / 100 XP · Level {$userProfile.level}</span>
							<span>Level {$userProfile.level + 1} →</span>
						</div>
						<progress class="progress progress-accent w-full" value={xpInLevel} max="100"></progress>
					</div>
				</div>

				<!-- Stat strip. Every value is real. -->
				<div class="stats stats-vertical w-full border-t border-base-300 sm:stats-horizontal">
					{#each [
						{ icon: 'mdi:fire',            value: currentStreak,      label: 'Day Streak'     },
						{ icon: 'mdi:fire-circle',     value: longestStreak,      label: 'Longest Streak' },
						{ icon: 'mdi:gamepad-variant', value: gamesPlayed,        label: 'Games Played'   },
						{ icon: 'mdi:heart',           value: favoritesCount,     label: 'Favorites'      },
						{ icon: 'mdi:robot',           value: aiGamesCount,        label: 'AI Games'       },
						{ icon: 'mdi:puzzle',          value: gamesCreated,       label: 'Created'        },
						{ icon: 'mdi:message-text',    value: postsCount,         label: 'Posts'          },
						{ icon: 'mdi:comment-multiple',value: commentsCount,      label: 'Comments'       }
					] as stat}
						<div class="stat">
							<div class="stat-figure text-base-content/50"><Icon icon={stat.icon} class="text-2xl" /></div>
							<div class="stat-value text-xl">
								{#if statsLoading}
									<span class="loading loading-dots loading-sm"></span>
								{:else}
									{stat.value}
								{/if}
							</div>
							<div class="stat-title">{stat.label}</div>
						</div>
					{/each}
				</div>
			</div>

			<!-- ── TAB BAR ── -->
			<div role="tablist" class="tabs tabs-boxed bg-base-100 p-1.5 shadow-sm">
				{#each TABS as tab}
					<button
						role="tab"
						class="tab flex-1 gap-2 {activeTab === tab.id ? 'tab-active' : ''}"
						on:click={() => { activeTab = tab.id; }}
					>
						<Icon icon={tab.icon} class="text-base shrink-0" />
						<span class="hidden sm:inline">{tab.label}</span>
					</button>
				{/each}
			</div>

			<!-- ── TAB CONTENT ── -->

			<!-- PROFILE -->
			{#if activeTab === 'profile'}
				<div class="grid grid-cols-1 gap-4 md:grid-cols-2">

					<!-- Recently Played -->
					{#if recentGamesList.length > 0}
						<div class="col-span-full flex flex-col gap-2">
							<h2 class="flex items-center gap-2 text-lg font-bold">
								<Icon icon="mdi:history" class="text-primary" />
								Recently Played
								<span class="badge badge-primary">{recentlyPlayedCount}</span>
							</h2>
							<div class="grid grid-cols-4 gap-3 sm:grid-cols-6 md:grid-cols-8">
								{#each recentGamesList.slice(0, 8) as game}
									<a
										href={game.href}
										class="group relative aspect-square overflow-hidden rounded-box bg-base-200 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
									>
										<img src={game.image} alt={game.title} class="h-full w-full object-cover" />
										<div class="absolute inset-0 bg-black/60 opacity-0 transition-opacity group-hover:opacity-100"></div>
										<div class="absolute inset-x-0 bottom-0 translate-y-full p-1.5 transition-transform group-hover:translate-y-0">
											<span class="block truncate text-[10px] font-bold text-white">{game.title}</span>
										</div>
									</a>
								{/each}
							</div>
						</div>
					{/if}

					<!-- Settings -->
					<div class="card bg-base-100 shadow-xl">
						<div class="card-body">
							<h2 class="card-title"><Icon icon="mdi:cog" /> Settings</h2>
							<div class="flex flex-col gap-1">
								<label class="label cursor-pointer justify-between rounded-box p-3 transition-colors hover:bg-base-200">
									<div class="flex items-center gap-3">
										<Icon icon="mdi:advertisements" class="text-xl text-base-content/70" />
										<div>
											<div class="font-bold text-base-content">Support Ads</div>
											<div class="text-xs text-base-content/40">Help support the developer</div>
										</div>
									</div>
									<input type="checkbox" class="toggle toggle-primary" checked={$userProfile.showAds}
										on:change={() => userProfile.update((p) => ({ ...p, showAds: !p.showAds }))} />
								</label>
							</div>
						</div>
					</div>

					<!-- Themes: apply a custom AI-made background theme -->
					<div class="card bg-base-100 shadow-xl">
						<div class="card-body">
							<div class="flex items-center justify-between gap-2">
								<h2 class="card-title"><Icon icon="mdi:palette" /> Themes</h2>
								<a href="/ai/theme" class="btn btn-secondary btn-sm"><Icon icon="mdi:plus" /> Make a theme</a>
							</div>
							<p class="text-xs text-base-content/40">Apply a custom background you made with AI.</p>
							<div class="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
								<!-- Default -->
								<button
									class="relative aspect-video overflow-hidden rounded-box border-2 bg-base-200 {$activeThemeId === null ? 'border-primary' : 'border-base-300'}"
									on:click={() => applyTheme(null)}
								>
									<span class="absolute inset-0 grid place-items-center text-xs font-bold opacity-70">Default</span>
									{#if $activeThemeId === null}<span class="absolute right-1 top-1 badge badge-primary badge-xs">On</span>{/if}
								</button>
								{#each $customThemes as t (t.id)}
									<div class="group relative aspect-video overflow-hidden rounded-box border-2 {$activeThemeId === t.id ? 'border-primary' : 'border-base-300'}" style="background: {t.background}; background-size: cover; background-position: center;">
										<button class="absolute inset-0" on:click={() => applyTheme(t.id)} aria-label="Apply {t.name}"></button>
										<span class="pointer-events-none absolute inset-x-0 bottom-0 truncate bg-black/40 px-1.5 py-0.5 text-[10px] font-bold text-white">{t.name}</span>
										{#if $activeThemeId === t.id}<span class="pointer-events-none absolute right-1 top-1 badge badge-primary badge-xs">On</span>{/if}
										<button class="absolute left-1 top-1 btn btn-xs btn-circle btn-error opacity-0 transition-opacity group-hover:opacity-100" on:click|stopPropagation={() => removeTheme(t.id)} aria-label="Delete {t.name}"><Icon icon="mdi:close" /></button>
									</div>
								{/each}
							</div>
							{#if $customThemes.length === 0}
								<p class="py-2 text-center text-xs text-base-content/40">No themes yet — make one with AI.</p>
							{/if}
						</div>
					</div>

					<!-- Favorites -->
					<div class="card bg-base-100 shadow-xl">
						<div class="card-body">
							<h2 class="card-title">
								<Icon icon="mdi:heart" class="text-primary" />
								Favorite Games
								<span class="badge badge-primary">{favoritesCount}</span>
							</h2>
							{#if $userProfile.favoriteGames.length === 0}
								<div class="flex h-32 flex-col items-center justify-center gap-2 text-center">
									<Icon icon="mdi:heart-outline" class="text-3xl text-base-content/20" />
									<p class="text-sm font-bold text-base-content/30">No favorites yet. Heart a game to save it.</p>
								</div>
							{:else}
								<div class="grid grid-cols-4 gap-2">
									{#each mappedGames.filter(g => $userProfile.favoriteGames.includes(g.href.split('/').pop())).slice(0, 8) as game}
										<a href={game.href} class="group relative aspect-square overflow-hidden rounded-box transition-all hover:-translate-y-0.5 hover:shadow-md">
											<img src={game.image} alt={game.title} class="h-full w-full object-cover" />
										</a>
									{/each}
								</div>
							{/if}
						</div>
					</div>
				</div>

			<!-- AI GAMES -->
			{:else if activeTab === 'ai-games'}
				<div class="flex flex-col gap-4">
					<!-- CTA -->
					<div class="card bg-primary text-primary-content shadow-xl">
						<div class="card-body flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
							<div>
								<h2 class="card-title text-2xl">AI Lab</h2>
								<p class="opacity-80">Turn your ideas into playable games instantly.</p>
							</div>
							<a href="/ai" class="btn shrink-0">
								<Icon icon="mdi:auto-fix" />Generate a Game
							</a>
						</div>
					</div>

					<!-- Games grid -->
					<div class="flex flex-col gap-3">
						<div class="flex items-center justify-between">
							<h3 class="flex items-center gap-2 text-lg font-bold">
								<Icon icon="mdi:robot" class="text-primary" />
								My AI Games
							</h3>
							<span class="badge badge-primary">{$localAiGames.length} saved</span>
						</div>

						{#if $localAiGames.length === 0}
							<div class="flex h-48 flex-col items-center justify-center gap-3 text-center">
								<Icon icon="mdi:robot-outline" class="text-5xl text-base-content/15" />
								<p class="text-sm font-bold text-base-content/30">No AI games yet.</p>
								<a href="/ai" class="btn btn-primary btn-sm">Generate one now</a>
							</div>
						{:else}
							<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
								{#each $localAiGames as game}
									<div class="card group border border-base-300 bg-base-100 transition-all hover:shadow-md">
										<div class="card-body gap-2 p-4">
												<div class="flex items-start justify-between gap-2">
													<div class="min-w-0 flex-1">
														<div class="truncate font-bold text-base-content">{game.title}</div>
														<div class="mt-0.5 text-xs text-base-content/40">{new Date(game.createdAt).toLocaleDateString()}</div>
													</div>
													<div class="flex shrink-0 gap-1.5">
														{#if successfullyPublishedIds.has(game.id)}
															<span class="badge badge-success gap-1"><Icon icon="mdi:check-circle" />Published</span>
														{:else}
															<button class="btn btn-secondary btn-sm"
																on:click|preventDefault={() => handlePublish(game)}
																disabled={publishingIds.has(game.id)}>
																{#if publishingIds.has(game.id)}
																	<span class="loading loading-spinner loading-xs"></span>
																{:else}
																	<Icon icon="mdi:cloud-upload" />Publish
																{/if}
															</button>
														{/if}
														<button class="btn btn-primary btn-sm" on:click={() => playLocalGame(game)}>
															<Icon icon="mdi:play" />
														</button>
														<button class="btn btn-ghost btn-sm text-error opacity-0 transition-opacity group-hover:opacity-100"
															on:click={() => localAiGames.deleteGame(game.id)}>
															<Icon icon="mdi:trash-can-outline" />
														</button>
													</div>
												</div>
												{#if game.description}
													<p class="line-clamp-2 text-sm text-base-content/50">{game.description}</p>
												{/if}
												{#if publishError && publishingIds.has(game.id)}
													<p class="text-xs font-bold text-error">{publishError}</p>
												{/if}
											</div>
										</div>
									{/each}
								</div>
							{/if}
						</div>
					</div>

			<!-- SHOP -->
			{:else if activeTab === 'shop'}
				<div class="card bg-base-100 shadow-xl">
					<div class="card-body">
						<!-- Sub-toggle: the Kazcoin item shop and the KazMarket both live here -->
						<div role="tablist" class="tabs tabs-boxed w-fit">
							<button role="tab" class="tab {shopView === 'items' ? 'tab-active' : ''}" on:click={() => { shopView = 'items'; }}>
								<Icon icon="mdi:store" class="mr-1 text-base" />Item Shop
							</button>
							<button role="tab" class="tab {shopView === 'market' ? 'tab-active' : ''}" on:click={() => { shopView = 'market'; }}>
								<Icon icon="mdi:chart-line" class="mr-1 text-base" />Market
							</button>
						</div>

						{#if shopView === 'items'}
							<ItemShop />
						{:else}
							<KazMarket embedded={true} />
						{/if}
					</div>
				</div>

			{:else if activeTab === 'players'}
				<div class="card bg-base-100 shadow-xl">
					<div class="card-body">
						<h2 class="card-title">
							<Icon icon="mdi:account-search" class="text-primary" />
							Find players
						</h2>
						<PlayerSearch />
					</div>
				</div>

			<!-- LEADERBOARD -->
			{:else if activeTab === 'leaderboard'}
				<div class="flex flex-col gap-4">
					<!-- Banner -->
					<div class="card bg-primary text-primary-content shadow-xl">
						<div class="card-body flex-row items-center justify-between">
							<div>
								<h3 class="card-title text-2xl">Top Streaks</h3>
								<p class="opacity-80">The players with the longest daily-play streaks. Play every day to climb.</p>
							</div>
							<Icon icon="mdi:trophy" class="text-6xl text-warning" />
						</div>
					</div>

					<!-- Table -->
					<div class="card overflow-hidden bg-base-100 shadow-xl">
						{#if leaderboardLoading}
							<div class="flex h-40 items-center justify-center">
								<span class="loading loading-spinner loading-lg text-primary"></span>
							</div>
						{:else if leaders.length === 0}
							<div class="flex h-48 flex-col items-center justify-center gap-3 text-center">
								<Icon icon="mdi:trophy-outline" class="text-5xl text-base-content/15" />
								<p class="text-sm font-bold text-base-content/40">No ranked players yet. Play a game today to start a streak and claim a spot.</p>
							</div>
						{:else}
							<table class="table">
								<thead>
									<tr>
										<th class="w-14">Rank</th>
										<th>Player</th>
										<th class="text-right">Streak</th>
										<th class="text-right">Longest</th>
										<th class="text-right">Played</th>
									</tr>
								</thead>
								<tbody>
									{#each leaders as player, i}
										{@const rank = i + 1}
										{@const isUser = displayName !== 'Anonymous' && player.name === displayName}
										<tr class={isUser ? 'bg-primary/5' : 'hover'}>
											<td class="font-bold">
												{#if rank === 1}<Icon icon="mdi:medal" class="text-2xl text-warning" />
												{:else if rank === 2}<Icon icon="mdi:medal" class="text-2xl text-base-content/40" />
												{:else if rank === 3}<Icon icon="mdi:medal" class="text-2xl text-accent" />
												{:else}<span class="text-base-content/30">#{rank}</span>{/if}
											</td>
											<td>
												<div class="flex items-center gap-3">
													<Identicon seed={player.name || 'Anonymous'} class="w-9" />
													<span class="font-bold {isUser ? 'text-primary' : 'text-base-content'}">{player.name || 'Anonymous'}</span>
													{#if isUser}<span class="badge badge-primary badge-sm">You</span>{/if}
												</div>
											</td>
											<td class="text-right font-mono font-bold text-primary">{player.streak}</td>
											<td class="text-right font-mono font-bold text-base-content/60">{player.longest}</td>
											<td class="text-right font-mono font-bold text-base-content/60">{player.gamesPlayed}</td>
										</tr>
									{/each}
								</tbody>
							</table>
						{/if}
					</div>
				</div>
			{/if}

			<!-- Back home -->
			<div>
				<a href="/" class="btn btn-ghost">
					<Icon icon="mdi:arrow-left" />Back to Games
				</a>
			</div>
		</main>

		<!-- Right Sidebar -->
		<aside class="flex flex-col gap-4">
			<div class="card bg-base-100 shadow-xl">
				<div class="card-body p-4">
					<h3 class="text-xs font-bold uppercase tracking-widest text-base-content/50">Recommended</h3>
					<div class="grid grid-cols-2 gap-3">
						{#each mappedGames.slice(0, 6) as game}
							<a href={game.href} class="group relative aspect-square overflow-hidden rounded-box bg-base-200 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md">
								<img src={game.image} alt={game.title} class="h-full w-full object-cover" />
								<div class="absolute inset-0 bg-black/60 opacity-0 transition-opacity group-hover:opacity-100"></div>
								<div class="absolute inset-x-0 bottom-0 translate-y-full p-1.5 transition-transform group-hover:translate-y-0">
									<span class="block truncate text-[10px] font-bold text-white">{game.title}</span>
								</div>
							</a>
						{/each}
					</div>
				</div>
			</div>
		</aside>
	</div>
</div>
