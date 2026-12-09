/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { enableAutoUnmount, mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import DeckCardEditorDialog from '@/components/DeckCardEditorDialog.vue'

vi.mock('@nextcloud/router', async (importOriginal) => ({
	...(await importOriginal()),
	generateUrl: (url, params) => url.replace('{id}', params.id),
}))

enableAutoUnmount(afterEach)

/** @return {VueWrapper} The attached dialog wrapper */
function mountDialog() {
	return mount(DeckCardEditorDialog, {
		props: { cardId: 34 },
		attachTo: document.body,
		global: { stubs: { NcModal: { template: '<div><slot /></div>' } } },
	})
}

describe('components/DeckCardEditorDialog', () => {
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
