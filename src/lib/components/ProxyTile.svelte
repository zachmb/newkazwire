<script lang="ts">
	import Icon from '@iconify/svelte';
	import Cloak from '$lib/components/Cloak.svelte';
</script>

<a
	href="/study"
	class="card h-full w-full bg-base-200 transition-colors hover:bg-base-300"
	aria-label="Open the private browser"
>
	<div class="card-body items-center justify-center gap-2 text-center">
		<Icon icon="lucide:shield" class="h-12 w-12 stroke-2" />
		<span class="card-title text-xl uppercase tracking-wider"><Cloak text="Study" /></span>
	</div>
</a>
