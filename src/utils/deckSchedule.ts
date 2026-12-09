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

interface DeckCardDates {
	startdate?: string | null
	duedate?: string | null
	done?: string | null
}

const minuteMillis = 60 * 1000
const dayMillis = 24 * 60 * minuteMillis

/**
 * @param value Timestamp from the Deck card
 */
function parseCardDate(value?: string | null): Date | null {
	if (!value) {
		return null
	}
	const date = new Date(value)
	return Number.isNaN(date.getTime()) ? null : date
}

/**
 * Select the countdown boundary using the same rules as Deck's card badge.
 *
 * @param card Schedule from the Deck card reference
 * @param now Current timestamp in milliseconds
 */
export function getDeckCardPeriod(card: DeckCardDates, now: number) {
	const start = parseCardDate(card.startdate)
	const due = parseCardDate(card.duedate)
	const done = parseCardDate(card.done)
	if (done) {
		return { start, due, target: done, boundary: 'done' } as const
	}
	if (start && (!due || (start <= due && now < start.getTime()))) {
		return { start, due, target: start, boundary: 'start' } as const
	}
	return { start, due, target: due, boundary: 'due' } as const
}

/**
 * Deck represents a missing time as the first or last local minute of the boundary date.
 *
 * @param date Boundary timestamp from Deck
 * @param boundary Which boundary the date represents
 */
export function isDeckBoundaryDateOnly(date: Date, boundary: 'start' | 'due'): boolean {
	const [hour, minute] = boundary === 'start' ? [0, 0] : [23, 59]
	return date.getHours() === hour && date.getMinutes() === minute
		&& date.getSeconds() === 0 && date.getMilliseconds() === 0
}

/**
 * Format elapsed duration with day, hour and minute precision.
 *
 * @param start First boundary
 * @param due Last boundary
 * @param locale Canonical formatting locale
 */
export function formatDeckCardDuration(start: Date, due: Date, locale: string): string {
	const elapsed = due.getTime() - start.getTime()
	if (elapsed < 0) {
		return ''
	}

	const minutes = Math.floor(elapsed / minuteMillis)
	const values = [
		['day', Math.floor(elapsed / dayMillis)],
		['hour', Math.floor(minutes / 60) % 24],
		['minute', minutes % 60],
	] as const
	return values
		.filter(([unit, count]) => count > 0 || (unit === 'minute' && minutes === 0))
		.map(([unit, count]) => new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'short' }).format(count))
		.join(' ')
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
