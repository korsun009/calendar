<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<NcDialog
		class="calendar-creation-chooser"
		:name="t('calendar', 'Create from this time range')"
		size="small"
		closeOnClickOutside
		@closing="emit('close')">
		<div class="calendar-creation-chooser__choices">
			<NcButton class="calendar-creation-chooser__choice" variant="primary" @click="emit('calendar')">
				{{ t('calendar', 'Calendar event') }}
			</NcButton>
			<NcButton class="calendar-creation-chooser__choice" @click="emit('deck')">
				{{ t('calendar', 'Deck card') }}
			</NcButton>
		</div>
	</NcDialog>
</template>

<script setup lang="ts">
import { t } from '@nextcloud/l10n'
import { NcButton, NcDialog } from '@nextcloud/vue'

const emit = defineEmits<{ calendar: [], deck: [], close: [] }>()
</script>

<style lang="scss" scoped>
.calendar-creation-chooser {
	// NcDialog's default container and scroll padding are asymmetric.
	:deep(.modal-wrapper.modal-wrapper--small .modal-container) {
		box-sizing: border-box;
		inline-size: min(calc(var(--default-grid-baseline) * 90), 90vw);
		block-size: auto;
		max-block-size: min(90%, calc(100% - 2 * var(--header-height) - 2 * var(--body-container-margin)));
		position: relative;
		inset-block-start: auto;
		border-radius: var(--border-radius-container);
		padding: calc(var(--default-grid-baseline) * 3);
	}

	:deep(.modal-container__close) {
		inset-block-start: calc(var(--default-grid-baseline) * 3);
		inset-inline-end: calc(var(--default-grid-baseline) * 3);
	}

	:deep(.dialog__name) {
		display: flex;
		align-items: center;
		padding-inline: calc(var(--default-grid-baseline) * 2) var(--default-clickable-area);
		margin: 0;
		text-align: start;
		font-size: var(--font-size-large);
		line-height: var(--default-line-height);
		overflow-wrap: anywhere;
	}

	:deep(.dialog__content) {
		padding: 0;
	}

	&__choices {
		display: grid;
		grid-template-columns: repeat(auto-fit, minmax(min(100%, calc(var(--default-grid-baseline) * 30)), 1fr));
		gap: calc(var(--default-grid-baseline) * 3);
		padding: calc(var(--default-grid-baseline) * 2);
	}

	&__choice {
		inline-size: 100%;
		min-inline-size: 0;

		// A choice must remain legible on a narrow screen or in longer translations.
		:deep(.button-vue__text) {
			white-space: normal;
			overflow-wrap: anywhere;
		}
	}
}
</style>
