/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import DeckCardEditorDialog from '@/components/DeckCardEditorDialog.vue'

vi.mock('@nextcloud/router', async (importOriginal) => ({
	...(await importOriginal()),
	generateUrl: (url, params) => url.replace('{id}', params?.id),
}))

enableAutoUnmount(afterEach)

/**
 * @param {object} [props] Overrides for the embedded editor
 * @return {VueWrapper} The attached dialog wrapper
 */
function mountDialog(props = {}) {
	return mount(DeckCardEditorDialog, {
		props: { cardId: 34, ...props },
		attachTo: document.body,
		global: { stubs: { NcModal: { template: '<div><slot /></div>' } } },
	})
}

describe('components/DeckCardEditorDialog', () => {
	it('initializes the draft with the exact selected interval and validates its session identity', async () => {
		const start = new Date('2026-12-09T08:00:00+03:00')
		const end = new Date('2026-12-10T00:00:00+03:00')
		const wrapper = mountDialog({ cardId: null, selection: { start, end, allDay: true } })
		const frame = wrapper.get('iframe')
		const url = new URL(frame.attributes('src'), location.origin)
		const identity = { source: frame.element.contentWindow, origin: location.origin }

		expect(url.pathname).toBe('/apps/deck/card/create/embed')
		expect(Object.fromEntries(url.searchParams)).toEqual({ startDate: start.toISOString(), dueDate: end.toISOString(), allDay: '1' })
		expect(wrapper.find('.deck-card-editor-dialog--draft').exists()).toBe(true)
		const draft = wrapper.get('.deck-card-editor-dialog--draft')
		window.dispatchEvent(new MessageEvent('message', { ...identity, source: window, data: { type: 'deck:card-embed-size', cardId: null, height: 900 } }))
		await nextTick()
		expect(draft.element.style.getPropertyValue('--deck-draft-height')).toBe('200px')
		window.dispatchEvent(new MessageEvent('message', { ...identity, data: { type: 'deck:card-embed-size', cardId: null, height: 182 } }))
		await nextTick()
		expect(draft.element.style.getPropertyValue('--deck-draft-height')).toBe('182px')
		window.dispatchEvent(new MessageEvent('message', { ...identity, data: { type: 'deck:card-embed-ready', cardId: null } }))
		window.dispatchEvent(new MessageEvent('message', { ...identity, data: { type: 'deck:card-embed-changed', cardId: 42 } }))
		window.dispatchEvent(new MessageEvent('message', { ...identity, data: { type: 'deck:card-embed-changed', cardId: null } }))
		await nextTick()
		expect(wrapper.emitted('changed')).toHaveLength(1)
		expect(frame.classes()).toContain('deck-card-editor-dialog__frame--ready')
		expect(wrapper.find('.deck-card-editor-dialog--draft').exists()).toBe(false)
	})

	it('accepts messages only from the same-origin frame for the open card', async () => {
		const wrapper = mountDialog()
		const frame = wrapper.get('iframe')
		const identity = { source: frame.element.contentWindow, origin: location.origin }
		const ready = { type: 'deck:card-embed-ready', cardId: 34 }
		const close = { type: 'deck:card-embed-close', cardId: 34 }

		window.dispatchEvent(new MessageEvent('message', { ...identity, data: close }))
		window.dispatchEvent(new MessageEvent('message', { ...identity, data: ready, origin: 'https://other.invalid' }))
		window.dispatchEvent(new MessageEvent('message', { ...identity, data: ready, source: window }))
		window.dispatchEvent(new MessageEvent('message', { ...identity, data: { ...ready, cardId: 35 } }))
		await nextTick()
		expect(frame.attributes('src')).toBe('/apps/deck/card/34/embed')
		expect(frame.classes()).not.toContain('deck-card-editor-dialog__frame--ready')
		expect(wrapper.emitted('close')).toBeUndefined()

		window.dispatchEvent(new MessageEvent('message', { ...identity, data: ready }))
		await nextTick()
		expect(frame.classes()).toContain('deck-card-editor-dialog__frame--ready')
		window.dispatchEvent(new MessageEvent('message', { ...identity, data: close }))
		expect(wrapper.emitted('close')).toHaveLength(1)
	})

	it('offers the normal card URL when Deck does not start the embedded editor', async () => {
		vi.useFakeTimers()
		try {
			const wrapper = mountDialog()
			await vi.advanceTimersByTimeAsync(15000)

			expect(wrapper.find('iframe').exists()).toBe(false)
			expect(wrapper.get('a').attributes('href')).toBe('/apps/deck/card/34')
			expect(wrapper.get('a').attributes('target')).toBe('_blank')
		} finally {
			vi.useRealTimers()
		}
	})
})
