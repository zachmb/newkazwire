<script lang="ts">
	import { onMount } from 'svelte';
	import Icon from '@iconify/svelte';

	interface Entry {
		name: string;
		streak: number;
		longest: number;
		gamesPlayed: number;
	}

	/** Optional heading; pass `title={null}` to render the list bare. */
	export let title: string | null = 'Top Streaks';
	/** How many ranked players to show (top N). */
	export let limit: number = 3;

	let leaders: Entry[] = [];
	$: shown = leaders.slice(0, limit);
	let loading = true;
	let failed = false;

	onMount(async () => {
		try {
			const res = await fetch('/api/leaderboard');
			const data = await res.json();
			if (data?.success && Array.isArray(data.leaders)) {
				leaders = data.leaders;
			} else {
				failed = true;
			}
		} catch {
			failed = true;
		} finally {
			loading = false;
		}
	});

	// Medal color per top-3 rank (gold/silver/bronze), grounded in Mimo's leaderboard.
	function medalColor(rank: number): string {
		if (rank === 1) return 'text-yellow-500';
		if (rank === 2) return 'text-slate-400';
		if (rank === 3) return 'text-amber-700';
		return '';
	}

	function initials(name: string): string {
		return (name || '?').trim().charAt(0).toUpperCase() || '?';
	}
</script>

<!--
	Leaderboard grounded in the Mimo Weekly Leaderboard
	(mobbin.com/screens/81103f71-3ffb-4035-b4ef-1cd51050287e): a clean vertical row
	list: trophy for the top 3, a plain rank number after, a circular avatar, the
	player name, and a right-aligned bolt/flame + streak count. Kazwire swaps in the
	orange flame + brand primary tint.
-->
<div class="w-full">
	{#if title}
		<div class="mb-3 flex items-center gap-2">
			<Icon icon="mdi:fire" class="text-xl text-primary" />
			<h2 class="text-lg font-bold text-base-content">{title}</h2>
		</div>
	{/if}

	{#if loading}
		<div class="overflow-x-auto">
			<table class="table">
				<tbody>
					{#each Array(5) as _}
						<tr>
							<td class="w-6"><div class="skeleton h-4 w-4"></div></td>
							<td><div class="skeleton h-9 w-9 rounded-full"></div></td>
							<td><div class="skeleton h-4 w-full"></div></td>
							<td><div class="skeleton h-4 w-10"></div></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{:else if failed}
		<div class="alert alert-error">
			<span>Couldn’t load the leaderboard right now. Try again in a bit.</span>
		</div>
	{:else if leaders.length === 0}
		<div class="alert">
			<span>No streaks yet. Play a game today to start one!</span>
		</div>
	{:else}
		<div class="overflow-x-auto">
			<table class="table">
				<tbody>
					{#each shown as entry, i}
						{@const rank = i + 1}
						<tr class={rank <= 3 ? 'bg-base-200' : ''}>
							<!-- Rank: trophy for top 3, number otherwise -->
							<td class="w-6">
								{#if rank <= 3}
									<Icon icon="mdi:trophy" class="text-xl {medalColor(rank)}" />
								{:else}
									<span class="text-sm font-semibold text-base-content/50">{rank}</span>
								{/if}
							</td>

							<!-- Avatar (initial) -->
							<td class="w-9">
								<div class="avatar placeholder">
									<div class="grid h-9 w-9 place-items-center rounded-full bg-primary/15 text-sm font-bold text-primary">
										<span aria-hidden="true">{initials(entry.name)}</span>
									</div>
								</div>
							</td>

							<!-- Name + subtitle -->
							<td class="min-w-0">
								<p class="truncate text-sm font-semibold text-base-content">{entry.name}</p>
								<p class="truncate text-xs text-base-content/50">
									{entry.gamesPlayed} plays · best {entry.longest}
								</p>
							</td>

							<!-- Current streak -->
							<td class="text-right">
								<span class="badge badge-primary gap-1 font-bold">
									<Icon icon="mdi:fire" class="text-base" />
									<span class="tabular-nums">{entry.streak}</span>
								</span>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
	{/if}
</div>
