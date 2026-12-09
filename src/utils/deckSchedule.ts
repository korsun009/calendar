/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

interface DeckCalendarEvent {
	start: Date | null
	end: Date | null
	extendedProps: {
		deckHasStart?: boolean
		deckHasDue?: boolean
		deckDueDate?: string
	}
}

export interface DeckSchedule {
	startDate: string | null
	duedate: string | null
}

/**
 * Calendar gives one-date cards a visual duration. Only an explicit resize can add a missing bound.
 *
 * @param event The event after the interaction
 * @param oldEvent The event before the interaction
 * @param resize Whether this is a resize instead of a move
 */
export function getDeckSchedule(event: DeckCalendarEvent, oldEvent: DeckCalendarEvent, resize: boolean): DeckSchedule {
	const { deckHasStart, deckHasDue, deckDueDate } = oldEvent.extendedProps
	const changedStart = resize && event.start?.getTime() !== oldEvent.start?.getTime()
	const changedEnd = resize && event.end?.getTime() !== oldEvent.end?.getTime()
	const startDate = deckHasStart || changedStart ? event.start?.toISOString() ?? null : null

	let duedate = deckDueDate ?? null
	if (changedEnd) {
		duedate = event.end?.toISOString() ?? null
	} else if (!resize && deckHasDue) {
		const sameTime = oldEvent.start?.toISOString() === deckDueDate
		duedate = (sameTime || !deckHasStart ? event.start : event.end)?.toISOString() ?? null
	}

	return { startDate, duedate }
}
