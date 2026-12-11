/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { Calendar } from '@fullcalendar/core'
import dayGridPlugin from '@fullcalendar/daygrid'
import VTimezoneNamedTimezone from '@/fullcalendar/timezones/vtimezoneNamedTimezoneImpl.js'
import getTimezoneManager from '@/services/timezoneDataProviderService.js'
import { getDeckSchedule } from '@/utils/deckSchedule.ts'

const at = (hours: string) => new Date(`2026-12-09T${hours}:00.000Z`)

describe('utils/deckSchedule', () => {
	it('moves both existing bounds with the event', () => {
		const previous = { start: at('09:00'), end: at('12:00'), extendedProps: { deckHasStart: true, deckHasDue: true, deckDueDate: at('12:00').toISOString() } }
		const current = { ...previous, start: at('10:00'), end: at('13:00') }

		expect(getDeckSchedule(current, previous, false)).toEqual({ startDate: at('10:00').toISOString(), duedate: at('13:00').toISOString() })
	})

	it('moves a due-only card without writing its synthetic start or displayed padding', () => {
		const previous = { start: at('09:00'), end: at('09:30'), extendedProps: { deckHasDue: true, deckDueDate: at('09:00').toISOString() } }
		const current = { ...previous, start: at('11:00'), end: at('11:30') }

		expect(getDeckSchedule(current, previous, false)).toEqual({ startDate: null, duedate: at('11:00').toISOString() })
	})

	it('adds an explicit start to a due-only card and keeps the original due time', () => {
		const previous = { start: at('09:00'), end: at('09:30'), extendedProps: { deckHasDue: true, deckDueDate: at('09:00').toISOString() } }
		const current = { ...previous, start: at('08:00') }

		expect(getDeckSchedule(current, previous, true)).toEqual({ startDate: at('08:00').toISOString(), duedate: at('09:00').toISOString() })
	})

	it('adds an explicit deadline to a start-only card', () => {
		const previous = { start: at('09:00'), end: at('09:30'), extendedProps: { deckHasStart: true } }
		const current = { ...previous, end: at('12:00') }

		expect(getDeckSchedule(current, previous, true)).toEqual({ startDate: at('09:00').toISOString(), duedate: at('12:00').toISOString() })
		expect(getDeckSchedule(current, previous, false)).toEqual({ startDate: at('09:00').toISOString(), duedate: null })
	})

	it('moves an all-day lane card across daylight savings while keeping local start and deadline times', () => {
		const timezone = getTimezoneManager().getTimezoneForId('Europe/Berlin')!
		const calendar = new Calendar(document.createElement('div'), {
			plugins: [dayGridPlugin, VTimezoneNamedTimezone],
			initialView: 'dayGridMonth',
			initialDate: '2026-03-27',
			timeZone: 'Europe/Berlin',
			events: [{
				id: 'card',
				start: '2026-03-27',
				end: '2026-03-29',
				allDay: true,
				extendedProps: {
					deckDateLane: true,
					deckStartDate: '2026-03-27T09:00:00.000Z',
					deckDueDate: '2026-03-28T14:00:00.000Z',
				},
			}],
		})
		const current = calendar.getEventById('card')!
		const previous = { start: current.start, end: current.end, extendedProps: current.extendedProps }

		current.setDates('2026-03-29', '2026-03-31', { allDay: true })

		expect(getDeckSchedule(current, previous, false, timezone)).toEqual({
			startDate: '2026-03-29T08:00:00.000Z',
			duedate: '2026-03-30T13:00:00.000Z',
		})
	})

	it('extends an all-day lane card without replacing its exact start or deadline', () => {
		const previous = {
			start: at('00:00'),
			end: new Date('2026-12-11T00:00:00Z'),
			extendedProps: {
				deckDateLane: true,
				deckStartDate: at('09:30').toISOString(),
				deckDueDate: '2026-12-10T18:45:00.000Z',
			},
		}
		const current = { ...previous, end: new Date('2026-12-12T00:00:00Z') }

		expect(getDeckSchedule(current, previous, true)).toEqual({ startDate: at('09:30').toISOString(), duedate: '2026-12-11T18:45:00.000Z' })
	})

	it('writes a date-only deadline only when the end of a start-only card is resized', () => {
		const previous = {
			start: at('00:00'),
			end: new Date('2026-12-10T00:00:00Z'),
			extendedProps: { deckDateLane: true, deckStartDate: at('00:00').toISOString() },
		}
		const current = { ...previous, end: new Date('2026-12-11T00:00:00Z') }

		expect(getDeckSchedule(current, previous, true)).toEqual({ startDate: at('00:00').toISOString(), duedate: '2026-12-10T23:59:00.000Z' })
		expect(getDeckSchedule(current, previous, false)).toEqual({ startDate: at('00:00').toISOString(), duedate: null })
	})

	it('keeps a date-only deadline on its inclusive day when adding a start from the left', () => {
		const timezone = getTimezoneManager().getTimezoneForId('Europe/Moscow')!
		const previous = {
			start: new Date('2026-12-09T21:00:00Z'),
			end: new Date('2026-12-10T21:00:00Z'),
			extendedProps: { deckDateLane: true, deckDueDate: '2026-12-10T20:59:00.000Z' },
		}
		const current = { ...previous, start: new Date('2026-12-08T21:00:00Z') }

		expect(getDeckSchedule(current, previous, true, timezone)).toEqual({ startDate: '2026-12-08T21:00:00.000Z', duedate: '2026-12-10T20:59:00.000Z' })
		expect(getDeckSchedule(current, previous, false, timezone)).toEqual({ startDate: null, duedate: '2026-12-09T20:59:00.000Z' })
	})
})
