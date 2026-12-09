<script lang="ts">
	import { isSearchOpen } from '$lib/stores/search';

	function openSearch() {
		$isSearchOpen = true;
	}
</script>

<div class="card h-full w-full overflow-hidden rounded-[inherit] bg-base-100">
	<!-- Top Section: Brand -->
	<a
		href="/"
		data-sveltekit-reload
		aria-label="Home"
		class="flex h-[60%] flex-col items-center justify-center gap-1 p-2 no-underline transition-colors hover:bg-base-200"
	>
		<img src="/logo.png" alt="" class="h-12 w-12 object-contain" />
	</a>

	<!-- Bottom Section: Nav Buttons -->
	<div class="flex h-[40%] gap-px border-t border-base-300">
		<a
			href="/account"
			class="btn btn-primary tooltip flex-1 rounded-none border-none"
			data-tip="Account"
			aria-label="Account"
		>
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="h-6 w-6"
				><path
					fill="currentColor"
					d="M12 4a4 4 0 0 1 4 4a4 4 0 0 1-4 4a4 4 0 0 1-4-4a4 4 0 0 1 4-4m0 10c4.42 0 8 1.79 8 4v2H4v-2c0-2.21 3.58-4 8-4Z"
				/></svg
			>
		</a>

		<button
			class="btn btn-primary tooltip flex-1 rounded-none border-none"
			data-tip="Search"
			aria-label="Search"
			on:click={openSearch}
		>
			<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="h-6 w-6"
				><path
					fill="currentColor"
					d="M9.5 3A6.5 6.5 0 0 1 16 9.5c0 1.61-.59 3.09-1.56 4.23l.27.27h.79l5 5l-1.5 1.5l-5-5v-.79l-.27-.27A6.516 6.516 0 0 1 9.5 16A6.5 6.5 0 0 1 3 9.5A6.5 6.5 0 0 1 9.5 3m0 2C7 5 5 7 5 9.5S7 14 9.5 14S14 12 14 9.5S12 5 9.5 5Z"
				/></svg
			>
		</button>
	</div>
</div>
