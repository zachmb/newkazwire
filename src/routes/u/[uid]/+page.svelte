<!--
  /u/[uid]: public, searchable player profile.

  Mobbin references (design source):
  - TikTok "Profile" screen (iOS): big avatar + name + location + joined, then a
    horizontal row of stat tiles above a grid of the creator's work.
    https://mobbin.com/apps/tiktok-ios
  - Dribbble "Search results" / people rows (used on /players) mirror the row style
    that links back here.

  Everything on this page is public. Reads GET /api/profile/{uid}. Degrades to a
  friendly empty state on 404 or fetch failure.
-->
<script lang="ts">
	import Icon from '@iconify/svelte';
	import Identicon from '$lib/components/Identicon.svelte';
	import { onMount } from 'svelte';
	import { getUid } from '$lib/utils/streak';

	type Profile = {
		uid: string;
		name: string;
		location?: string;
		gamesCreated: number;
		postsCount: number;
		commentsCount: number;
		gamesPlayed: number;
		followers?: number;
		totalPlays?: number;
		totalLikes?: number;
		totalRemixes?: number;
		streak: number;
		longestStreak: number;
		joinedAt?: string | number;
		lastActiveAt?: string | number;
	};

	type Game = {
		id: string;
		title: string;
		coverUrl?: string;
		avgRating?: number;
		creatorLocation?: string;
		likes?: number;
		playSessions?: number;
		remixCount?: number;
	};

	type Post = {
		id: string;
		text: string;
		createdAt?: string | number;
		likes: number;
		gameId?: string;
		gameTitle?: string;
	};

	let { data }: { data: { profile: Profile | null; games: Game[]; posts: Post[] } } = $props();

	// Data is loaded server-side (see +page.ts) so the profile is present at SSR — this
	// is what gives the page a real <title>. Derived so it also tracks client navigation.
	const profile = $derived<Profile | null>(data?.profile ?? null);
	const games = $derived<Game[]>(data?.games ?? []);
	const posts = $derived<Post[]>(data?.posts ?? []);
	const notFound = $derived(!profile);

	function fmtDate(v: string | number | undefined): string {
		if (!v && v !== 0) return '';
		const d = new Date(v);
		if (Number.isNaN(d.getTime())) return '';
		return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
	}


	// --- Follow (account-free: keyed by the local kazwire_uid) ---
	let myUid = $state('');
	let followers = $state(0);
	let isFollowing = $state(false);
	let followBusy = $state(false);
	const isMe = $derived(!!profile && profile.uid === myUid);

	$effect(() => {
		followers = profile?.followers ?? 0;
	});

	onMount(async () => {
		myUid = getUid();
		if (!profile) return;
		try {
			const r = await fetch(`/api/follow?uid=${encodeURIComponent(myUid)}&target=${encodeURIComponent(profile.uid)}`);
			const d = await r.json();
			if (r.ok) {
				isFollowing = d.isFollowing;
				followers = d.followers;
			}
		} catch {
			/* optional */
		}
	});

	async function toggleFollow() {
		if (!profile || followBusy || isMe || !myUid) return;
		followBusy = true;
		try {
			const r = await fetch('/api/follow', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ uid: myUid, target: profile.uid, follow: !isFollowing })
			});
			const d = await r.json();
			if (r.ok) {
				isFollowing = d.isFollowing;
				followers = d.followers;
			}
		} finally {
			followBusy = false;
		}
	}

	const coverFor = (g: Game) => g.coverUrl || `/api/ai/cover/${g.id}?t=${encodeURIComponent(g.title || 'AI Game')}`;

	// Stat tiles, derived once the profile resolves. Icon-only (no emoji in chrome).
	// Creator stats first: what their games earned from other players.
	const stats = $derived(
		profile
			? [
					{ label: 'Games created', value: profile.gamesCreated, icon: 'mdi:controller-classic' },
					{ label: 'Plays', value: profile.totalPlays ?? 0, icon: 'mdi:play-circle' },
					{ label: 'Likes', value: profile.totalLikes ?? 0, icon: 'mdi:heart', accent: true },
					{ label: 'Followers', value: followers, icon: 'mdi:account-heart' },
					{ label: 'Remixed', value: profile.totalRemixes ?? 0, icon: 'mdi:source-fork' },
					{ label: 'Current streak', value: profile.streak, icon: 'mdi:fire' }
				]
			: []
	);
</script>

<svelte:head>
	<meta
		name="description"
		content={profile
			? `${profile.name}'s profile: ${profile.gamesCreated} games created, ${profile.postsCount} posts.`
			: 'A player profile.'}
	/>
</svelte:head>

