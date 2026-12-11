<!--
  - SPDX-FileCopyrightText: 2020 Nextcloud GmbH and Nextcloud contributors
  - SPDX-License-Identifier: AGPL-3.0-or-later
-->

<template>
	<FullCalendar
		ref="fullCalendar"
		:class="isWidget ? 'fullcalendar-widget' : ''"
		:options="options" />
	<Teleport v-if="reference" to="body">
		<NcPopover
			class="reference-popover"
			:style="reference.anchor"
			popoverBaseClass="reference-popover__popper"
			:noFocusTrap="true"
			:autoBoundaryMaxSize="true"
			placement="bottom"
			:shown="true"
			:triggers="[]"
			popupRole="dialog"
			@applyShow="focusReferencePopover"
			@update:shown="setReferencePopoverShown">
			<template #trigger="{ attrs }">
				<span class="reference-popover__anchor" v-bind="attrs" />
			</template>
			<DeckCardPopover
				ref="deckCardPopover"
				:deckCard="reference.data.richObject"
				:archived="reference.deckArchived"
				@close="closeReference"
				@edit="openDeckEditor" />
		</NcPopover>
	</Teleport>
	<CalendarCreationChooser
		v-if="creationSelection"
		@calendar="createCalendarEvent"
		@deck="createDeckCard"
		@close="clearCreationSelection" />
	<DeckCardEditorDialog
		v-if="deckEditor"
		:cardId="deckEditor.cardId"
		:selection="deckEditor.selection"
		@changed="refreshDeckCalendars"
		@close="closeDeckEditor" />
</template>

<script>

import dayGridPlugin from '@fullcalendar/daygrid'
import interactionPlugin from '@fullcalendar/interaction'
import listPlugin from '@fullcalendar/list'
import multiMonthPlugin from '@fullcalendar/multimonth'
import timeGridPlugin from '@fullcalendar/timegrid'
// Import FullCalendar itself
import FullCalendar from '@fullcalendar/vue3'
import { isAxiosError } from '@nextcloud/axios'
import { DateTimeValue } from '@nextcloud/calendar-js'
import { showError } from '@nextcloud/dialogs'
import { emit } from '@nextcloud/event-bus'
import { translate as t } from '@nextcloud/l10n'
import { NcPopover } from '@nextcloud/vue'
// Import other dependencies
import debounce from 'debounce'
import { mapState, mapStores } from 'pinia'
import { isNavigationFailure, NavigationFailureType } from 'vue-router'
// Import event sources
import CalendarCreationChooser from '@/components/CalendarCreationChooser.vue'
import DeckCardEditorDialog from '@/components/DeckCardEditorDialog.vue'
import DeckCardPopover from '@/components/DeckCardPopover.vue'
import eventSource from '@/fullcalendar/eventSources/eventSource.js'
// Import interaction handlers
import eventAllow from '@/fullcalendar/interaction/eventAllow.js'
import eventClick from '@/fullcalendar/interaction/eventClick.js'
import eventDrop from '@/fullcalendar/interaction/eventDrop.js'
import eventResize from '@/fullcalendar/interaction/eventResize.js'
import navLinkDayClick from '@/fullcalendar/interaction/navLinkDayClick.js'
import navLinkWeekClick from '@/fullcalendar/interaction/navLinkWeekClick.js'
import select from '@/fullcalendar/interaction/select.js'
// Import localization plugins
import { getDateFormattingConfig } from '@/fullcalendar/localization/dateFormattingConfig.js'
import { getFullCalendarLocale } from '@/fullcalendar/localization/localeProvider.js'
import momentPlugin from '@/fullcalendar/localization/momentPlugin.js'
// Import rendering handlers
import dayCellDidMount from '@/fullcalendar/rendering/dayCellDidMount.js'
import dayHeaderDidMount from '@/fullcalendar/rendering/dayHeaderDidMount.js'
import eventDidMount from '@/fullcalendar/rendering/eventDidMount.js'
import {
	allDayFirst,
	allDayOrder,
	partDayOrder,
} from '@/fullcalendar/rendering/eventOrder.js'
import noEventsDidMount from '@/fullcalendar/rendering/noEventsDidMount.js'
// Import timezone plugins
import VTimezoneNamedTimezone from '@/fullcalendar/timezones/vtimezoneNamedTimezoneImpl.js'
import { fetchEditableDeckBoards, setDeckCardCompleted, setDeckCardSchedule } from '@/services/deckService.ts'
import { resolveReference } from '@/services/referenceService.ts'
import useCalendarObjectsStore from '@/store/calendarObjects.js'
import useCalendarsStore from '@/store/calendars.js'
import useFetchedTimeRangesStore from '@/store/fetchedTimeRanges.js'
import useSettingsStore from '@/store/settings.js'
import useWidgetStore from '@/store/widget.js'
import { isDeckCalendar } from '@/utils/calendar.ts'
import { getAllObjectsInTimeRange } from '@/utils/calendarObject.js'
import { getYYYYMMDDFromFirstdayParam } from '@/utils/date.js'
import { getDeckSchedule } from '@/utils/deckSchedule.ts'
import logger from '@/utils/logger.js'

