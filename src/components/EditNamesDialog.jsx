import { useState } from 'react'
import { Pencil } from 'lucide-react'
import ActionDialog from '@/components/ActionDialog'
import NameFields from '@/components/NameFields'
import { Button } from '@/components/ui/button'
import { hasPlayerSides, namesDraft, resolveNamesDraft } from '@/lib/game-sides'

/** Pencil button that edits the names of a game or group. `onSave` gets `{ names, members }` with blanks filled in. */
export default function EditNamesDialog({ owner, ownerLabel, onSave }) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState({ names: [] })

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        onClick={() => {
          setDraft(namesDraft(owner))
          setOpen(true)
        }}
        aria-label="Edit names"
      >
        <Pencil className="w-4 h-4" />
      </Button>
      <ActionDialog
        open={open}
        onClose={() => setOpen(false)}
        title="Edit names"
        description={`Change ${hasPlayerSides(owner) ? 'player' : 'team and player'} names for this ${ownerLabel}.`}
        actionLabel="Save"
        onAction={() => onSave(resolveNamesDraft(owner, draft))}
      >
        <NameFields draft={draft} onChange={setDraft} isPlayers={hasPlayerSides(owner)} />
      </ActionDialog>
    </>
  )
}
