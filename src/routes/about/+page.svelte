<script lang="ts">
	import { config } from '$lib/config';
	import Icon from '@iconify/svelte';
	import { page } from '$app/stores';
	import Cloak from '$lib/components/Cloak.svelte';

	// Brand identity everywhere is just the current domain (cloaked).
	$: host = $page.url.hostname;

	const stats = [
		{ value: '130+', label: 'Games' },
		{ value: '100%', label: 'Free' },
		{ value: '0', label: 'Downloads' }
	];
	const values = [
		{ icon: 'mdi:flash', title: 'Blazing fast', body: 'Games stream from a global bucket and load instantly: no installs, no waiting.' },
		{ icon: 'mdi:shield-lock', title: 'Playable anywhere', body: 'A built-in private browser keeps the whole library reachable on any network.' },
		{ icon: 'mdi:sparkles', title: 'Made by the community', body: 'Anyone can build a game with AI and publish it to the library in seconds.' }
	];
</script>

<svelte:head>
	<meta name="description" content="About {$page.url.hostname}, a comprehensive gaming platform offering a variety of free browser games for players of all ages." />
</svelte:head>

<div class="kz-page">
	<!-- Hero -->
	<div class="hero rounded-box bg-neutral text-neutral-content">
		<div class="hero-content py-14 text-center">
			<div class="max-w-xl">
				<img src="/logo.png" alt="" class="mx-auto mb-5 h-20 w-20 rounded-xl object-contain" />
				<h1 class="text-4xl font-bold sm:text-5xl">About <Cloak text={host} /></h1>
				<p class="py-4 text-lg opacity-80">
					{config.branding.slogan} Hundreds of free games, right in your browser.
				</p>
				<div class="stats bg-base-100 text-base-content shadow">
					{#each stats as s}
						<div class="stat place-items-center">
							<div class="stat-value text-primary">{s.value}</div>
							<div class="stat-title">{s.label}</div>
						</div>
					{/each}
				</div>
			</div>
		</div>
	</div>

	<!-- Body -->
	<article class="prose mt-10 max-w-none">
		<h2>What <Cloak text={host} /> is</h2>
		<p>
			<Cloak text={host} /> is a big collection of free browser games. Simple stuff, hard stuff, and
			everything in between — whatever you're in the mood for, there's probably something here.
		</p>
		<p>
			Action, puzzles, arcade classics, racing, io games, horror — the library covers a lot of
			ground, and it keeps growing. You can even make your own game from a text prompt with the
			built-in AI creator, and it shows up for everyone else to play too.
		</p>
		<p>
			Everything is free. No downloads, no installs, no account. Every game runs right in your
			browser and loads in a couple seconds. Find a game, click it, play.
		</p>
		<p>
			There's more than just games, too: a community feed, multiplayer rooms, player profiles, and a
			play-money economy. It's built so you can play together, not just on your own.
		</p>
	</article>

	<!-- About / founded -->
	<div class="card mt-10 border border-base-300 bg-base-200">
		<div class="card-body">
			<h2 class="card-title">About <Cloak text={host} /></h2>
			<p class="text-base-content/70">
				<Cloak text={host} /> started in 2026 with a simple goal: more good games, in front of more
				people, with nothing in the way. Got a question? You can
				<a href="/contact" class="link link-primary">contact us</a>, or read our
				<a href="/legal/privacy-policy" class="link link-primary">Privacy Policy</a>
				and
				<a href="/legal/terms-of-service" class="link link-primary">Terms of Use</a>.
			</p>
		</div>
	</div>

	<!-- Values -->
	<div class="mt-10 grid gap-5 sm:grid-cols-3">
		{#each values as v}
			<div class="card border border-base-300 bg-base-200">
				<div class="card-body">
					<div class="mb-1 grid h-12 w-12 place-items-center rounded-xl bg-primary/10 text-primary">
						<Icon icon={v.icon} class="text-2xl" />
					</div>
					<h3 class="card-title text-lg">{v.title}</h3>
					<p class="text-sm text-base-content/70">{v.body}</p>
				</div>
			</div>
		{/each}
	</div>

	<!-- CTA -->
	<div class="mt-10 flex flex-wrap justify-center gap-3">
		<a href="/" class="btn btn-primary">
			<Icon icon="mdi:play" class="text-xl" /> Start playing
		</a>
		<a href="/ai" class="btn btn-outline">
			<Icon icon="mdi:sparkles" class="text-xl text-primary" /> Make a game
		</a>
	</div>
</div>
