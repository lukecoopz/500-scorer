/**
 * Who is playing: the sides of a game or saved group, their names, and where they sit. A side is a team, or a
 * single player in two-handed and call-a-partner games. Most functions take a game or a group (`owner`).
 */

export const TEAM_COUNTS = [2, 3]
export const MIN_INDIVIDUAL_PLAYERS = 3
export const MAX_INDIVIDUAL_PLAYERS = 8
export const DEFAULT_INDIVIDUAL_PLAYERS = 5
export const PLAYERS_PER_TEAM = 2

export function getSideNames(owner) {
  return owner?.names ?? (owner?.mode === 'individual' ? owner.players : owner?.teams)
}

export function isTwoHanded(owner) {
  if (!owner) return false
  if (owner.twoHanded) return true
  const members = owner.members
  return (
    owner.mode === 'team' &&
    Array.isArray(members) &&
    members.length > 0 &&
    members.every((row) => (row?.length || 0) === 1)
  )
}

/** Whether each side is one player rather than a team. */
export function hasPlayerSides(owner) {
  return owner.mode === 'individual' || isTwoHanded(owner)
}

export function defaultSideNames(count, isPlayers) {
  return Array.from({ length: count }, (_, i) => `${isPlayers ? 'Player' : 'Team'} ${i + 1}`)
}

export function fillNames(names, fallbacks) {
  return names.map((n, i) => n?.trim() || fallbacks[i])
}

/** Two player names per team; blanks keep the previous name, or become "<team> 1" / "<team> 2". */
export function fillMembers(members, previous, teamNames) {
  return teamNames.map((team, t) =>
    Array.from({ length: PLAYERS_PER_TEAM }, (_, p) => members?.[t]?.[p]?.trim() || previous?.[t]?.[p] || `${team} ${p + 1}`)
  )
}

/** Editable copy of the names. `members` is only present when there are team members to edit. */
export function namesDraft(owner) {
  return {
    names: [...getSideNames(owner)],
    members: hasPlayerSides(owner) || !owner.members?.length ? undefined : owner.members.map((row) => [...row]),
  }
}

/** The names to save from an edited draft; blanks keep the name they had. */
export function resolveNamesDraft(owner, draft) {
  const names = fillNames(draft.names, getSideNames(owner))
  if (owner.mode === 'individual') return { names }
  if (isTwoHanded(owner)) return { names, members: names.map((n) => [n]) }
  return { names, members: draft.members && fillMembers(draft.members, owner.members, names) }
}

/**
 * Seats run clockwise one player per side at a time (T1a, T2a, T1b, T2b), so the deal passes to the next
 * person, usually the opposite team. Seat number = memberIndex * sideCount + teamIndex.
 */
export function dealerSeats(names, members) {
  const perSide = Math.max(1, ...(members || []).map((row) => row?.length || 0))
  return Array.from({ length: perSide * names.length }, (_, seat) => {
    const teamIndex = seat % names.length
    const memberIndex = Math.floor(seat / names.length)
    const sideName = names[teamIndex]
    return {
      name: members?.[teamIndex]?.[memberIndex]?.trim() || (perSide === 1 ? sideName : `${sideName} ${memberIndex + 1}`),
      teamIndex,
      memberIndex,
      teamName: perSide === 1 ? undefined : sideName,
    }
  })
}

/** The same person's seat after the sides are rearranged so that new side `i` is old side `order[i]`. */
export function moveSeat(seat, order) {
  const oldSide = seat % order.length
  return seat - oldSide + order.indexOf(oldSide)
}

function gameSeats(game) {
  return dealerSeats(getSideNames(game) || [], game?.mode === 'individual' ? undefined : game?.members)
}

export function getCurrentDealer(game) {
  const seats = gameSeats(game)
  if (!seats.length || game.firstDealerIndex == null) return null
  const idx = (game.firstDealerIndex + (game.rounds?.length || 0)) % seats.length
  return { ...seats[idx], nextName: seats[(idx + 1) % seats.length].name }
}

export function getDealerNameForRound(game, roundIndex) {
  const stored = game?.rounds?.[roundIndex]?.dealerName
  if (stored) return stored
  const seats = gameSeats(game)
  if (!seats.length) return null
  return seats[((game.firstDealerIndex ?? 0) + roundIndex) % seats.length].name
}

/**
 * For each name in `names`, the index of the same name in `reference`, or null unless the two lists hold exactly
 * the same names in a different order (or the same order, which maps to the identity).
 */
export function matchByName(names, reference) {
  if (!Array.isArray(names) || !Array.isArray(reference) || names.length !== reference.length) return null
  const used = new Set()
  const map = []
  for (const name of names) {
    const target = reference.findIndex((r, i) => !used.has(i) && String(r).trim() === String(name).trim())
    if (target < 0) return null
    used.add(target)
    map.push(target)
  }
  return map
}

/**
 * Position in the group of each of a game's sides, matched by name in case the game was saved in another
 * order; otherwise the game's own order. A converted game (it has `modeHistory`) is always kept in its own
 * order: conversion lets the user rename sides freely, so its names say nothing about which team's score is which.
 */
export function sideOrderInGroup(game, groupNames) {
  const ownOrder = (getSideNames(game) || []).map((_, i) => i)
  if (Array.isArray(game?.modeHistory) && game.modeHistory.length) return ownOrder
  return matchByName(getSideNames(game), groupNames) ?? ownOrder
}
