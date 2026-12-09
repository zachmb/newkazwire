<script lang="ts">
	// Owner-only admin dashboard. Password is verified server-side against ADMIN_PASSWORD
	// (env). Nothing sensitive is hardcoded here.
	import Icon from '@iconify/svelte';
	import { config } from '$lib/config';

	let password = '';
	let stats: any = null;
	let party: any = null;
	let error = '';
	let loading = false;

	async function login() {
		loading = true;
		error = '';
		try {
			const res = await fetch('/api/admin/stats', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ password })
			});
			const j = await res.json();
			if (!res.ok || !j.success) throw new Error(j.error || 'Login failed');
			stats = j.stats;
			party = j.party;
		} catch (e: any) {
			error = e.message || 'Login failed';
		} finally {
			loading = false;
		}
	}

	// --- Game health sweep: render-check every AI game, fix broken ones, backfill covers. ---
	let sweeping = false;
	let sweepError = '';
	let sweepResult: any = null;
	let recheckOk = false;

	async function runSweep() {
		if (sweeping) return;
		sweeping = true;
		sweepError = '';
		try {
			const res = await fetch('/api/admin/health-sweep', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({ password, limit: 20, recheckOk })
			});
			const j = await res.json();
			if (!res.ok || !j.success) throw new Error(j.error || 'Sweep failed');
			sweepResult = j;
		} catch (e: any) {
			sweepError = e.message || 'Sweep failed';
		} finally {
			sweeping = false;
		}
	}

	const STAT_TILES = (s: any, p: any) => [
		{ label: 'AI games', value: s.aiGames, icon: 'mdi:robot' },
		{ label: 'Storage (MB)', value: s.totalStorageMB, icon: 'mdi:database' },
		{ label: 'Players', value: s.players, icon: 'mdi:account-group' },
		{ label: 'Posts', value: s.posts, icon: 'mdi:message-text' },
		{ label: 'Wallets', value: s.wallets, icon: 'mdi:wallet' },
		{ label: 'Coins in circ.', value: s.coinsInCirculation, icon: 'mdi:hand-coin' },
		{ label: 'Shop items', value: s.shopItems, icon: 'mdi:storefront' },
		{ label: 'Shop sales', value: s.shopSales, icon: 'mdi:cart' },
		{ label: 'Market assets', value: s.marketAssets, icon: 'mdi:chart-line' },
		{ label: 'Market invested', value: s.marketInvested, icon: 'mdi:cash-multiple' },
		{ label: 'Live rooms', value: p?.rooms ?? '-', icon: 'mdi:account-multiple' },
		{ label: 'Dictionary', value: p?.words ?? '-', icon: 'mdi:book-open-variant' }
	];
</script>


