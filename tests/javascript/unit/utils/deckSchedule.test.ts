/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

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
})
