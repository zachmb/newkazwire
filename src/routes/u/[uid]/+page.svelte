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

	type Profile = {
		uid: string;
		name: string;
		location?: string;
		gamesCreated: number;
		postsCount: number;
		commentsCount: number;
		gamesPlayed: number;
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

	function initial(name: string | undefined): string {
		const n = (name || '').trim();
		return n ? n[0].toUpperCase() : '?';
	}

	function fmtDate(v: string | number | undefined): string {
		if (!v && v !== 0) return '';
		const d = new Date(v);
		if (Number.isNaN(d.getTime())) return '';
		return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
	}


	// Stat tiles, derived once the profile resolves. Icon-only (no emoji in chrome).
	const stats = $derived(
		profile
			? [
					{ label: 'Games created', value: profile.gamesCreated, icon: 'mdi:controller-classic' },
					{ label: 'Games played', value: profile.gamesPlayed, icon: 'mdi:play-circle' },
					{ label: 'Current streak', value: profile.streak, icon: 'mdi:fire', accent: true },
					{ label: 'Longest streak', value: profile.longestStreak, icon: 'mdi:trophy' },
					{ label: 'Posts', value: profile.postsCount, icon: 'mdi:message-text' },
					{ label: 'Comments', value: profile.commentsCount, icon: 'mdi:comment-multiple' }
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
				<div class="avatar avatar-placeholder">
					<div class="w-24 rounded-full bg-primary text-primary-content">
						<span class="text-4xl font-bold">{initial(profile.name)}</span>
					</div>
				</div>
				<div class="min-w-0">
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
								{#if game.coverUrl}
									<img src={game.coverUrl} alt={game.title} loading="lazy" class="h-full w-full object-cover" />
								{:else}
									<div class="grid h-full w-full place-items-center bg-primary/10">
										<Icon icon="mdi:robot" class="text-5xl text-primary/40" />
									</div>
								{/if}
							</figure>
							<div class="card-body flex-row items-center justify-between gap-2">
								<h3 class="truncate text-sm font-bold text-base-content">{game.title}</h3>
								<span class="badge badge-primary badge-sm gap-0.5">
									<Icon icon="mdi:star" />
									{game.avgRating || 'New'}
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