<div class="mx-auto max-w-5xl px-4 py-8 sm:px-6">
	{#if notFound || !profile}
		<!-- Graceful 404 / nothing-public state -->
		<div class="card bg-base-200">
			<div class="card-body items-center py-16 text-center">
				<Icon icon="mdi:account-off-outline" class="text-6xl opacity-30" />
				<h1 class="card-title text-2xl">Nothing to see here yet</h1>
				<p class="max-w-md text-base-content/60">
					This player hasn't done anything public yet.
				</p>
				<div class="card-actions mt-2">
					<a href="/players" class="btn btn-primary">
						<Icon icon="mdi:magnify" class="text-lg" />
						Find players
					</a>
				</div>
			</div>
		</div>
	{:else}
		<!-- Header -->
		<div class="card bg-base-100 shadow">
			<div class="card-body flex-col items-center gap-5 text-center sm:flex-row sm:text-left">
				<Identicon seed={profile.uid || profile.name} class="w-24" />
				<div class="min-w-0 flex-1">
					<h1 class="card-title truncate text-3xl">{profile.name}</h1>
					<div class="mt-1 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
						{#if profile.location}
							<span class="badge badge-ghost gap-1">
								<Icon icon="mdi:map-marker" class="text-base" />
								{profile.location}
							</span>
						{/if}
						{#if fmtDate(profile.joinedAt)}
							<span class="badge badge-ghost gap-1">
								<Icon icon="mdi:calendar-blank" class="text-base" />
								Joined {fmtDate(profile.joinedAt)}
							</span>
						{/if}
					</div>
				</div>
				{#if !isMe && myUid}
					<button
						type="button"
						class="btn {isFollowing ? 'btn-ghost' : 'btn-primary'}"
						onclick={toggleFollow}
						disabled={followBusy}
					>
						<Icon icon={isFollowing ? 'mdi:account-check' : 'mdi:account-plus'} class="text-lg" />
						{isFollowing ? 'Following' : 'Follow'}
					</button>
				{/if}
			</div>
		</div>

		<!-- Stat tiles -->
		<div class="stats stats-vertical mt-8 w-full bg-base-200 shadow sm:stats-horizontal">
			{#each stats as s (s.label)}
				<div class="stat place-items-center">
					<div class="stat-figure {s.accent ? 'text-primary' : 'text-base-content/40'}">
						<Icon icon={s.icon} class="text-2xl" />
					</div>
					<div class="stat-value text-2xl">{s.value ?? 0}</div>
					<div class="stat-title">{s.label}</div>
				</div>
			{/each}
		</div>

		<!-- Created games -->
		<section class="mt-10">
			<h2 class="mb-4 flex items-center gap-2 text-xl font-bold text-base-content">
				<Icon icon="mdi:controller-classic" class="text-primary" />
				Games created
				<span class="badge badge-neutral">{games.length}</span>
			</h2>
			{#if games.length === 0}
				<div class="card bg-base-200">
					<div class="card-body items-center py-8 text-center text-sm text-base-content/50">
						{profile.name} hasn't published any games yet.
					</div>
				</div>
			{:else}
				<div class="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
					{#each games as game (game.id)}
						<a href="/ai/user-g/{game.id}" class="card card-compact bg-base-100 shadow transition-shadow hover:shadow-lg">
							<figure class="aspect-video w-full bg-black">
								<img src={coverFor(game)} alt={game.title} loading="lazy" class="h-full w-full object-cover" />
							</figure>
							<div class="card-body flex-row items-center justify-between gap-2">
								<h3 class="truncate text-sm font-bold text-base-content">{game.title}</h3>
								<span class="flex flex-none items-center gap-2 text-xs font-bold">
									<span class="flex items-center gap-0.5 text-primary"><Icon icon="mdi:heart" />{game.likes || 0}</span>
									<span class="flex items-center gap-0.5 opacity-60"><Icon icon="mdi:play" />{game.playSessions || 0}</span>
								</span>
							</div>
						</a>
					{/each}
				</div>
			{/if}
		</section>

		<!-- Recent posts -->
		<section class="mt-10">
			<h2 class="mb-4 flex items-center gap-2 text-xl font-bold text-base-content">
				<Icon icon="mdi:message-text" class="text-primary" />
				Recent posts
				<span class="badge badge-neutral">{posts.length}</span>
			</h2>
			{#if posts.length === 0}
				<div class="card bg-base-200">
					<div class="card-body items-center py-8 text-center text-sm text-base-content/50">
						No posts yet.
					</div>
				</div>
			{:else}
				<ul class="space-y-3">
					{#each posts as post (post.id)}
						<li class="card card-compact bg-base-200">
							<div class="card-body">
								<p class="whitespace-pre-wrap break-words text-base-content">{post.text}</p>
								<div class="mt-1 flex flex-wrap items-center gap-2">
									{#if fmtDate(post.createdAt)}
										<span class="badge badge-ghost badge-sm gap-1">
											<Icon icon="mdi:clock-outline" class="text-sm" />
											{fmtDate(post.createdAt)}
										</span>
									{/if}
									<span class="badge badge-ghost badge-sm gap-1">
										<Icon icon="mdi:heart" class="text-sm text-primary" />
										{post.likes ?? 0}
									</span>
									{#if post.gameId && post.gameTitle}
										<a href="/ai/user-g/{post.gameId}" class="badge badge-outline badge-sm gap-1 hover:badge-primary">
											<Icon icon="mdi:controller-classic" class="text-sm" />
											{post.gameTitle}
										</a>
									{/if}
								</div>
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</section>
	{/if}
</div>
