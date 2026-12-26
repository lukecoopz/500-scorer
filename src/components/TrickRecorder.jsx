import * as Slider from '@radix-ui/react-slider'
import { Check } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SuitIcon } from '@/lib/suit-icons'
import { ACE_SUITS, MISERES, TRICKS_PER_ROUND, needsDefenderSplit, needsPartner } from '@/lib/game-rules'
import { getSideNames } from '@/lib/game-sides'

const upTo = (n) => Array.from({ length: n + 1 }, (_, i) => i)

const optionClass = (isSelected) =>
  `rounded-lg py-2 border transition-colors ${
    isSelected ? 'bg-app-selected border-app-selected text-foreground' : 'glass border-white/10 hover:bg-white/5 text-white'
  }`

function tricksHeading(game, suit) {
  if (MISERES[suit]) return `TRICKS WON BY ${MISERES[suit].solo ? 'CALLER' : 'CALLING SIDE'} (0 = bid made)`
  return game.mode === 'individual' ? "TRICKS WON BY CALLER'S SIDE" : 'TRICKS WON BY CALLER'
}

function PartnerPicker({ names, callerIndex, partnerIndex, calledAceSuit, onChange }) {
  return (
    <div>
      <h4 className="text-app-label text-xs font-medium mb-1.5">CALLED PARTNER</h4>
      <div className="grid grid-cols-2 gap-1.5">
        {names.map((name, i) =>
          i === callerIndex ? null : (
            <button
              key={i}
              type="button"
              onClick={() => onChange({ partnerIndex: i })}
              className={`px-2.5 text-sm font-medium truncate ${optionClass(partnerIndex === i)}`}
            >
              {name}
            </button>
          )
        )}
      </div>

      <h4 className="text-app-label text-xs font-medium mb-1.5 mt-2">ACE CALLED (OPTIONAL)</h4>
      <div className="grid grid-cols-4 gap-1.5">
        {ACE_SUITS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => onChange({ calledAceSuit: calledAceSuit === s ? undefined : s })}
            className={`flex items-center justify-center ${optionClass(calledAceSuit === s)}`}
            aria-label={`Ace of ${s}`}
          >
            <SuitIcon suit={s} size="md" />
          </button>
        ))}
      </div>
    </div>
  )
}

/** Three-team games: how the two defending teams shared the tricks the caller lost. Picking one sets the other. */
function DefenderSplit({ names, callerIndex, defendingTricks, defenderTricks, onChange }) {
  return (
    <div>
      <h4 className="text-app-label text-xs font-medium mb-1.5">
        WHO WON THE OTHER {defendingTricks} {defendingTricks === 1 ? 'TRICK' : 'TRICKS'}?
      </h4>
      {names.map((name, i) =>
        i === callerIndex ? null : (
          <div key={i} role="group" aria-label={`Tricks won by ${name}`} className="mb-1">
            <span className="text-xs text-white/70 uppercase truncate block">{name}</span>
            <div className="flex justify-between px-1">
              {upTo(defendingTricks).map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={defenderTricks?.[i] === n}
                  onClick={() =>
                    onChange(names.map((_, side) => (side === callerIndex ? null : side === i ? n : defendingTricks - n)))
                  }
                  className={`flex items-center justify-center w-6 h-6 text-xs rounded-full transition-colors ${
                    defenderTricks?.[i] === n ? 'bg-app-selected font-bold text-foreground' : 'text-white/70 hover:bg-white/10'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        )
      )}
    </div>
  )
}

/**
 * Records how the bid in `game.currentRound` went. `play` is `{ tricksWon, partnerIndex, calledAceSuit,
 * defenderTricks }`; `result` is its score, or null until everything needed has been picked.
 */
export default function TrickRecorder({ game, play, result, onChange, onEditBid, onConfirm, winNotice }) {
  const { callerIndex, suit, tricks } = game.currentRound
  const names = getSideNames(game)
  // A split only fits the number of tricks it was entered for.
  const setTricksWon = (tricksWon) => onChange({ tricksWon, defenderTricks: undefined })

  return (
    <div className="mt-3 space-y-2">
      <div className="flex items-center justify-between">
        <h4 className="text-app-label text-xs font-medium">{tricksHeading(game, suit)}</h4>
        <button type="button" onClick={onEditBid} className="text-xs text-white/60 hover:text-white underline underline-offset-2">
          Change bid
        </button>
      </div>
      {winNotice}

      {needsPartner(game, suit) && (
        <PartnerPicker
          names={names}
          callerIndex={callerIndex}
          partnerIndex={play.partnerIndex}
          calledAceSuit={play.calledAceSuit}
          onChange={onChange}
        />
      )}

      <div className="px-1">
        <Slider.Root
          className="relative flex items-center w-full h-8 touch-none"
          value={[play.tricksWon]}
          onValueChange={([v]) => setTricksWon(v)}
          min={0}
          max={TRICKS_PER_ROUND}
          step={1}
        >
          <Slider.Track className="relative h-1.5 flex-1 rounded-full bg-white/10">
            <Slider.Range className="absolute h-full rounded-full bg-white" />
          </Slider.Track>
          <Slider.Thumb className="block w-6 h-6 rounded-full bg-white shadow-md border border-app-border focus:outline-none focus:ring-2 focus:ring-app-label cursor-grab active:cursor-grabbing" />
        </Slider.Root>
        <div role="group" aria-label="Tricks won by the calling side" className="flex justify-between mt-0.5">
          {upTo(TRICKS_PER_ROUND).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setTricksWon(n)}
              className={`flex items-center justify-center w-6 h-6 text-xs rounded-full transition-colors
                ${n === play.tricksWon ? 'bg-white/20 font-bold text-white' : 'text-white/70'}
                ${!MISERES[suit] && n === tricks ? 'text-app-gold font-medium' : ''}
              `}
            >
              {n}
            </button>
          ))}
        </div>
      </div>

      {needsDefenderSplit(game, suit, play.tricksWon) && (
        <DefenderSplit
          names={names}
          callerIndex={callerIndex}
          defendingTricks={TRICKS_PER_ROUND - play.tricksWon}
          defenderTricks={play.defenderTricks}
          onChange={(defenderTricks) => onChange({ defenderTricks })}
        />
      )}

      {result && (
        <p className={`text-sm font-medium ${result.bidMade ? 'text-app-label' : 'text-destructive'}`}>
          {result.bidMade ? 'Bid Made!' : 'Bid Lost'}
        </p>
      )}

      <Button
        className="w-full py-4 rounded-xl bg-app-gold hover:bg-app-gold/90 text-app-on-accent disabled:opacity-50 disabled:cursor-not-allowed"
        onClick={onConfirm}
        disabled={!result}
      >
        <Check className="w-5 h-5 mr-2" />
        Confirm Round
      </Button>
    </div>
  )
}
