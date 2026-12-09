<script lang="ts">
	// Shared item shop: used by both /shop and the account "Shop" tab so they show the
	// SAME server-backed items + the SAME Kazcoin wallet. Players earn coins by playing,
	// list items, and buy each other's; the seller earns the coins.
	import { onMount } from 'svelte';
	import Icon from '@iconify/svelte';
	import { getUid, getPlayerName, setPlayerName, hasPlayerName } from '$lib/utils/streak';

	let coins = 0;
	let items: any[] = [];
	let loading = true;
	let uid = '';
	let playerName = '';

	let toast = '';
	let toastKind: 'success' | 'error' = 'success';
	let toastTimer: ReturnType<typeof setTimeout>;
	function showToast(msg: string, kind: 'success' | 'error' = 'success') {
		toast = msg;
		toastKind = kind;
		clearTimeout(toastTimer);
		toastTimer = setTimeout(() => (toast = ''), 3000);
	}

	let showList = false;
	let fTitle = '';
	let fDesc = '';
	let fPrice: number | null = null;
	let fIcon = 'mdi:package-variant';
	let listing = false;
	const ICONS = ['mdi:package-variant', 'mdi:crown', 'mdi:star-four-points', 'mdi:sword', 'mdi:ghost', 'mdi:rocket', 'mdi:diamond-stone', 'mdi:controller-classic'];
	let buyingId = '';

	export async function refresh() {
		await Promise.all([loadWallet(), loadShop()]);
	}

	async function loadWallet() {
		try {
			const r = await fetch(`/api/wallet?uid=${encodeURIComponent(uid)}`);
			const j = await r.json();
			if (j.success) coins = j.coins;
		} catch { /* non-critical */ }
	}
	async function loadShop() {
		loading = true;
		try {
			const r = await fetch('/api/shop');
			const j = await r.json();
			items = j.items || [];
		} catch { items = []; } finally { loading = false; }
	}

	function ensureName(): boolean {
		if (hasPlayerName()) return true;
		const n = (prompt('Pick a display name to trade in the shop:') || '').trim();
		if (!n) return false;
		setPlayerName(n);
		playerName = n;
		return true;
	}

	async function buy(item: any) {
		if (item.sellerUid === uid) return showToast('You cannot buy your own item.', 'error');
		if (!ensureName()) return;
		buyingId = item.id;
		try {
			const r = await fetch('/api/shop/buy', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid, itemId: item.id }) });
			const j = await r.json();
			if (!r.ok || !j.success) { if (typeof j.balance === 'number') coins = j.balance; throw new Error(j.error || 'Purchase failed'); }
			coins = j.balance;
			item.soldCount = (item.soldCount || 0) + 1;
			items = items;
			showToast(`Bought "${item.title}"! ${coins} coins left`);
		} catch (e: any) { showToast(e.message || 'Purchase failed', 'error'); } finally { buyingId = ''; }
	}

	async function submitListing() {
		if (!ensureName()) return;
		if (!fTitle.trim()) return showToast('Give your item a title.', 'error');
		if (!fPrice || fPrice < 1) return showToast('Set a price of at least 1 coin.', 'error');
		listing = true;
		try {
			const r = await fetch('/api/shop', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid, sellerName: playerName, title: fTitle, description: fDesc, price: fPrice, icon: fIcon }) });
			const j = await r.json();
			if (!r.ok || !j.success) throw new Error(j.error || 'Could not list item');
			items = [j.item, ...items];
			showList = false; fTitle = ''; fDesc = ''; fPrice = null; fIcon = 'mdi:package-variant';
			showToast('Item listed!');
		} catch (e: any) { showToast(e.message || 'Could not list item', 'error'); } finally { listing = false; }
	}

	onMount(async () => {
		uid = getUid();
		playerName = getPlayerName();
		await refresh();
	});
</script>

