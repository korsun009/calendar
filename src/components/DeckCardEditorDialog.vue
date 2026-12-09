<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<NcModal
		:labelId="dialogLabelId"
		:size="draft ? 'small' : 'large'"
		closeOnClickOutside
		@close="emit('close')">
		<div
			class="deck-card-editor-dialog"
			:class="{ 'deck-card-editor-dialog--ready': ready, 'deck-card-editor-dialog--draft': draft }"
			:style="draft ? { '--deck-draft-height': draftHeight + 'px' } : undefined">
			<span :id="dialogLabelId" class="hidden-visually">{{ dialogTitle }}</span>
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
						{{ cardId === null ? t('calendar', 'Open Deck') : t('calendar', 'Open card in Deck') }}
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
import { computed, onBeforeUnmount, onMounted, ref, useId, useTemplateRef } from 'vue'

const props = defineProps<{
	cardId: number | null
	selection?: { start: Date, end: Date, allDay: boolean }
}>()
const emit = defineEmits<{ close: [], changed: [] }>()

const dialogLabelId = useId()
const editorFrame = useTemplateRef<HTMLIFrameElement>('editorFrame')
const ready = ref(false)
const failed = ref(false)
const created = ref(false)
const draftHeight = ref(200)
const draft = computed(() => props.cardId === null && !created.value)
const dialogTitle = computed(() => draft.value ? t('calendar', 'Create Deck card') : t('calendar', 'Edit Deck card'))
const embedUrl = computed(() => {
	if (props.cardId !== null) {
		return generateUrl('/apps/deck/card/{id}/embed', { id: props.cardId })
	}
	const params = new URLSearchParams()
	if (props.selection) {
		params.set('startDate', props.selection.start.toISOString())
		params.set('dueDate', props.selection.end.toISOString())
		if (props.selection.allDay) {
			params.set('allDay', '1')
		}
	}
	return `${generateUrl('/apps/deck/card/create/embed')}?${params}`
})
const cardUrl = computed(() => props.cardId === null ? generateUrl('/apps/deck/') : generateUrl('/apps/deck/card/{id}', { id: props.cardId }))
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
	} else if (draft.value && event.data.type === 'deck:card-embed-size' && Number.isFinite(event.data.height)) {
		draftHeight.value = Math.max(100, Math.min(360, Math.ceil(event.data.height)))
	} else if (ready.value && event.data.type === 'deck:card-embed-close') {
		emit('close')
	} else if (ready.value && props.cardId === null && event.data.type === 'deck:card-embed-changed') {
		created.value = true
		emit('changed')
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

	&--draft {
		height: min(var(--deck-draft-height), 76dvh);
	}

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

// Deck's native header owns the visible close button after the iframe is ready.
:global(.modal-wrapper:has(.deck-card-editor-dialog--ready) .modal-container__close) {
	display: none;
}
</style>
