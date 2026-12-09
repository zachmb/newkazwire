<script lang="ts">
	import { config } from '$lib/config';

	export let name: string;
	export let developer: string;
	export let image: string;
	export let link: string;
	export let id: string = '';
</script>

<!-- box-rounded is a config-driven functional class kept so Tailwind emits it; the shell is a stock daisyUI card. -->
<a
	class="card w-[18rem] overflow-hidden border border-base-300 bg-base-100 shadow-md transition-transform duration-150 hover:scale-95"
	class:box-rounded={config.styling.contentBoxStyleType === 'rounded'}
	href={link}
	id={id}
	data-sveltekit-reload
>
	<figure>
		<img
			class="h-40 w-full object-cover"
			loading="lazy"
			src={image}
			alt={name}
		/>
	</figure>
	<div class="card-body p-2">
		<h2 class="card-title truncate text-base leading-tight">{name}</h2>
		<p class="truncate text-sm opacity-70">{developer}</p>
	</div>
</a>
