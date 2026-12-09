<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<NcModal :name="t('calendar', 'Edit Deck card')" size="large" @close="emit('close')">
		<div class="deck-card-editor-dialog">
			<iframe
				v-if="!failed"
				ref="editorFrame"
				class="deck-card-editor-dialog__frame"
				:class="{ 'deck-card-editor-dialog__frame--ready': ready }"
				:src="embedUrl"
				:title="t('calendar', 'Deck card editor')" />
			<div v-if="!ready" class="deck-card-editor-dialog__status" role="status">
				<template v-if="failed">
					<p>{{ t('calendar', 'Could not load the Deck card editor.') }}</p>
					<NcButton :href="cardUrl" target="_blank">
						{{ t('calendar', 'Open card in Deck') }}
					</NcButton>
				</template>
				<NcLoadingIcon v-else :size="32" :name="t('calendar', 'Loading Deck card editor')" />
			</div>
		</div>
	</NcModal>
</template>

<script setup lang="ts">
import { t } from '@nextcloud/l10n'
import { generateUrl } from '@nextcloud/router'
import { NcButton, NcLoadingIcon, NcModal } from '@nextcloud/vue'
import { computed, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'

const props = defineProps<{ cardId: number }>()
const emit = defineEmits<{ close: [] }>()

const editorFrame = useTemplateRef<HTMLIFrameElement>('editorFrame')
const ready = ref(false)
const failed = ref(false)
const embedUrl = computed(() => generateUrl('/apps/deck/card/{id}/embed', { id: props.cardId }))
const cardUrl = computed(() => generateUrl('/apps/deck/card/{id}', { id: props.cardId }))
let timeout: number | undefined

/**
 * Accept the handshake and close event only from the same-origin editor for this card.
 *
 * @param event Browser message from the frame
 */
function receiveMessage(event: MessageEvent) {
	if (event.origin !== window.location.origin || event.source !== editorFrame.value?.contentWindow || event.data?.cardId !== props.cardId) {
		return
	}
	if (event.data.type === 'deck:card-embed-ready') {
		window.clearTimeout(timeout)
		ready.value = true
	} else if (ready.value && event.data.type === 'deck:card-embed-close') {
		emit('close')
	}
}

onMounted(() => {
	window.addEventListener('message', receiveMessage)
	timeout = window.setTimeout(() => {
		failed.value = true
	}, 15000)
})

onBeforeUnmount(() => {
	window.removeEventListener('message', receiveMessage)
	window.clearTimeout(timeout)
})
</script>

<style lang="scss" scoped>
.deck-card-editor-dialog {
	position: relative;
	width: 100%;
	height: min(76dvh, 60rem);

	&__frame {
		display: block;
		width: 100%;
		height: 100%;
		visibility: hidden;
		border: 0;

		&--ready {
			visibility: visible;
		}
	}

	&__status {
		position: absolute;
		inset: 0;
		display: grid;
		justify-items: center;
		align-content: center;
		gap: calc(var(--default-grid-baseline) * 2);
	}
}
</style>
