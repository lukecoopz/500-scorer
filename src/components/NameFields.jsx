const inputClass =
  'w-full px-3 py-2 rounded-lg glass text-white placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-app-label'

const replaceAt = (list, index, value) => list.map((item, i) => (i === index ? value : item))

/** One team's player names. */
export function MemberInputs({ members, onChange }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {members.map((name, p) => (
        <input
          key={p}
          type="text"
          placeholder={`Player ${p + 1}`}
          value={name}
          onChange={(e) => onChange(replaceAt(members, p, e.target.value))}
          className={`${inputClass} text-sm`}
        />
      ))}
    </div>
  )
}

/** Edits a names draft (see `namesDraft`): every side's name, plus team members when the draft has them. */
export default function NameFields({ draft, onChange, isPlayers }) {
  return (
    <div className="space-y-4 py-2">
      {draft.names.map((name, i) => (
        <div key={i} className="space-y-2">
          <label className="text-xs font-medium text-app-label block">
            {isPlayers ? 'PLAYER' : 'TEAM'} {i + 1}
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => onChange({ ...draft, names: replaceAt(draft.names, i, e.target.value) })}
            className={inputClass}
          />
          {draft.members?.[i] && (
            <MemberInputs
              members={draft.members[i]}
              onChange={(row) => onChange({ ...draft, members: replaceAt(draft.members, i, row) })}
            />
          )}
        </div>
      ))}
    </div>
  )
}
