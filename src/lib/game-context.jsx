import { createContext, useContext, useState, useCallback } from 'react'
import { computeRoundResult, determineResult, getBidValue, resultFields, resultFromRounds } from './game-rules'
import { fillNames, getCurrentDealer, getSideNames, isTwoHanded } from './game-sides'
import { convertGameToTeams, convertGameToTwoHanded } from './game-convert'
import { createIndividualGame, createTeamGame, getGameById, getTeams, saveGame, updateGroupDisplay } from './game-storage'

const GameContext = createContext(null)

export function GameProvider({ children }) {
  const [currentGame, setCurrentGame] = useState(null)

  const startNewTeamGame = useCallback((teamNames, options) => {
    const game = createTeamGame(teamNames, options)
    setCurrentGame(game)
    return game
  }, [])

  const startNewIndividualGame = useCallback((playerNames, options) => {
    const game = createIndividualGame(playerNames, options)
    setCurrentGame(game)
    return game
  }, [])

  const loadGame = useCallback((gameId) => {
    const game = getGameById(gameId)
    setCurrentGame(game)
    return game
  }, [])

  const updateGame = useCallback((updates) => {
    if (!currentGame) return
    const updated = { ...currentGame, ...updates }
    saveGame(updated)
    setCurrentGame(updated)
  }, [currentGame])

  const renameSides = useCallback((names, members) => {
    if (!currentGame) return
    const trimmed = fillNames(names, getSideNames(currentGame))
    const updates = currentGame.mode === 'individual'
      ? { players: trimmed }
      : { teams: trimmed, ...(members ? { members } : {}) }
    const updated = { ...currentGame, ...updates }
    saveGame(updated)
    setCurrentGame(updated)
    const group = getTeams().find((t) => t.key === currentGame.teamKey)
    const shapeMatchesGroup = !group || isTwoHanded(group) === isTwoHanded(updated)
    updateGroupDisplay(currentGame.teamKey, {
      names: trimmed,
      members: currentGame.mode === 'individual' || !shapeMatchesGroup ? undefined : (members || currentGame.members),
    })
  }, [currentGame])

  const convertMode = useCallback((target, options) => {
    if (!currentGame) return null
    const converted = target === 'twoHanded'
      ? convertGameToTwoHanded(currentGame, options?.names)
      : convertGameToTeams(currentGame, options)
    saveGame(converted)
    setCurrentGame(converted)
    return converted
  }, [currentGame])

  const setBid = useCallback((callerIndex, suit, tricks) => {
    if (!currentGame) return
    const bidValue = getBidValue(suit, tricks)
    const round = { callerIndex, suit, tricks, bidValue }
    updateGame({ currentRound: round })
  }, [currentGame, updateGame])

  /** `details` holds whatever else the round needs: partnerIndex, calledAceSuit, defenderTricks. */
  const confirmRound = useCallback((callerTricksWon, details = {}) => {
    if (!currentGame?.currentRound) return
    const roundResult = computeRoundResult(currentGame, { ...details, tricksWon: callerTricksWon })
    if (!roundResult) return
    const { pts, bidMade } = roundResult

    const newScores = currentGame.scores.map((s, i) => s + pts[i])
    const dealer = getCurrentDealer(currentGame)
    const rounds = [
      ...currentGame.rounds,
      {
        ...currentGame.currentRound,
        ...details,
        callerTricksWon,
        bidMade,
        pts,
        dealerName: dealer?.name,
      },
    ]
    const result = determineResult(newScores, currentGame.winMode, rounds.length, currentGame.targetHands)
    updateGame({
      scores: newScores,
      rounds,
      currentRound: null,
      ...resultFields(result),
      endedAt: result.winner != null ? Date.now() : undefined,
    })
  }, [currentGame, updateGame])

  const deleteRound = useCallback((roundIndex) => {
    if (!currentGame?.rounds?.[roundIndex]) return
    const round = currentGame.rounds[roundIndex]
    const newRounds = currentGame.rounds.filter((_, i) => i !== roundIndex)
    const newScores = currentGame.scores.map((s, i) => s - (round.pts?.[i] || 0))
    const result = resultFromRounds(currentGame, newRounds)
    updateGame({
      scores: newScores,
      rounds: newRounds,
      ...resultFields(result),
      endedAt: result.winner != null ? currentGame.endedAt : undefined,
    })
  }, [currentGame, updateGame])

  return (
    <GameContext.Provider
      value={{
        currentGame,
        startNewTeamGame,
        startNewIndividualGame,
        loadGame,
        updateGame,
        renameSides,
        convertMode,
        setBid,
        confirmRound,
        deleteRound,
      }}
    >
      {children}
    </GameContext.Provider>
  )
}

export function useGame() {
  const ctx = useContext(GameContext)
  if (!ctx) throw new Error('useGame must be used within GameProvider')
  return ctx
}
