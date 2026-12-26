/** One-time repairs to saved data, run at startup. */
import { resultFields, resultFromRounds } from './game-rules'
import { STORAGE_KEYS, normalizeGame } from './game-storage'

const MIGRATIONS_KEY = '500-scorer-migrations'
const BACKFILL_BACKUP_KEY = '500-scorer-games-backup-before-result-backfill'

function needsResultBackfill(game) {
  return (
    !!game &&
    typeof game === 'object' &&
    game.winner == null &&
    game.winMode !== 'hands' &&
    Array.isArray(game.rounds) &&
    game.rounds.length > 0
  )
}

/**
 * One-time, non-destructive repair for games played before a -500 finish ended the game. Unfinished play-to-500
 * games whose round history crossed 500 or -500 get the result they should have had at that moment. Rounds,
 * scores and names are left exactly as they were; only result fields are added. The untouched original data is
 * copied to a backup key first, and anything unexpected leaves storage alone. Returns how many games changed.
 */
export function backfillGameResults() {
  try {
    const migrations = JSON.parse(localStorage.getItem(MIGRATIONS_KEY) || '{}')
    if (migrations?.resultBackfillV1) return 0
    const raw = localStorage.getItem(STORAGE_KEYS.GAMES)
    if (raw == null) return 0
    const all = JSON.parse(raw)
    if (!Array.isArray(all)) return 0

    let updated = 0
    const next = all.map((game) => {
      try {
        if (!needsResultBackfill(game)) return game
        const normalized = normalizeGame(game)
        const result = resultFromRounds(normalized)
        if (result.winner == null) return game
        updated++
        return { ...normalized, ...resultFields(result), resultBackfilled: true }
      } catch {
        return game
      }
    })

    if (updated > 0) {
      if (localStorage.getItem(BACKFILL_BACKUP_KEY) == null) localStorage.setItem(BACKFILL_BACKUP_KEY, raw)
      localStorage.setItem(STORAGE_KEYS.GAMES, JSON.stringify(next))
    }
    localStorage.setItem(MIGRATIONS_KEY, JSON.stringify({ ...migrations, resultBackfillV1: Date.now() }))
    return updated
  } catch {
    return 0
  }
}