export default {
	name: 'CalendarGrid',
	components: {
		FullCalendar,
		CalendarCreationChooser,
		DeckCardEditorDialog,
		DeckCardPopover,
		NcPopover,
	},

	props: {
		isWidget: {
			type: Boolean,
			default: false,
		},

		url: {
			type: String,
			required: false,
		},

		/**
		 * Whether or not the user is authenticated
		 */
		isAuthenticatedUser: {
			type: Boolean,
			required: true,
		},
	},

	data() {
		return {
			reference: null,
			referenceRequest: 0,
			deckEditor: null,
			creationSelection: null,
			editableDeckBoards: null,
			pendingDeckCards: new Set(),
			updateTodayJob: null,
			updateTodayJobPreviousDate: null,
		}
	},

	computed: {
		...mapStores(
			useCalendarsStore,
			useSettingsStore,
			useCalendarObjectsStore,
			useFetchedTimeRangesStore,
		),

		...mapState(useSettingsStore, {
			timezoneId: 'getResolvedTimezone',
		}),

		...mapState(useSettingsStore, [
			'eventLimit',
			'showWeekends',
			'showWeekNumbers',
			'slotDuration',
			'searchQuery',
		]),

		...mapState(useCalendarObjectsStore, ['modificationCount']),
		...mapState(useWidgetStore, [
			'widgetView',
			'widgetDate',
		]),

		options() {
			return {
				// Initialization:
				initialDate: getYYYYMMDDFromFirstdayParam(this.$route?.params?.firstDay ?? 'now'),
				initialView: this.$route?.params.view ?? 'dayGridMonth',
				// Data
				eventSources: this.eventSources,
				// Plugins
				plugins: this.plugins,
				// Interaction
				editable: this.isEditable,
				selectable: this.isAuthenticatedUser && !this.hasGridPopover,
				dateClick: this.dismissGridPopover,
				eventAllow: this.allowEventChange,
				eventClick: eventClick(
					this.$router,
					this.$route,
					window,
					this.isWidget,
					this.$refs,
					this.isAuthenticatedUser && !this.isWidget ? this.showReference : undefined,
				),

				eventDrop: this.isWidget ? false : this.handleEventDrop,
				eventResize: this.isWidget ? false : this.handleEventResize,
				eventResizableFromStart: true,
				navLinkDayClick: this.isWidget ? false : navLinkDayClick(this.$router, this.$route),
				navLinkWeekClick: this.isWidget ? false : navLinkWeekClick(this.$router, this.$route),
				select: this.isWidget ? false : this.handleSelection,
				navLinks: true,
				selectLongPressDelay: 500,
				// Localization
				...getDateFormattingConfig(),
				...getFullCalendarLocale(),
				// Rendering
				dayCellDidMount,
				dayHeaderDidMount,
				eventDidMount: this.renderEvent,
				noEventsDidMount,
				eventOrder: [allDayFirst, allDayOrder, partDayOrder],
				forceEventDuration: false,
				headerToolbar: false,
				height: '100%',
				slotDuration: this.slotDuration,
				expandRows: true,
				weekNumbers: this.showWeekNumbers,
				weekends: this.showWeekends,
				dayMaxEventRows: this.eventLimit,
				selectMirror: true,
				lazyFetching: false,
				nowIndicator: true,
				progressiveEventRendering: true,
				unselectAuto: false,
				// Timezones:
				timeZone: this.timezoneId,
				// Disable jumping in week view and day view when clicking on any event using the simple editor
				scrollTimeReset: false,
				// There is a custom resize observer
				handleWindowResize: false,
				// Dropping Tasks
				droppable: true,
				eventReceive: this.handleEventReceive,
				eventShortHeight: 38,
				loading: this.scrollViewToToday,
			}
		},

		eventSources() {
			if (this.isWidget) {
				const calendar = this.calendarsStore.getCalendarByUrl(this.url)
				if (!calendar) {
					return []
				}
				return [calendar].map(eventSource())
			}
			return this.calendarsStore.enabledCalendars.map(eventSource(this.isAuthenticatedUser ? this.canEditDeckBoard : undefined))
		},

		/**
		 * FullCalendar Plugins
		 *
		 * @return {(PluginDef)[]}
		 */
		plugins() {
			return [
				momentPlugin,
				VTimezoneNamedTimezone,
				dayGridPlugin,
				interactionPlugin,
				listPlugin,
				timeGridPlugin,
				multiMonthPlugin,
			]
		},

		isEditable() {
			// We do not allow drag and drop when the editor is open.
			return this.isAuthenticatedUser
				&& this.$route?.name !== 'EditPopoverView'
				&& this.$route?.name !== 'EditFullView'
		},

		hasNativePopover() {
			return !this.isWidget && String(this.$route?.name ?? '').endsWith('PopoverView')
		},

		hasGridPopover() {
			return this.hasNativePopover || !!(this.reference || this.creationSelection || this.deckEditor)
		},
	},

	watch: {
		widgetView(newView) {
			const calendarApi = this.$refs.fullCalendar.getApi()
			calendarApi.changeView(newView)
		},

		widgetDate(newDate) {
			const calendarApi = this.$refs.fullCalendar.getApi()
			calendarApi.gotoDate(getYYYYMMDDFromFirstdayParam(newDate))
		},

		modificationCount: debounce(function() {
			const calendarApi = this.$refs.fullCalendar.getApi()
			calendarApi.refetchEvents()
		}, 50),

		searchQuery: debounce(function() {
			const calendarApi = this.$refs.fullCalendar.getApi()
			calendarApi.refetchEvents()
		}, 300),
	},

	/**
	 * FullCalendar 5 is using calculated px values for the width
	 * of its views.
	 * Hence a simple `width: 100%` won't assure that the calendar-grid
	 * is always using the full available width.
	 *
	 * Toggling the AppNavigation or AppFull will change the amount
	 * of available space, but it will not be covered by the window
	 * resize event, because the actual window size did not change.
	 *
	 * To make sure, that the calendar-grid is always using all space,
	 * we have to register a resize-observer here, that will automatically
	 * update the fullCalendar size, when the available space changes.
	 */
	mounted() {
		if (window.ResizeObserver) {
			const resizeObserver = new ResizeObserver(debounce(() => {
				this.$refs.fullCalendar
					.getApi()
					.updateSize()
			}, 100))

			resizeObserver.observe(this.$refs.fullCalendar.$el)
		}
	},

	async created() {
		this.updateTodayJob = setInterval(() => {
			const newDate = getYYYYMMDDFromFirstdayParam('now')

			if (this.updateTodayJobPreviousDate === null) {
				this.updateTodayJobPreviousDate = newDate
				return
			}

			if (this.updateTodayJobPreviousDate !== newDate) {
				this.updateTodayJobPreviousDate = newDate

				const calendarApi = this.$refs.fullCalendar.getApi()
				calendarApi.render()
			}
		}, 1000)

		/**
		 * This view is not used as a router view,
		 * hence we can't use beforeRouteUpdate directly.
		 */
		if (!this.isWidget) {
			this.$router.beforeEach((to, from, next) => {
				if (to.params.firstDay !== from.params.firstDay) {
					const calendarApi = this.$refs.fullCalendar.getApi()
					calendarApi.gotoDate(getYYYYMMDDFromFirstdayParam(to.params.firstDay))
				}
				if (to.params.view !== from.params.view) {
					const calendarApi = this.$refs.fullCalendar.getApi()
					calendarApi.changeView(to.params.view)
					this.saveNewView(to.params.view)
				}

				if ((from.name === 'NewPopoverView' || from.name === 'NewFullView')
					&& to.name !== 'NewPopoverView'
					&& to.name !== 'NewFullView') {
					const calendarApi = this.$refs.fullCalendar.getApi()
					calendarApi.unselect()
				}

				next()
			})

			// Navigating to the current route skips beforeEach but still triggers afterEach
			this.$router.afterEach((to, from, failure) => {
				if (isNavigationFailure(failure, NavigationFailureType.duplicated) && to.params.firstDay === 'now') {
					this.scrollViewToToday(false)
				}
			})

			// Trigger the select event programmatically on initial page load to show the new event
			// in the grid. Wait for the next tick because the ref isn't available right away.
			await this.$nextTick()
			if (['NewPopoverView', 'NewFullView'].includes(this.$route.name)) {
				const start = new Date(parseInt(this.$route.params.dtstart) * 1000)
				const end = new Date(parseInt(this.$route.params.dtend) * 1000)
				if (!isNaN(start.getTime()) && !isNaN(end.getTime())) {
					const calendarApi = this.$refs.fullCalendar.getApi()
					calendarApi.select({
						start,
						end,
						allDay: this.$route.params.allDay === '1',
					})
				}
			}
		}
	},

	methods: {
		dismissGridPopover() {
			if (this.reference) {
				this.closeReference()
			} else if (this.hasNativePopover) {
				emit('calendar:dismiss-event-popover')
			}
		},

		handleSelection(info) {
			if (info.jsEvent && this.$route.name === 'CalendarView' && this.settingsStore.deckEnabled && this.settingsStore.chooseCreationType) {
				const { start, end, allDay } = info
				this.creationSelection = { start, end, allDay }
				return
			}
			select(this.$router, this.$route, window)(info)
		},

		clearCreationSelection() {
			this.creationSelection = null
			this.$refs.fullCalendar.getApi().unselect()
		},

		createCalendarEvent() {
			const selection = this.creationSelection
			this.creationSelection = null
			select(this.$router, this.$route, window)(selection)
		},

		createDeckCard() {
			this.deckEditor = { cardId: null, selection: this.creationSelection }
			this.clearCreationSelection()
		},

		allowEventChange(dropInfo, draggedEvent) {
			if (!draggedEvent.extendedProps.deckCardId) {
				return eventAllow(dropInfo, draggedEvent)
			}
			return this.isEditable && !this.hasGridPopover && draggedEvent.extendedProps.deckEditable
				&& !this.pendingDeckCards.has(draggedEvent.extendedProps.deckCardId)
				&& dropInfo.allDay === draggedEvent.allDay
		},

		handleEventDrop(info) {
			if (info.event.extendedProps.deckCardId) {
				return this.updateDeckCardSchedule(info, false)
			}
			return eventDrop(this.$refs.fullCalendar.getApi())(info)
		},

		handleEventResize(info) {
			if (info.event.extendedProps.deckCardId) {
				return this.updateDeckCardSchedule(info, true)
			}
			return eventResize()(info)
		},

		renderEvent(arg) {
			eventDidMount({
				...arg,
				deckCardActions: this.isAuthenticatedUser && !this.isWidget && !arg.isMirror
					? { canEdit: this.canEditDeckBoard, setCompleted: this.updateDeckCardCompletion }
					: undefined,
			})
		},

		async canEditDeckBoard(boardId) {
			this.editableDeckBoards ??= fetchEditableDeckBoards()
			try {
				return (await this.editableDeckBoards).has(boardId)
			} catch (error) {
				this.editableDeckBoards = null
				logger.warn('Unable to load Deck permissions', { status: isAxiosError(error) ? error.response?.status : undefined })
				return false
			}
		},

		updateDeckCardCompletion(event, completed) {
			return this.changeDeckCard(event, (cardId) => setDeckCardCompleted(cardId, completed), t('calendar', 'Could not change the Deck card status.'))
		},

		async updateDeckCardSchedule({ event, oldEvent, revert }, resize) {
			const schedule = getDeckSchedule(event, oldEvent, resize, this.settingsStore.getResolvedTimezoneObject)
			const saved = await this.changeDeckCard(event, (cardId) => setDeckCardSchedule(cardId, schedule), t('calendar', 'Could not reschedule this Deck card.'))
			if (!saved) {
				revert()
			}
		},

		async changeDeckCard(event, persist, errorText) {
			const { calendarId, deckBoardId, deckCardId, deckArchived } = event.extendedProps
			if (deckArchived || this.pendingDeckCards.has(deckCardId)) {
				return false
			}
			this.pendingDeckCards.add(deckCardId)
			try {
				if (!await this.canEditDeckBoard(deckBoardId)) {
					showError(t('calendar', 'You do not have permission to change this Deck card.'))
					return false
				}
				await persist(deckCardId)
				this.refreshDeckCalendar(calendarId)
				return true
			} catch (error) {
				const status = isAxiosError(error) ? error.response?.status : undefined
				if (status === 403 || status === 404) {
					this.editableDeckBoards = null
				}
				showError(status === 403
					? t('calendar', 'You do not have permission to change this Deck card.')
					: errorText)
				this.refreshDeckCalendar(calendarId)
				return false
			} finally {
				this.pendingDeckCards.delete(deckCardId)
			}
		},

		refreshDeckCalendar(calendarId) {
			const calendar = this.calendarsStore.getCalendarById(calendarId)
			if (calendar) {
				this.calendarsStore.syncCalendar({ calendar })
			}
		},

		refreshDeckCalendars() {
			for (const calendar of this.calendarsStore.calendars) {
				if (isDeckCalendar(calendar)) {
					this.calendarsStore.syncCalendar({ calendar })
				}
			}
		},

		openDeckEditor(cardId) {
			const { calendarId, returnFocusElement } = this.reference
			this.deckEditor = { cardId, calendarId, returnFocusElement }
			this.reference = null
		},

		async closeDeckEditor() {
			if (!this.deckEditor) {
				return
			}
			const { cardId, calendarId, returnFocusElement } = this.deckEditor
			this.deckEditor = null
			await this.$nextTick()
			returnFocusElement?.focus()
			if (cardId === null) {
				this.refreshDeckCalendars()
			} else {
				this.refreshDeckCalendar(calendarId)
			}
		},

		/**
		 * Resolve a reference and show it beside the visible part of the clicked event.
		 *
		 * @param {object} data The destructuring object
		 * @param {string} data.url The link to resolve
		 * @param {HTMLElement} data.el The clicked element
		 * @param {string} data.calendarId The source calendar ID
		 * @param {boolean} [data.deckArchived] Whether the card is archived
		 * @param {{x: number, y: number}|null} [data.pointer] Click position in the viewport
		 * @return {Promise<boolean>} Whether the popover is shown
		 */
		async showReference({ url, el, calendarId, deckArchived, pointer }) {
			const request = ++this.referenceRequest
			this.reference = null
			const data = await resolveReference(url)
			if (data?.richObjectType !== 'deck-card' || request !== this.referenceRequest) {
				return false
			}

			const event = el.getBoundingClientRect()
			const scroller = el.closest('.fc-scroller')?.getBoundingClientRect()
			const visibleTop = Math.max(event.top, scroller?.top ?? 0)
			const visibleBottom = Math.min(event.bottom, scroller?.bottom ?? window.innerHeight)
			const x = pointer?.x ?? event.left + event.width / 2
			const y = pointer?.y ?? (visibleTop + visibleBottom) / 2
			this.reference = {
				anchor: {
					left: `${Math.max(0, Math.min(x, window.innerWidth - 1))}px`,
					top: `${Math.max(0, Math.min(y, window.innerHeight - 1))}px`,
				},

				returnFocusElement: el,
				calendarId,
				deckArchived,
				data,
			}
			return true
		},

		setReferencePopoverShown(shown) {
			if (!shown) {
				this.reference = null
			}
		},

		/**
		 * Move focus into the reference popover once it is visible.
		 */
		focusReferencePopover() {
			requestAnimationFrame(() => this.$refs.deckCardPopover?.$el.focus())
		},

		/**
		 * Close the reference popover and return focus to the clicked event.
		 */
		closeReference() {
			this.reference?.returnFocusElement.focus()
			this.reference = null
		},

		/**
		 * Scroll the month or list view to today when loading the calendar,
		 * so people can directly see today's date and events.
		 *
		 * @param {boolean} isLoading Whether the calendar is still loading
		 */
		scrollViewToToday(isLoading) {
			if (isLoading) {
				return
			}
			const calendarApi = this.$refs.fullCalendar.getApi()
			if (calendarApi.view.type !== 'dayGridMonth' && calendarApi.view.type !== 'listMonth') {
				return
			}
			this.$nextTick(() => {
				const todayEl = this.$refs.fullCalendar.$el.querySelector('.fc-day-today')
				if (calendarApi.view.type === 'dayGridMonth') {
					if (todayEl) {
						todayEl.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
					}
				}
				if (calendarApi.view.type === 'listMonth') {
					if (todayEl) {
						todayEl.scrollIntoView({ block: 'start', behavior: 'smooth' })
					}
				}
			})
		},

		/**
		 * When a user changes the view, remember it and
		 * use it the next time they open the calendar app
		 */
		saveNewView: debounce(function(initialView) {
			if (this.isAuthenticatedUser) {
				this.settingsStore.setInitialView({ initialView })
			}
		}, 5000),

		/**
		 * Add a todo task without end date to the calendar
		 *
		 * @param {object} info The FullCalendar eventReceive info
		 */
		async handleEventReceive(info) {
			const { event } = info
			const { objectId, vobjectId, calendarId } = event.extendedProps

			// 1. Get the calenderobject by ID
			const calendarObject = this.calendarObjectsStore.getCalendarObjectById(objectId)

			// 2. Create the due date
			event.setEnd(event.start)
			const dueDate = DateTimeValue.fromJSDate(event.start, false)

			// 3. Update the 'DUE' property for the vtodo object
			const allObjectsInTimeRange = getAllObjectsInTimeRange(calendarObject, event.start, event.start)
			const vtodo = allObjectsInTimeRange.find((el) => el.id === vobjectId)

			// 3.1 Set to Date only value if view is month or year and start date is null or date only value
			const view = this.$route?.params.view
			const isDateOnlyView = view === 'dayGridMonth' || view === 'multiMonthYear'

			if (isDateOnlyView && (!vtodo.hasProperty('dtstart') || vtodo.startDate.isDate)) {
				dueDate.isDate = true
			} else if (!isDateOnlyView && vtodo.startDate?.isDate) {
				vtodo.startDate.isDate = false
			}

			// 3.2 Now do the actual update
			vtodo.deleteAllProperties('due') // Clean old one
			vtodo.updatePropertyWithValue('due', dueDate)

			// 4. Check if start date is before due date and fix it then
			if (vtodo.hasProperty('dtstart') && vtodo.startDate.compare(dueDate) >= 0) {
				const dtStart = dueDate.clone()
				vtodo.updatePropertyWithValue('dtstart', dtStart)
			}

			vtodo.undirtify()

			// 5. Update the calendarobject
			await this.calendarObjectsStore.updateCalendarObject({ calendarObject })

			// 6. Update the affected calendar (maybe unnecessary)
			const calendar = this.calendarsStore.getCalendarById(calendarId)

			const fetchedTimeRanges = this.fetchedTimeRangesStore
				.getAllTimeRangesForCalendar(calendar.id)
			for (const timeRange of fetchedTimeRanges) {
				this.fetchedTimeRangesStore.removeTimeRange({
					timeRangeId: timeRange.id,
				})
				this.calendarsStore.deleteFetchedTimeRangeFromCalendarMutation({
					calendar,
					fetchedTimeRangeId: timeRange.id,
				})
			}

			// 7. Remove the event that was created by full calendar
			event.remove()
		},
	},
}
</script>

<style scoped lang="scss">
.reference-popover {
	position: fixed;
	pointer-events: none;

	&__anchor {
		display: block;
		inline-size: 1px;
		block-size: 1px;
	}
}

.fullcalendar-widget{
	min-height: 500px;
	:deep(.fc-col-header-cell-cushion){
		font-size: 9px;
	}
}
</style>

<style lang="scss">
// The popover is rendered outside of this component, so it can't be styled with scoped styles
.reference-popover__popper {
	outline: none;

	.v-popper__wrapper {
		box-shadow: 0 var(--default-grid-baseline) calc(var(--default-grid-baseline) * 5) var(--color-box-shadow) !important;
		border-radius: var(--border-radius-large) !important;
	}

	.v-popper__inner {
		display: flex;
		flex-direction: column;
		border: 1px solid var(--color-border);
		border-radius: var(--border-radius-large) !important;

		// Let the popover content shrink to the available height
		> div:first-child {
			display: flex;
			flex-direction: column;
			min-height: 0;
		}
	}
}
</style>
