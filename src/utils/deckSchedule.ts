/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { Timezone } from '@nextcloud/timezones'

interface DeckCalendarEvent {
	start: Date | null
	end: Date | null
	extendedProps: {
		deckHasStart?: boolean
		deckHasDue?: boolean
		deckDateLane?: boolean
		deckStartDate?: string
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
 * Use UTC fields to do calendar arithmetic independently of the browser's timezone.
 *
 * @param date Exact Deck or Calendar instant
 * @param timezone Calendar display timezone
 */
function wallClock(date: Date, timezone: Timezone): Date {
	const [year, month, day, hour, minute, second] = timezone.timestampToArray(date.getTime())
	return new Date(Date.UTC(year, month - 1, day, hour, minute, second, date.getUTCMilliseconds()))
}

/** @param date Wall-clock date */
function startOfDay(date: Date): number {
	return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
}

/**
 * Deck omits a time by using the first or last local minute of the date.
 *
 * @param date Wall-clock date
 * @param boundary Which boundary the date represents
 */
function isDateOnlyWallClock(date: Date, boundary: 'start' | 'due'): boolean {
	const minutes = boundary === 'start' ? 0 : (24 * 60 - 1)
	return date.getTime() === startOfDay(date) + minutes * minuteMillis
}

/**
 * Project date-only and multi-day Deck cards onto the calendar's all-day row.
 * Deck deadlines are inclusive and FullCalendar all-day ends are exclusive.
 *
 * @param start Actual Deck start, if set
 * @param due Actual Deck deadline, if set
 * @param timezone Calendar display timezone
 */
export function getDeckDateLane(start: Date | null, due: Date | null, timezone: Timezone) {
	const first = start ?? due
	const last = due ?? start
	if (!first || !last || first > last) {
		return null
	}
	const firstWallClock = wallClock(first, timezone)
	const lastWallClock = wallClock(last, timezone)
	const firstDay = startOfDay(firstWallClock)
	const lastDay = startOfDay(lastWallClock)
	const dateOnly = (!start || isDateOnlyWallClock(firstWallClock, 'start'))
		&& (!due || isDateOnlyWallClock(lastWallClock, 'due'))
	if (firstDay === lastDay && !dateOnly) {
		return null
	}
	return {
		start: new Date(firstDay).toISOString().slice(0, 10),
		end: new Date(lastDay + dayMillis).toISOString().slice(0, 10),
	}
}

/**
 * Apply the timezone offset at the destination so moves preserve local times across DST.
 *
 * @param date Exact Deck instant
 * @param offset Wall-clock shift in milliseconds
 * @param timezone Calendar display timezone
 */
function shiftWallClock(date: Date, offset: number, timezone: Timezone): string {
	if (!offset) {
		return date.toISOString()
	}
	const shifted = new Date(wallClock(date, timezone).getTime() + offset)
	const year = shifted.getUTCFullYear()
	const month = shifted.getUTCMonth() + 1
	const day = shifted.getUTCDate()
	const seconds = timezone.offsetForArray(year, month, day, shifted.getUTCHours(), shifted.getUTCMinutes(), shifted.getUTCSeconds())
	return new Date(shifted.getTime() - seconds * 1000).toISOString()
}

/**
 * @param date New calendar date
 * @param previous Previous calendar date
 * @param timezone Calendar display timezone
 */
function dayOffset(date: Date | null, previous: Date | null, timezone: Timezone): number {
	return date && previous ? startOfDay(wallClock(date, timezone)) - startOfDay(wallClock(previous, timezone)) : 0
}

/**
 * @param event The event after the interaction
 * @param oldEvent The event before the interaction
 * @param resize Whether this is a resize instead of a move
 * @param timezone Calendar display timezone
 */
function getDeckDateLaneSchedule(event: DeckCalendarEvent, oldEvent: DeckCalendarEvent, resize: boolean, timezone: Timezone): DeckSchedule {
	const start = parseCardDate(oldEvent.extendedProps.deckStartDate)
	const due = parseCardDate(oldEvent.extendedProps.deckDueDate)
	const startOffset = dayOffset(event.start, oldEvent.start, timezone)
	const endOffset = resize ? dayOffset(event.end, oldEvent.end, timezone) : startOffset
	let startDate = start ? shiftWallClock(start, startOffset, timezone) : null
	let duedate = due ? shiftWallClock(due, endOffset, timezone) : null
	if (resize && !start && startOffset && event.start) {
		startDate = event.start.toISOString()
	}
	if (resize && !due && endOffset && event.end) {
		duedate = new Date(event.end.getTime() - minuteMillis).toISOString()
	}
	return {
		startDate,
		duedate,
	}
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
	return formatMinutes(Math.floor(elapsed / minuteMillis), locale)
}

/**
 * Show both hours and minutes in a countdown shorter than a day.
 *
 * @param remaining Milliseconds until the deadline, negative when it has passed
 * @param locale Canonical formatting locale
 */
export function nearCardCountdown(remaining: number, locale: string): string | null {
	const elapsed = Math.abs(remaining)
	if (elapsed < minuteMillis || elapsed >= dayMillis) {
		return null
	}
	const minutes = remaining > 0 ? Math.ceil(elapsed / minuteMillis) : Math.floor(elapsed / minuteMillis)
	return formatMinutes(minutes, locale)
}

/**
 * @param minutes Elapsed minutes
 * @param locale Canonical formatting locale
 */
function formatMinutes(minutes: number, locale: string): string {
	const values = [
		['day', Math.floor(minutes / (24 * 60))],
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
 * @param timezone Calendar display timezone
 */
export function getDeckSchedule(event: DeckCalendarEvent, oldEvent: DeckCalendarEvent, resize: boolean, timezone: Timezone = Timezone.utc): DeckSchedule {
	if (oldEvent.extendedProps.deckDateLane) {
		return getDeckDateLaneSchedule(event, oldEvent, resize, timezone)
	}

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
