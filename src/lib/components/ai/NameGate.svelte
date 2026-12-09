<script lang="ts">
	import { createEventDispatcher } from 'svelte';
	import { setPlayerName } from '$lib/utils/streak';

	const dispatch = createEventDispatcher<{ saved: string }>();

	/**
	 * Inline name-capture card shown before a player can generate or upload a game.
	 * A player must set a display name (persisted via setPlayerName). That name is
	 * sent as the public creator attribution on everything they publish.
	 *
	 * Emits `saved` with the trimmed name once a non-empty name is committed.
	 */
	export let heading = 'One quick thing. What should we call you?';
	export let sub = 'Your name is shown as the creator on every game you make and share.';

	let value = '';

	function save() {
		const clean = value.trim().slice(0, 24);
		if (!clean) return;
		setPlayerName(clean);
		dispatch('saved', clean);
	}
</script>

<div class="card bg-base-100 border border-base-300">
	<div class="card-body items-center text-center">
		<h3 class="card-title">{heading}</h3>
		<p class="text-base-content/70">{sub}</p>
		<form class="flex w-full max-w-md flex-col gap-3 sm:flex-row" on:submit|preventDefault={save}>
			<input
				type="text"
				maxlength="24"
				placeholder="Your name"
				aria-label="Your display name"
				class="input input-bordered w-full"
				bind:value
				on:keydown={(e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } }}
			/>
			<button
				type="submit"
				class="btn btn-primary"
				disabled={!value.trim()}
			>
				Continue
			</button>
		</form>
	</div>
</div>
