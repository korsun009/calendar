<!--
  - SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<div class="deck-card-popover" tabindex="-1" @keydown.esc="$emit('close')">
		<div class="deck-card-popover__top-actions">
			<NcActions>
				<NcActionButton @click="$emit('close')">
					<template #icon>
						<CloseIcon :size="20" />
					</template>
					{{ t('calendar', 'Close') }}
				</NcActionButton>
			</NcActions>
		</div>

		<div class="deck-card-popover__header">
			<CalendarPickerHeader
				:value="boardAsCalendar"
				:calendars="[boardAsCalendar]"
				:isReadOnly="true"
				:isViewedByAttendee="false" />
			<PropertyTitle :value="card.title" :isReadOnly="true" />
		</div>

		<div class="deck-card-popover__content">
			<div v-if="schedule" class="deck-card-popover__row">
				<span
					class="deck-card-popover__schedule"
					:data-state="schedule.state"
					:title="schedule.tooltip"
					role="img"
					:aria-label="schedule.tooltip">
					<component :is="schedule.icon" :size="16" decorative />
					<span class="deck-card-popover__schedule-label">{{ schedule.label }}</span>
				</span>
			</div>

			<div v-if="labels.length" class="deck-card-popover__row">
				<TagIcon :size="20" :name="t('calendar', 'Labels')" />
				<ul class="deck-card-popover__labels">
					<li
						v-for="label in labels"
						:key="label.title"
						class="deck-card-popover__label"
						:style="label.style">
						{{ label.title }}
					</li>
				</ul>
			</div>

			<div v-if="assignees.length" class="deck-card-popover__row">
				<AccountMultipleIcon :size="20" :name="t('calendar', 'Assigned to')" />
				<ul class="deck-card-popover__assignees">
					<li v-for="assignee in assignees" :key="assignee.uid">
						<NcAvatar
							:user="assignee.uid"
							:displayName="assignee.displayname"
							hideStatus
							:size="24" />
					</li>
				</ul>
			</div>

			<div v-if="card.description" class="deck-card-popover__row">
				<TextBoxIcon :size="20" :name="t('calendar', 'Description')" />
				<NcRichText
					class="deck-card-popover__description"
					:text="card.description"
					:useMarkdown="true"
					:useExtendedMarkdown="true" />
			</div>
		</div>

		<div class="deck-card-popover__footer">
			<NcButton :href="boardUrl">
				{{ t('calendar', 'Show board') }}
			</NcButton>
			<NcButton v-if="!archived" @click="$emit('edit', card.id)">
				<template #icon>
					<EditIcon :size="20" />
				</template>
				{{ t('calendar', 'Edit') }}
			</NcButton>
		</div>
	</div>
</template>

<script>
import { formatRelativeTime, getCanonicalLocale, t } from '@nextcloud/l10n'
import { generateUrl } from '@nextcloud/router'
import { NcActionButton, NcActions, NcAvatar, NcButton, NcRichText } from '@nextcloud/vue'
import { computed, onMounted, onUnmounted, ref } from 'vue'
import AccountMultipleIcon from 'vue-material-design-icons/AccountMultipleOutline.vue'
import CalendarRangeIcon from 'vue-material-design-icons/CalendarRangeOutline.vue'
import CalendarStartIcon from 'vue-material-design-icons/CalendarStartOutline.vue'
import CheckCircleIcon from 'vue-material-design-icons/CheckCircle.vue'
import ClockIcon from 'vue-material-design-icons/Clock.vue'
import ClockOutlineIcon from 'vue-material-design-icons/ClockOutline.vue'
import CloseIcon from 'vue-material-design-icons/Close.vue'
import EditIcon from 'vue-material-design-icons/PencilOutline.vue'
import TagIcon from 'vue-material-design-icons/TagOutline.vue'
import TextBoxIcon from 'vue-material-design-icons/TextBoxOutline.vue'
import CalendarPickerHeader from '@/components/Editor/CalendarPickerHeader.vue'
import PropertyTitle from '@/components/Editor/Properties/PropertyTitle.vue'
import { generateTextColorForRGB } from '@/utils/color.js'
import { formatDeckCardDuration, getDeckCardPeriod, isDeckBoundaryDateOnly, nearCardCountdown } from '@/utils/deckSchedule.ts'

const dayMillis = 24 * 60 * 60 * 1000

