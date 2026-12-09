<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<NcDialog
		:name="t('calendar', 'Create from this time range')"
		size="small"
		closeOnClickOutside
		@closing="emit('close')">
		<div class="calendar-creation-chooser">
			<NcButton variant="primary" @click="emit('calendar')">
				{{ t('calendar', 'Calendar event') }}
			</NcButton>
			<NcButton @click="emit('deck')">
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
	display: flex;
	flex-wrap: wrap;
	gap: calc(var(--default-grid-baseline) * 2);
	padding-block: var(--default-grid-baseline);
}
</style>
