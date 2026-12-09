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
	class="card image-full h-40 w-[18rem] shadow-md transition-transform duration-150 hover:scale-95"
	class:box-rounded={config.styling.contentBoxStyleType === 'rounded'}
	href={link}
	id={id}
	data-sveltekit-reload
>
	<figure>
		<img
			class="h-full w-full object-cover opacity-50"
			loading="lazy"
			src={image}
			alt={name}
		/>
	</figure>
	<div class="card-body justify-end p-2">
		<h2 class="card-title text-xl text-white">{name}</h2>
		<p class="text-md text-white">{developer}</p>
	</div>
</a>
