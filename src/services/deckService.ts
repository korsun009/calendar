/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import type { DeckSchedule } from '@/utils/deckSchedule.ts'

import axios from '@nextcloud/axios'
import { generateUrl } from '@nextcloud/router'

interface DeckBoard {
	id: number
	archived: boolean
	permissions?: { PERMISSION_EDIT?: boolean }
}

/**
 * Load board-level permissions in one request. The generated CalDAV collections are read-only.
 */
export async function fetchEditableDeckBoards(): Promise<Set<number>> {
	const { data } = await axios.get<DeckBoard[]>(generateUrl('/apps/deck/boards'))
	return new Set(data
		.filter((board) => !board.archived && board.permissions?.PERMISSION_EDIT === true)
		.map((board) => board.id))
}

/**
 * Update a card through Deck's authenticated endpoint instead of the CalDAV export.
 *
 * @param cardId ID of the card
 * @param completed Whether to complete or reopen the card
 */
export async function setDeckCardCompleted(cardId: number, completed: boolean): Promise<void> {
	const action = completed ? 'done' : 'undone'
	const { data } = await axios.put<{ id: number, done: string | null }>(generateUrl(`/apps/deck/cards/{cardId}/${action}`, { cardId }))
	if (data?.id !== cardId || (completed ? !data.done : data.done !== null)) {
		throw new Error('Deck did not confirm the requested card status')
	}
}

/**
 * Persist calendar dates through the dedicated Deck card endpoint.
 *
 * @param cardId ID of the card
 * @param schedule The two real date bounds, with null for an unset bound
 */
export async function setDeckCardSchedule(cardId: number, schedule: DeckSchedule): Promise<void> {
	const { data } = await axios.put<{ id: number }>(generateUrl('/apps/deck/cards/{cardId}/schedule', { cardId }), schedule)
	if (data?.id !== cardId) {
		throw new Error('Deck did not confirm the requested schedule')
	}
}
