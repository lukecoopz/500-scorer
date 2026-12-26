import { useState } from 'react'
import { ArrowLeftRight } from 'lucide-react'
import ActionDialog from '@/components/ActionDialog'
import NameFields from '@/components/NameFields'
import { Button } from '@/components/ui/button'
import { canConvertToTeams, canConvertToTwoHanded, getTeamConversionDefaults } from '@/lib/game-convert'

const COPY = {
  twoHanded: {
    title: 'Switch to a 2 player game?',
    description:
      'Each team becomes a single player. Nothing is deleted: all rounds, scores and history stay exactly as they are, and the team and member names are remembered so you can switch back.',
  },
  teams: {
    title: 'Switch to a team game?',
    description:
      'Each player becomes a team of two. Nothing is deleted: all rounds, scores and history stay exactly as they are, and you can switch back to 2 player at any time.',
  },
}

/** Button that switches a two-sided game between teams and 2 player. Renders nothing for other games. */
export default function ConvertModeDialog({ game, onConvert }) {
  const [open, setOpen] = useState(false)
  // Kept in state so the text does not flip to the opposite mode while the dialog closes.
  const [target, setTarget] = useState('twoHanded')
  const [draft, setDraft] = useState({ names: [] })

  const canBecomeTeams = canConvertToTeams(game)
  if (!canBecomeTeams && !canConvertToTwoHanded(game)) return null

  const handleOpen = () => {
    if (canBecomeTeams) {
      const { teams, members } = getTeamConversionDefaults(game)
      setTarget('teams')
      setDraft({ names: teams, members })
    } else {
      setTarget('twoHanded')
      setDraft({ names: [...game.teams] })
    }
    setOpen(true)
  }

  const handleConvert = () => {
    onConvert(target, target === 'teams' ? { teams: draft.names, members: draft.members } : { names: draft.names })
  }

  return (
    <>
      <Button variant="ghost" size="icon" onClick={handleOpen} aria-label="Change game mode">
        <ArrowLeftRight className="w-4 h-4" />
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title={COPY[target].title}
        description={COPY[target].description}
        actionLabel="Switch mode"
        onAction={handleConvert}
      >
        <p className="text-xs text-white/60">
          Keeps {game.rounds.length} {game.rounds.length === 1 ? 'round' : 'rounds'} · current score{' '}
          {game.teams.map((n, i) => `${n} ${game.scores[i]}`).join(' - ')}
        </p>
        <NameFields draft={draft} onChange={setDraft} isPlayers={target === 'twoHanded'} />
      </ActionDialog>
    </>
  )
}