<div class="min-h-screen bg-base-200">
	<div class="mx-auto max-w-4xl px-4 py-8">
		{#if !stats}
			<div class="card mx-auto max-w-sm bg-base-100 shadow-xl">
				<div class="card-body">
					<h1 class="card-title flex items-center gap-2"><Icon icon="mdi:shield-lock" class="text-primary" /> Admin</h1>
					<p class="mb-2 text-sm text-base-content/60">Enter the admin password to view server stats.</p>
					<input class="input input-bordered w-full" type="password" placeholder="Password" bind:value={password} on:keydown={(e) => e.key === 'Enter' && login()} />
					{#if error}
						<div class="alert alert-error mt-2">
							<Icon icon="mdi:alert-circle" />
							<span>{error}</span>
						</div>
					{/if}
					<div class="card-actions mt-3">
						<button class="btn btn-primary w-full" on:click={login} disabled={loading || !password}>
							{#if loading}<span class="loading loading-spinner loading-sm"></span>{:else}View stats{/if}
						</button>
					</div>
				</div>
			</div>
		{:else}
			<div class="mb-5 flex items-center justify-between">
				<h1 class="flex items-center gap-2 text-2xl font-bold"><Icon icon="mdi:view-dashboard" class="text-primary" /> Server stats</h1>
				<button class="btn btn-ghost btn-sm" on:click={login}><Icon icon="mdi:refresh" /> Refresh</button>
			</div>

			<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
				{#each STAT_TILES(stats, party) as t}
					<div class="stats bg-base-100 shadow">
						<div class="stat">
							<div class="stat-figure text-primary"><Icon icon={t.icon} class="text-2xl" /></div>
							<div class="stat-title">{t.label}</div>
							<div class="stat-value text-2xl">{typeof t.value === 'number' ? t.value.toLocaleString() : t.value}</div>
						</div>
					</div>
				{/each}
			</div>

			<div class="mt-6 grid gap-4 md:grid-cols-2">
				<div class="card bg-base-100 shadow">
					<div class="card-body">
						<h2 class="card-title text-base">Top streaks</h2>
						<div class="overflow-x-auto">
							<table class="table table-sm">
								<tbody>
									{#each stats.topStreaks as r, i}
										<tr>
											<td class="font-semibold">{i + 1}. {r.name}</td>
											<td class="text-right"><span class="badge badge-primary gap-1"><Icon icon="mdi:fire" /> {r.streak}</span></td>
										</tr>
									{:else}
										<tr><td class="text-base-content/50">No players yet.</td></tr>
									{/each}
								</tbody>
							</table>
						</div>
					</div>
				</div>
				<div class="card bg-base-100 shadow">
					<div class="card-body">
						<h2 class="card-title text-base">Recent games</h2>
						<div class="overflow-x-auto">
							<table class="table table-sm">
								<tbody>
									{#each stats.recentGames as g}
										<tr class="hover">
											<td class="max-w-0 truncate"><a href={`/ai/user-g/${g.id}`} class="font-semibold hover:text-primary">{g.title}</a></td>
											<td class="text-right text-xs text-base-content/50">{g.creatorName || 'Anon'}{#if g.source === 'upload'} · upload{/if}</td>
										</tr>
									{:else}
										<tr><td class="text-base-content/50">No games yet.</td></tr>
									{/each}
								</tbody>
							</table>
						</div>
					</div>
				</div>
			</div>

			<!-- Game health: render-check games, auto-fix broken ones, backfill covers. -->
			<div class="card mt-6 bg-base-100 shadow">
				<div class="card-body">
					<div class="flex flex-wrap items-center justify-between gap-3">
						<div>
							<h2 class="card-title text-base"><Icon icon="mdi:heart-pulse" class="text-primary" /> Game health sweep</h2>
							<p class="mt-1 text-xs text-base-content/60">Renders each AI game headlessly, auto-fixes broken ones, and backfills covers for games that work but have no screenshot. Processes 20 per run — click again for the next batch.</p>
							{#if stats.gameHealth}
								<div class="mt-2 flex flex-wrap gap-2">
									<span class="badge badge-success badge-outline">Healthy: {stats.gameHealth.ok}</span>
									<span class="badge badge-error badge-outline">Broken (hidden): {stats.gameHealth.broken}</span>
									<span class="badge badge-ghost">Unchecked: {stats.gameHealth.unchecked}</span>
									<span class="badge badge-ghost">No cover: {stats.gameHealth.noCover}</span>
								</div>
							{/if}
						</div>
						<div class="flex items-center gap-3">
							<label class="label cursor-pointer gap-1.5 text-xs font-bold text-base-content/70">
								<input type="checkbox" class="checkbox checkbox-sm" bind:checked={recheckOk} />
								Re-check healthy games
							</label>
							<button class="btn btn-primary" on:click={runSweep} disabled={sweeping}>
								{#if sweeping}<span class="loading loading-spinner loading-sm"></span> Sweeping…{:else}Run sweep{/if}
							</button>
						</div>
					</div>

					{#if sweepError}
						<div class="alert alert-error mt-3">
							<Icon icon="mdi:alert-circle" />
							<span>{sweepError}</span>
						</div>
					{/if}

					{#if sweepResult}
						<div class="mt-4">
							{#if !sweepResult.browserAvailable}
								<div class="alert alert-warning mb-2">
									<Icon icon="mdi:alert" />
									<span>No headless browser on the server — ran structural checks only. Install Chromium for full render verification.</span>
								</div>
							{/if}
							<div class="flex flex-wrap gap-2">
								<span class="badge badge-ghost">Processed: {sweepResult.processed}</span>
								<span class="badge badge-ghost">Remaining: {sweepResult.remaining}</span>
								{#each Object.entries(sweepResult.tally) as [outcome, count]}
									<span class="badge badge-primary badge-outline">{outcome}: {count}</span>
								{/each}
							</div>
							<div class="mt-3 max-h-64 overflow-y-auto rounded-box border border-base-300">
								<table class="table table-sm">
									<tbody>
										{#each sweepResult.results as r}
											<tr>
												<td class="max-w-0 truncate"><a href={`/ai/user-g/${r.id}`} class="font-semibold hover:text-primary">{r.title}</a></td>
												<td class="text-right opacity-60">{r.outcome}{#if r.reason} · {r.reason}{/if}</td>
											</tr>
										{/each}
									</tbody>
								</table>
							</div>
						</div>
					{/if}
				</div>
			</div>
		{/if}
	</div>
</div>