export default {
	name: 'DeckCardPopover',

	components: {
		AccountMultipleIcon,
		CalendarPickerHeader,
		CloseIcon,
		EditIcon,
		NcActionButton,
		NcActions,
		NcAvatar,
		NcButton,
		NcRichText,
		PropertyTitle,
		TagIcon,
		TextBoxIcon,
	},

	props: {
		archived: Boolean,
		/**
		 * The rich object of a resolved deck-card reference
		 */
		deckCard: {
			type: Object,
			required: true,
		},
	},

	emits: ['close', 'edit'],

	setup(props) {
		const locale = getCanonicalLocale()
		const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium' })
		const dateTimeFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
		const timeFormat = new Intl.DateTimeFormat(locale, { timeStyle: 'short' })
		const secondsFormat = new Intl.RelativeTimeFormat(locale, { numeric: 'auto', style: 'short' })
		const now = ref(Date.now())
		let timer
		onMounted(() => {
			timer = window.setInterval(() => {
				now.value = Date.now()
			}, 5_000)
		})
		onUnmounted(() => window.clearInterval(timer))

		const schedule = computed(() => {
			const { start, due, target, boundary } = getDeckCardPeriod(props.deckCard.card, now.value)
			if (!target) {
				return null
			}

			const hasRange = Boolean(start && due)
			const remaining = target.getTime() - now.value
			const precise = boundary === 'done' ? null : nearCardCountdown(remaining, locale)
			let relative = formatRelativeTime(target)
			if (precise) {
				relative = remaining > 0
					? t('calendar', 'in {duration}', { duration: precise })
					: t('calendar', '{duration} ago', { duration: precise })
			} else if (boundary !== 'done' && Math.abs(remaining) < 60_000) {
				relative = secondsFormat.format(Math.trunc(remaining / 1000), 'second')
			}
			const countdown = boundary === 'start'
				? t('calendar', 'Starts {relative}', { relative })
				: t('calendar', 'Due {relative}', { relative })
			const isOverdue = boundary === 'due' && remaining < 0
			const dueSoon = boundary === 'due' && remaining >= 0 && remaining < dayMillis
			let icon = ClockOutlineIcon
			let state = ''
			if (hasRange) {
				icon = CalendarRangeIcon
			} else if (boundary === 'start') {
				icon = CalendarStartIcon
			} else if (isOverdue) {
				icon = ClockIcon
			}
			if (boundary === 'done') {
				icon = CheckCircleIcon
				state = 'done'
			} else if (boundary === 'start' && remaining > 0) {
				state = remaining < dayMillis ? 'start-soon' : 'start'
			} else if (isOverdue) {
				state = 'overdue'
			} else if (dueSoon) {
				state = 'soon'
			}

			const startDateOnly = start && isDeckBoundaryDateOnly(start, 'start')
			const dueDateOnly = due && isDeckBoundaryDateOnly(due, 'due')
			const startFormat = startDateOnly ? dateFormat : dateTimeFormat
			const dueFormat = dueDateOnly ? dateFormat : dateTimeFormat
			const dates = []
			if (start && due) {
				if (startDateOnly && dueDateOnly && start <= due) {
					dates.push(dateFormat.formatRange(start, due))
				} else {
					const endFormat = !dueDateOnly && start.toDateString() === due.toDateString() ? timeFormat : dueFormat
					dates.push(`${startFormat.format(start)} – ${endFormat.format(due)}`)
				}
				if (!startDateOnly && !dueDateOnly) {
					const duration = formatDeckCardDuration(start, due, locale)
					if (duration) {
						dates.push(t('calendar', 'Duration {duration}', { duration }))
					}
				}
			} else if (start) {
				dates.push(t('calendar', 'Start date {date}', { date: startFormat.format(start) }))
			} else if (due) {
				dates.push(t('calendar', 'Due date {date}', { date: dueFormat.format(due) }))
			}

			dates.push(boundary === 'done'
				? t('calendar', 'Completed at {date}', { date: dateTimeFormat.format(target) })
				: countdown)
			return {
				icon,
				label: boundary !== 'done' && (hasRange || boundary === 'start') ? countdown : relative,
				state,
				tooltip: dates.join(' · '),
			}
		})

		return { schedule }
	},

	computed: {
		card() {
			return this.deckCard.card
		},

		board() {
			return this.deckCard.board
		},

		boardAsCalendar() {
			return {
				displayName: this.board.title,
				color: `#${this.board.color}`,
			}
		},

		labels() {
			return (this.card.labels ?? []).map((label) => {
				const [red, green, blue] = label.color.match(/../g).map((part) => parseInt(part, 16))
				return {
					title: label.title,
					style: {
						backgroundColor: `#${label.color}`,
						color: generateTextColorForRGB({ red, green, blue }),
					},
				}
			})
		},

		assignees() {
			return (this.card.assignedUsers ?? []).map(({ participant }) => participant)
		},

		boardUrl() {
			return generateUrl('/apps/deck/board/{boardId}', { boardId: this.board.id })
		},
	},

	methods: {
		t,
	},
}
</script>

