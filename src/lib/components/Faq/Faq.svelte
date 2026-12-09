<script lang="ts">
	import { config } from '$lib/config';
</script>

<div class="my-6">
	<h2 class="mb-4 text-3xl font-bold">Frequently Asked Questions</h2>
	<div class="flex flex-col gap-2">
		{#each config.faq as question}
			<div class="collapse collapse-arrow border border-base-300 bg-base-200">
				<input type="checkbox" />
				<div class="collapse-title text-xl font-medium">
					{question.question}
				</div>
				<div class="collapse-content">
					<p>{question.answer}</p>
				</div>
			</div>
		{/each}
	</div>
</div>
