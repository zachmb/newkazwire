<script lang="ts">
	// Rooms lobby, jklm.fun-style: land, see live joinable rooms, click one.
	// Mobbin ref: Jackbox / Among Us lobby (big code entry + name). https://mobbin.com/apps/among-us-ios
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import Icon from '@iconify/svelte';
	import { config } from '$lib/config';
	import { getPlayerName, setPlayerName } from '$lib/utils/streak';

	let name = '';
	let code = '';
	let nameInput: HTMLInputElement;

	// Live public room list, polled from the party server while the tab is visible.
	type ActiveRoom = { code: string; players: number; mode: 'lobby' | 'push' | 'bomb'; game: string | null };
	const MAX_PLAYERS_PER_ROOM = 16;
	let activeRooms: ActiveRoom[] = [];
	let roomsLoaded = false;
	let pollTimer: ReturnType<typeof setInterval> | null = null;

	function roomsUrl() {
		// Mirrors the room page's ws URL choice (ws://localhost:8091 in dev, same host in prod).
		if (import.meta.env.DEV) return 'http://localhost:8091/party/rooms';
		return `${location.protocol}//${location.host}/party/rooms`;
	}

	async function fetchRooms() {
		try {
			const r = await fetch(roomsUrl());
			const j = await r.json();
			activeRooms = Array.isArray(j.rooms) ? j.rooms : [];
		} catch {
			/* party server unreachable: keep whatever we last had */
		}
		roomsLoaded = true;
	}

	function modeLabel(r: ActiveRoom) {
		if (r.mode === 'bomb') return 'Word bomb';
		if (r.mode === 'push') return r.game ? `In game: ${r.game}` : 'In game';
		return 'Lobby';
	}

	function saveName() {
		if (name.trim()) setPlayerName(name.trim());
	}

	function randomCode() {
		const a = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
		return Array.from({ length: 4 }, () => a[Math.floor(Math.random() * a.length)]).join('');
	}

	function create() {
		saveName();
		if (!name.trim()) {
			nameInput?.focus();
			return;
		}
		goto(`/rooms/${randomCode()}`);
	}

	function join() {
		saveName();
		if (!name.trim()) return;
		const c = code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
		if (c.length < 3) return;
		goto(`/rooms/${c}`);
	}

	onMount(() => {
		const n = getPlayerName();
		if (n && n !== 'Anonymous') name = n;

		// Poll the live room list every 5s, but only while the page is visible.
		const startPoll = () => {
			if (!pollTimer) pollTimer = setInterval(fetchRooms, 5000);
		};
		const stopPoll = () => {
			if (pollTimer) {
				clearInterval(pollTimer);
				pollTimer = null;
			}
		};
		const onVisibility = () => {
			if (document.hidden) stopPoll();
			else {
				fetchRooms();
				startPoll();
			}
		};
		fetchRooms();
		startPoll();
		document.addEventListener('visibilitychange', onVisibility);
		return () => {
			stopPoll();
			document.removeEventListener('visibilitychange', onVisibility);
		};
	});
</script>


<div class="min-h-screen bg-base-100">
	<div class="mx-auto flex max-w-4xl flex-col gap-6 px-4 py-10">
		<div class="text-center">
			<div class="avatar placeholder mb-3">
				<div class="w-16 rounded-full bg-primary text-primary-content">
					<Icon icon="mdi:account-group" class="text-4xl" />
				</div>
			</div>
			<h1 class="text-3xl font-bold text-base-content">Rooms</h1>
			<p class="mt-1 text-sm text-base-content/60">Jump into a live room, or create your own and invite friends with the code. The leader picks a game and everyone jumps in. Or battle it out in BombParty.</p>
		</div>

		<!-- Active rooms: the jklm.fun-style lead: you land, you see rooms, you click one. -->
		<section class="flex flex-col gap-3">
			<h2 class="flex items-center gap-2 text-sm font-bold text-base-content">
				<Icon icon="mdi:access-point" class="text-primary" /> Active rooms
				{#if activeRooms.length}<span class="badge badge-primary badge-sm">{activeRooms.length}</span>{/if}
			</h2>
			{#if activeRooms.length}
				<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
					{#each activeRooms as r (r.code)}
						<div class="card border border-base-300 bg-base-200">
							<div class="card-body gap-3 p-4">
								<div class="flex items-start justify-between gap-2">
									<div>
										<div class="text-xs font-semibold text-base-content/50">Room</div>
										<kbd class="kbd kbd-lg font-mono tracking-widest">{r.code}</kbd>
									</div>
									<span class="badge {r.mode === 'lobby' ? 'badge-ghost' : 'badge-primary'}">{modeLabel(r)}</span>
								</div>
								<div class="flex items-center justify-between gap-2">
									<span class="flex items-center gap-1.5 text-sm text-base-content/60">
										<Icon icon="mdi:account-multiple" /> {r.players}/{MAX_PLAYERS_PER_ROOM} playing
									</span>
									<a href="/rooms/{r.code}" class="btn btn-primary btn-sm">
										Join <Icon icon="mdi:arrow-right" />
									</a>
								</div>
							</div>
						</div>
					{/each}
				</div>
			{:else}
				<div class="card border border-base-300 bg-base-200">
					<div class="card-body items-center gap-3 p-8 text-center">
						<Icon icon="mdi:account-group" class="text-4xl text-primary/30" />
						<p class="text-sm text-base-content/60">
							{#if roomsLoaded}No open rooms right now. Start one and it'll show up here for everyone.{:else}Looking for open rooms…{/if}
						</p>
						<button class="btn btn-primary btn-sm" on:click={create}>
							<Icon icon="mdi:plus-circle" /> Create a room
						</button>
					</div>
				</div>
			{/if}
		</section>

		<div class="card mx-auto w-full max-w-lg border border-base-300 bg-base-200">
			<div class="card-body gap-4">
				<div class="form-control">
					<label class="label" for="name-input">
						<span class="label-text">Your name</span>
					</label>
					<input id="name-input" class="input input-bordered w-full" placeholder="Enter a display name" maxlength="24" bind:value={name} bind:this={nameInput} />
				</div>

				<button class="btn btn-primary btn-lg" on:click={create} disabled={!name.trim()}>
					<Icon icon="mdi:plus-circle" class="text-xl" /> Create a room
				</button>

				<div class="divider">or join</div>

				<div class="flex gap-2">
					<input class="input input-bordered w-full flex-1 text-center text-xl font-bold uppercase tracking-[0.3em]" placeholder="CODE" maxlength="6" bind:value={code} on:keydown={(e) => e.key === 'Enter' && join()} />
					<button class="btn btn-secondary" on:click={join} disabled={!name.trim() || code.trim().length < 3}>
						Join
					</button>
				</div>
			</div>
		</div>

		<div class="mx-auto grid w-full max-w-lg grid-cols-2 gap-3">
			<div class="card border border-base-300 bg-base-200">
				<div class="card-body gap-1 p-4">
					<Icon icon="mdi:gamepad-variant" class="text-2xl text-primary" />
					<span class="card-title text-base text-base-content">Play together</span>
					<span class="text-xs text-base-content/60">The leader pushes any game to the whole room.</span>
				</div>
			</div>
			<div class="card border border-base-300 bg-base-200">
				<div class="card-body gap-1 p-4">
					<Icon icon="mdi:bomb" class="text-2xl text-primary" />
					<span class="card-title text-base text-base-content">BombParty</span>
					<span class="text-xs text-base-content/60">Type a word with the syllable before the bomb blows. It speeds up and gets harder each round. Last one standing wins.</span>
				</div>
			</div>
		</div>
	</div>
</div>