<style lang="scss" scoped>
.deck-card-popover {
	position: relative;
	display: flex;
	flex-direction: column;
	min-height: 0;
	width: min(calc(var(--default-grid-baseline) * 120), calc(100vw - var(--default-grid-baseline) * 4));
	max-height: calc(100vh - var(--header-height) - var(--default-grid-baseline) * 8);
	box-sizing: border-box;
	padding-inline: calc(var(--default-grid-baseline) * 4) calc(var(--default-grid-baseline) * 2);
	padding-block: calc(var(--default-grid-baseline) * 2);

	&:focus {
		outline: none;
	}

	&__top-actions {
		position: absolute;
		top: var(--default-grid-baseline);
		inset-inline-end: var(--default-grid-baseline);
		z-index: 1;

		:deep(.button-vue--tertiary) {
			color: var(--color-text-maxcontrast);
		}
	}

	&__header {
		flex-shrink: 0;
		padding-inline-end: calc(var(--default-grid-baseline) * 4);
		padding-bottom: calc(var(--default-grid-baseline) * 2);

		:deep(.calendar-picker-header) {
			margin-inline-start: 0;
			margin-bottom: calc(var(--default-grid-baseline) * 2);

			&::after {
				content: '';
				flex: 0 0 calc(var(--default-grid-baseline) * 11);
			}
		}
	}

	&__content {
		display: flex;
		flex: 1;
		flex-direction: column;
		gap: calc(var(--default-grid-baseline) * 4);
		padding-inline-end: calc(var(--default-grid-baseline) * 4);
		overflow-y: auto;
		min-height: 0;
	}

	&__row {
		display: flex;
		align-items: flex-start;
		gap: calc(var(--default-grid-baseline) * 4);
		overflow-wrap: anywhere;

		// Center the icon on the first line of text
		> .material-design-icon {
			flex-shrink: 0;
			align-self: flex-start;
			align-items: center;
			height: calc(var(--default-font-size) * var(--default-line-height));
		}
	}

	&__schedule {
		display: inline-flex;
		align-items: center;
		gap: var(--default-grid-baseline);
		max-inline-size: 100%;
		min-inline-size: 0;
		padding-inline: calc(var(--default-grid-baseline) * 2);
		border-radius: var(--border-radius-pill);
		background-color: var(--color-background-dark);
		font-size: var(--font-size-small);
		line-height: calc(var(--default-grid-baseline) * 6);

		&[data-state="overdue"] {
			color: var(--color-element-error, var(--color-error-text));
			background-color: rgba(var(--color-error-rgb), 0.18);
		}

		&[data-state="soon"] {
			color: var(--color-element-warning, var(--color-warning-text));
			background-color: rgba(var(--color-warning-rgb), 0.18);
		}

		&[data-state="start"] {
			box-shadow: inset 0 0 0 1px var(--color-border-maxcontrast);
		}

		&[data-state="start-soon"] {
			color: var(--color-element-warning, var(--color-warning-text));
			box-shadow: inset 0 0 0 1px currentColor;
		}

		&[data-state="done"] {
			color: var(--color-element-success, var(--color-success-text));
			background-color: rgba(var(--color-success-rgb), 0.18);
		}
	}

	&__schedule-label {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	&__labels,
	&__assignees {
		display: flex;
		flex-wrap: wrap;
		gap: var(--default-grid-baseline);
	}

	&__label {
		padding: 0 calc(var(--default-grid-baseline) * 2);
		border-radius: var(--border-radius-pill);
		font-size: var(--font-size-small);
		line-height: calc(var(--default-grid-baseline) * 6);
	}

	&__description {
		min-width: 0;
	}

	&__footer {
		display: flex;
		flex-shrink: 0;
		justify-content: end;
		gap: var(--default-grid-baseline);
		padding-top: calc(var(--default-grid-baseline) * 2);
	}
}
</style>