<div class="flex flex-col gap-4">
	<div class="flex flex-wrap items-center justify-between gap-3">
		<h2 class="flex items-center gap-2 text-xl font-black text-base-content">
			<Icon icon="mdi:storefront" class="text-primary" /> Item Shop
		</h2>
		<div class="flex items-center gap-2">
			<span class="badge badge-warning badge-lg gap-1 font-black">
				<Icon icon="mdi:hand-coin" /> {coins.toLocaleString()}
			</span>
			<button class="btn btn-primary btn-sm gap-1.5" on:click={() => (showList = !showList)}>
				<Icon icon="mdi:plus" /> List an item
			</button>
		</div>
	</div>

	{#if showList}
		<div class="card bg-base-200">
			<div class="card-body gap-3">
				<div class="flex flex-wrap gap-2">
					{#each ICONS as ic}
						<button class="btn btn-square {fIcon === ic ? 'btn-primary' : 'btn-ghost bg-base-100'}" on:click={() => (fIcon = ic)} aria-label="Pick icon"><Icon icon={ic} class="text-xl" /></button>
					{/each}
				</div>
				<input class="input input-bordered w-full" placeholder="Item title (e.g. Gold Crown flair)" maxlength="60" bind:value={fTitle} />
				<textarea class="textarea textarea-bordered w-full" placeholder="Description (optional)" maxlength="240" rows="2" bind:value={fDesc}></textarea>
				<div class="flex items-center gap-3">
					<label class="input input-bordered flex max-w-[12rem] items-center gap-2">
						<Icon icon="mdi:hand-coin" class="text-warning" />
						<input class="grow bg-transparent font-bold" type="number" min="1" placeholder="Price" bind:value={fPrice} />
					</label>
					<button class="btn btn-primary btn-sm" on:click={submitListing} disabled={listing}>{listing ? 'Listing…' : 'List item'}</button>
				</div>
			</div>
		</div>
	{/if}

	{#if loading}
		<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
			{#each Array(8) as _}<div class="skeleton h-44 w-full"></div>{/each}
		</div>
	{:else if items.length === 0}
		<div class="card bg-base-200">
			<div class="card-body items-center text-center">
				<Icon icon="mdi:storefront-outline" class="text-5xl text-base-content/30" />
				<p class="font-bold text-base-content">The shop is empty</p>
				<p class="text-sm text-base-content/60">Be the first to list an item for other players to buy.</p>
			</div>
		</div>
	{:else}
		<div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
			{#each items as item (item.id)}
				<div class="card bg-base-200 shadow-sm">
					<div class="card-body items-center gap-2 p-4 text-center">
						<figure class="grid h-16 w-16 place-items-center rounded-xl bg-primary/10 text-4xl text-primary"><Icon icon={item.icon || 'mdi:package-variant'} /></figure>
						<h3 class="card-title truncate text-base" title={item.title}>{item.title}</h3>
						{#if item.description}<p class="line-clamp-2 text-xs text-base-content/60">{item.description}</p>{/if}
						<a href={`/u/${item.sellerUid}`} class="link link-hover truncate text-xs font-semibold text-base-content/50">by {item.sellerName}</a>
						<div class="card-actions mt-auto w-full items-center justify-between gap-1 pt-1">
							<span class="flex items-center gap-1 font-black text-warning"><Icon icon="mdi:hand-coin" /> {item.price}</span>
							<button class="btn btn-primary btn-xs" on:click={() => buy(item)} disabled={buyingId === item.id || item.sellerUid === uid}>
								{item.sellerUid === uid ? 'Yours' : buyingId === item.id ? '…' : 'Buy'}
							</button>
						</div>
					</div>
				</div>
			{/each}
		</div>
	{/if}
</div>

{#if toast}
	<div class="toast toast-center toast-bottom z-[2000]">
		<div class="alert {toastKind === 'success' ? 'alert-success' : 'alert-error'}" role="status">
			<Icon icon={toastKind === 'success' ? 'mdi:check-circle' : 'mdi:alert-circle'} class="text-lg" /> <span>{toast}</span>
		</div>
	</div>
{/if}
