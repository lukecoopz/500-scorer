import { Button } from '@/components/ui/button'
import { SuitIcon } from '@/lib/suit-icons'
import { MISERES, TRICK_OPTIONS, TRICK_SUITS, getBidValue } from '@/lib/game-rules'

const cellClass = (isSelected, isLower) =>
  `rounded-md flex items-center border transition-colors ${
    isSelected ? 'bg-app-selected border-app-selected text-foreground' : 'glass border-white/10 hover:bg-white/5'
  } ${isLower ? 'opacity-30 grayscale' : ''}`

/** Suit x tricks grid plus the misères. `suit`/`tricks` are null until picked; picking the same bid again clears it. */
export default function BidForm({ suit, tricks, onSelect, onNext, winNotice }) {
  const bidValue = getBidValue(suit, tricks)
  const isLower = (value) => bidValue > 0 && value < bidValue

  return (
    <div className="mt-3 space-y-2">
      <div>
        <h4 className="text-app-label text-xs font-medium mb-1.5">CALL</h4>
        <div className="grid grid-cols-5 gap-1">
          {TRICK_OPTIONS.map((t) =>
            TRICK_SUITS.map((s) => {
              const value = getBidValue(s, t)
              const isSelected = suit === s && tricks === t
              return (
                <button
                  key={`${s}-${t}`}
                  type="button"
                  onClick={() => (isSelected ? onSelect(null, null) : onSelect(s, t))}
                  className={`flex-col justify-center py-1 ${cellClass(isSelected, isLower(value))}`}
                >
                  <span className="flex items-center gap-0.5 text-xs font-semibold">
                    {t}<SuitIcon suit={s} size="md" />
                  </span>
                  <span className="text-[9px] text-white/50 leading-tight">{value}</span>
                </button>
              )
            })
          )}
        </div>
        <div className="grid grid-cols-2 gap-1 mt-1">
          {Object.entries(MISERES).map(([s, { label, value }]) => (
            <button
              key={s}
              type="button"
              onClick={() => onSelect(suit === s ? null : s, null)}
              className={`justify-between px-2.5 py-1.5 ${cellClass(suit === s, isLower(value))}`}
            >
              <span className="text-xs font-medium">{label}</span>
              <span className="text-[11px] text-white/50">{value}</span>
            </button>
          ))}
        </div>
      </div>

      {winNotice}

      <Button
        className="w-full py-4 rounded-xl bg-app-green hover:bg-app-green/90 text-white disabled:opacity-50 disabled:cursor-not-allowed"
        onClick={onNext}
        disabled={!bidValue}
      >
        Next: Record Tricks{bidValue > 0 ? ` (${bidValue})` : ''}
      </Button>
    </div>
  )
}
