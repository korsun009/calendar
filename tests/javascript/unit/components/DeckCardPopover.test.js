/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { enableAutoUnmount, mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DeckCardPopover from '@/components/DeckCardPopover.vue'

vi.mock('@nextcloud/router', async (importOriginal) => ({
	...(await importOriginal()),
	generateUrl: vi.fn((url, params) => url.replace(/{(\w+)}/g, (_, key) => params[key])),
}))

enableAutoUnmount(afterEach)

/**
 * @param {object} card Properties to override on the card
 */
function mountPopover(card = {}) {
	return mount(DeckCardPopover, {
		props: {
			deckCard: {
				board: { id: 12, title: 'Website relaunch', color: '0082c9' },
				card: {
					id: 34,
					title: 'Prepare release notes',
					description: 'Collect the changes',
					duedate: '2026-11-18T10:00:00+00:00',
					labels: [{ title: 'Later', color: 'F1DB50' }, { title: 'Urgent', color: '1A1A1A' }],
					assignedUsers: [{ participant: { uid: 'alice', displayname: 'Alice' } }],
					...card,
				},
			},
		},
	})
}

describe('components/DeckCardPopover', () => {
	beforeEach(() => {
		setActivePinia(createPinia())
	})

	afterEach(() => {
		vi.useRealTimers()
	})

	it('shows the card details', () => {
		const wrapper = mountPopover()

		expect(wrapper.text()).toContain('Website relaunch')
		expect(wrapper.text()).toContain('Prepare release notes')
		expect(wrapper.text()).toContain('Collect the changes')
		const schedule = wrapper.get('.deck-card-popover__schedule')
		expect(schedule.attributes('title')).toContain('Due date')
		expect(schedule.attributes('title')).toContain('2026')
		expect(schedule.attributes('aria-label')).toBe(schedule.attributes('title'))

		const labels = wrapper.findAll('.deck-card-popover__label')
		expect(labels.map((label) => label.text())).toEqual(['Later', 'Urgent'])
		expect(labels[0].attributes('style')).toContain('color: rgb(0, 0, 0)')
		expect(labels[1].attributes('style')).toContain('color: rgb(250, 250, 250)')
		expect(wrapper.findAll('.deck-card-popover__assignees li')).toHaveLength(1)
	})

	it('shows start-only cards without treating a past start as overdue', () => {
		vi.setSystemTime(new Date('2026-11-18T12:00:00'))
		const wrapper = mountPopover({ startdate: '2026-11-18T09:00:00', duedate: null })
		const schedule = wrapper.get('.deck-card-popover__schedule')

		expect(schedule.text()).toContain('Starts ')
		expect(schedule.attributes('title')).toContain('Start date')
		expect(schedule.attributes('title')).not.toContain('Due date')
		expect(schedule.attributes('data-state')).not.toBe('overdue')
	})

	it('counts down to the next range boundary and keeps the full period available', async () => {
		vi.useFakeTimers({ toFake: ['Date', 'setInterval', 'clearInterval'] })
		vi.setSystemTime(new Date('2026-11-18T08:59:50'))
		const wrapper = mountPopover({ startdate: '2026-11-18T09:00:00', duedate: '2026-11-18T12:30:00' })
		const schedule = wrapper.get('.deck-card-popover__schedule')

		expect(schedule.text()).toContain('Starts ')
		expect(schedule.attributes('title')).toMatch(/9:00.* – .*12:30/)
		expect(schedule.attributes('data-state')).toBe('start-soon')
		expect(schedule.attributes('title')).toContain('Duration')
		expect(schedule.attributes('aria-label')).toBe(schedule.attributes('title'))

		await vi.advanceTimersByTimeAsync(15_000)

		expect(schedule.text()).toContain('Due ')
		expect(schedule.attributes('data-state')).toBe('soon')
		expect(schedule.attributes('title')).toMatch(/9:00.* – .*12:30/)
	})

	it('shows both the one-hour and thirty-minute parts after the start of a late card', () => {
		vi.setSystemTime(new Date('2026-12-11T22:30:00+03:00'))
		const wrapper = mountPopover({ startdate: '2026-12-11T22:30:00+03:00', duedate: '2026-12-12T00:00:00+03:00' })
		const schedule = wrapper.get('.deck-card-popover__schedule')
		expect(schedule.text()).toMatch(/Due in 1\s*\p{L}+\.? 30\s*\p{L}+/u)
		expect(schedule.attributes('title')).toMatch(/Duration 1\s*\p{L}+\.? 30\s*\p{L}+/u)
	})

	it('shows date-only bounds without inferring their times or a duration', () => {
		vi.setSystemTime(new Date('2026-11-18T12:00:00'))
		const wrapper = mountPopover({ startdate: '2026-11-18T00:00:00', duedate: '2026-11-20T23:59:00' })
		const tooltip = wrapper.get('.deck-card-popover__schedule').attributes('title')

		expect(tooltip).toMatch(/18.*20.*2026/)
		expect(tooltip).not.toContain(':')
		expect(tooltip).not.toContain('Duration')
	})

	it('keeps the explicit time when only one boundary is date-only', () => {
		vi.setSystemTime(new Date('2026-11-18T08:00:00'))
		const wrapper = mountPopover({ startdate: '2026-11-18T09:00:00', duedate: '2026-11-18T23:59:00' })
		const tooltip = wrapper.get('.deck-card-popover__schedule').attributes('title')

		expect(tooltip).toContain('9:00')
		expect(tooltip).not.toMatch(/23:59|11:59/)
		expect(tooltip).not.toContain('Duration')
	})

	it('hides empty details', () => {
		const wrapper = mountPopover({ description: '', duedate: null, labels: [], assignedUsers: [] })

		expect(wrapper.findAll('.deck-card-popover__row')).toHaveLength(0)
	})

	it('links to the board and requests the in-Calendar editor', async () => {
		const wrapper = mountPopover()

		const boardLink = wrapper.get('.deck-card-popover__footer a')
		expect(boardLink.text()).toBe('Show board')
		expect(boardLink.attributes('href')).toBe('/apps/deck/board/12')
		await wrapper.get('.deck-card-popover__footer button').trigger('click')
		expect(wrapper.emitted('edit')).toEqual([[34]])
	})

	it('emits close', async () => {
		const wrapper = mountPopover()

		await wrapper.get('.deck-card-popover__top-actions button').trigger('click')

		expect(wrapper.emitted('close')).toHaveLength(1)
	})

	it('emits close on escape', async () => {
		const wrapper = mountPopover()

		await wrapper.trigger('keydown', { key: 'Escape' })

		expect(wrapper.emitted('close')).toHaveLength(1)
	})
})
