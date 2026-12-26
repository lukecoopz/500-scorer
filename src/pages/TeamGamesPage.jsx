import { useState } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { Trophy, Play, ArrowLeft, Trash2 } from 'lucide-react'
import { format } from 'date-fns'
import { useGame } from '@/lib/game-context'
import { DEFAULT_TARGET_HANDS, getGameResult } from '@/lib/game-rules'
import { PLAYERS_PER_TEAM, dealerSeats, getSideNames, isTwoHanded } from '@/lib/game-sides'
import { deleteGame, getGamesForTeam, getGroupStats, getTeams, renameGroupAndGames } from '@/lib/game-storage'
import ActionDialog from '@/components/ActionDialog'
import EditNamesDialog from '@/components/EditNamesDialog'
import GameSetupOptions from '@/components/GameSetupOptions'
import { MemberInputs } from '@/components/NameFields'
import { Button } from '@/components/ui/button'

const formatDate = (timestamp) => format(new Date(timestamp), 'MMM d, yyyy')

export default function TeamGamesPage() {
  const { teamKey } = useParams()
  const navigate = useNavigate()
  const { loadGame, startNewTeamGame, startNewIndividualGame } = useGame()
  const [gameToDelete, setGameToDelete] = useState(null)
  const [showSetup, setShowSetup] = useState(false)
  const [winMode, setWinMode] = useState('points')
  const [targetHands, setTargetHands] = useState(DEFAULT_TARGET_HANDS)
  const [firstDealerIndex, setFirstDealerIndex] = useState(0)
  const [members, setMembers] = useState([])
  const [, setRefresh] = useState(0)

  const group = getTeams().find((t) => t.key === teamKey)
  const games = getGamesForTeam(teamKey)

  if (!group) {
    return (
      <div className="text-center py-8">
        <p className="text-white/70">Game not found.</p>
        <Button className="mt-4" onClick={() => navigate('/')}>
          Back to Home
        </Button>
      </div>
    )
  }

  const stats = getGroupStats(group, games)
  const teamModeGames = games.filter((g) => g.mode !== 'individual')
  const hasMixedKinds =
    teamModeGames.some((g) => isTwoHanded(g)) && teamModeGames.some((g) => !isTwoHanded(g))

  const gridColsClass = group.names.length <= 2 ? 'grid-cols-2' : 'grid-cols-3'
  const twoHanded = isTwoHanded(group)
  const isTeams = group.mode === 'team' && !twoHanded
  const savedMembers = isTeams
    ? group.names.map((_, t) => Array.from({ length: PLAYERS_PER_TEAM }, (_, p) => group.members?.[t]?.[p] || ''))
    : undefined
  const seats = dealerSeats(group.names, isTeams ? (members.length ? members : savedMembers) : undefined)

  const handleShowSetup = () => {
    if (isTeams) setMembers(savedMembers)
    setFirstDealerIndex(0)
    setShowSetup(true)
  }

  const handleStartNew = () => {
    const options = { winMode, targetHands, firstDealerIndex, members, twoHanded, teamKey: group.key }
    const game = group.mode === 'individual'
      ? startNewIndividualGame(group.names, options)
      : startNewTeamGame(group.names, options)
    navigate(`/game/${game.id}`)
  }

  const handleSelectGame = (gameId) => {
    loadGame(gameId)
    navigate(`/game/${gameId}`)
  }

  const handleConfirmDeleteGame = () => {
    deleteGame(gameToDelete.id)
    setRefresh((n) => n + 1)
  }

  const handleSaveNames = (newNames) => {
    renameGroupAndGames(group.key, newNames)
    setRefresh((n) => n + 1)
  }

  return (
    <div className="flex flex-col h-[calc(100vh-5.5rem)] min-h-0">
      <div className="flex-none space-y-6">
        <div className="mb-4 flex items-center justify-between">
          <Button variant="ghost" size="icon" onClick={() => navigate('/')} aria-label="Back to home">
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <EditNamesDialog owner={{ ...group, members: savedMembers ?? group.members }} ownerLabel="group" onSave={handleSaveNames} />
        </div>
        <div className={`grid gap-3 !mt-[10px] ${gridColsClass}`}>
          {group.names.map((name, i) => (
            <div key={i} className="rounded-xl p-4 glass border border-white/10 text-center">
              <p className="text-2xl font-bold truncate">{name}</p>
              {isTeams && group.members?.[i] && (
                <p className="text-xs text-white/50 mt-0.5 truncate">{group.members[i].join(' · ')}</p>
              )}
              <p className="text-3xl font-bold text-app-gold mt-1" data-testid="wins">{stats.wins[i]}</p>
              <p className="text-xs text-white/50">
                {stats.wins[i] === 1 ? 'win' : 'wins'} · <span data-testid="losses">{stats.losses[i]}</span>{' '}
                {stats.losses[i] === 1 ? 'loss' : 'losses'}
              </p>
            </div>
          ))}
        </div>

        {showSetup ? (
          <div className="space-y-4 rounded-xl glass border border-white/10 p-4">
            {isTeams && (
              <div className="space-y-3">
                {group.names.map((teamName, t) => (
                  <div key={t}>
                    <p className="text-xs font-medium text-app-label mb-1.5">{teamName}</p>
                    <MemberInputs
                      members={members[t] || []}
                      onChange={(row) => setMembers((prev) => prev.map((old, i) => (i === t ? row : old)))}
                    />
                  </div>
                ))}
              </div>
            )}
            <GameSetupOptions
              dealerSeats={seats}
              winMode={winMode}
              setWinMode={setWinMode}
              targetHands={targetHands}
              setTargetHands={setTargetHands}
              firstDealerIndex={firstDealerIndex}
              setFirstDealerIndex={setFirstDealerIndex}
            />
            <Button className="w-full py-6 bg-app-green hover:bg-app-green/90 text-white" onClick={handleStartNew}>
              <Play className="w-4 h-4 mr-2" />
              Start Game
            </Button>
            <button
              type="button"
              onClick={() => setShowSetup(false)}
              className="w-full py-3 rounded-xl text-white/70 hover:text-white text-sm"
            >
              Cancel
            </button>
          </div>
        ) : (
          <Button className="w-full py-6 bg-app-green hover:bg-app-green/90 text-white" onClick={handleShowSetup}>
            <Play className="w-4 h-4 mr-2" />
            Start New Game
          </Button>
        )}

        <h3 className="text-app-label text-sm font-medium">
          PREVIOUS GAMES ({games.length})
        </h3>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {games.length === 0 ? (
          <p className="text-white/70 text-sm">No previous games.</p>
        ) : (
          <ul className="space-y-2 pb-2">
            {games.map((game) => {
              const result = getGameResult(game)
              return (
                <li key={game.id} className="relative group">
                  <button
                    onClick={() => handleSelectGame(game.id)}
                    className="w-full flex items-center justify-between p-4 rounded-lg glass hover:bg-white/10 transition-colors text-left text-white pr-12"
                  >
                    <div className="min-w-0">
                      <p className="font-medium flex flex-wrap gap-x-3 gap-y-0.5">
                        {getSideNames(game).map((name, i) => (
                          <span
                            key={i}
                            className={result.winners.includes(i) ? 'text-green-400' : result.ended ? 'text-red-400' : ''}
                          >
                            {name} {game.scores[i]}
                          </span>
                        ))}
                      </p>
                      <p className="text-sm text-white/70">
                        {game.rounds?.length || 0} rounds
                        {hasMixedKinds && game.mode !== 'individual' && (isTwoHanded(game) ? ' · 2 player' : ' · Teams')}
                        {game.winMode === 'hands'
                          ? ` · Highest after ${game.targetHands || DEFAULT_TARGET_HANDS}`
                          : ''}
                        {game.startedAt && (
                          <> · {formatDate(game.startedAt)}</>
                        )}
                      </p>
                    </div>
                    {game.winner != null && (
                      <Trophy className="w-5 h-5 text-app-gold shrink-0" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setGameToDelete(game)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-lg text-white/50 hover:text-red-400 hover:bg-red-500/10 transition-colors"
                    aria-label="Delete game"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <ActionDialog
        open={!!gameToDelete}
        onClose={() => setGameToDelete(null)}
        title="Delete this game?"
        description={
          gameToDelete
            ? `Delete game (${getSideNames(gameToDelete).map((n, i) => `${n} ${gameToDelete.scores[i]}`).join(' - ')})${
                gameToDelete.startedAt ? ` from ${formatDate(gameToDelete.startedAt)}` : ''
              }? This cannot be undone.`
            : ''
        }
        actionLabel="Delete"
        onAction={handleConfirmDeleteGame}
        destructive
      />
    </div>
  )
}
