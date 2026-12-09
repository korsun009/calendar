/**
 * SPDX-FileCopyrightText: 2026 Nextcloud GmbH and Nextcloud contributors
 * SPDX-License-Identifier: AGPL-3.0-or-later
 */

import { generateUrl } from '@nextcloud/router'

/**
 * Get the calendar ID and task ID from a task DAV URL.
 *
 * @param davUrl - The task DAV URL
 * @return The calendar ID and task ID
 */
export function parseTaskDavUrl(davUrl: string): { calendarId: string, taskId: string } {
	const davUrlParts = davUrl.split('/')
	const taskId = davUrlParts.pop()!
	const calendarId = davUrlParts.pop()!

	return { calendarId, taskId }
}

/**
 * Identify cards exported by Deck. Deck's stack VTODOs have a different filename.
 *
 * @param davUrl - The task DAV URL
 */
export function parseDeckCardDavUrl(davUrl: string): { deckBoardId: number, deckCardId: number } | null {
	const match = /(?:^|\/)app-generated--deck--board-([1-9]\d*)\/card-([1-9]\d*)\.ics$/.exec(davUrl)
	if (!match) {
		return null
	}
	const deckBoardId = Number(match[1])
	const deckCardId = Number(match[2])
	return Number.isSafeInteger(deckBoardId) && Number.isSafeInteger(deckCardId)
		? { deckBoardId, deckCardId }
		: null
}

/**
 * Generate the Tasks app URL for a calendar task.
 *
 * @param davUrl - The task DAV URL
 * @return The task URL
 */
export function generateTaskUrl(davUrl: string): string {
	const { calendarId, taskId } = parseTaskDavUrl(davUrl)

	return generateUrl(`apps/tasks/calendars/${encodeURIComponent(calendarId)}/tasks/${encodeURIComponent(taskId)}`)
}
