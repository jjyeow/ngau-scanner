import { useEffect, useRef, useState } from 'react'
import { payoutGroups } from './rules.js'
import { EMPTY_TALLY, addEntry, entryForHand, formatPoints, handKey as keyOf, loadTally, removeEntry, saveTally, setBet, total, undoLast } from './tally.js'

const POSITION_KEY = 'ngau.tally.button'
const BUTTON_SIZE = 64
const DRAG_THRESHOLD = 6 // px moved before a press counts as a drag, not a tap

function clampToScreen({ x, y }) {
    return {
        x: Math.min(Math.max(8, x), window.innerWidth - BUTTON_SIZE - 8),
        y: Math.min(Math.max(8, y), window.innerHeight - BUTTON_SIZE - 8),
    }
}

function loadPosition() {
    try {
        const saved = JSON.parse(localStorage.getItem(POSITION_KEY) || 'null')
        if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) return clampToScreen(saved)
    } catch {
        // fall through to the default
    }
    return clampToScreen({ x: window.innerWidth - BUTTON_SIZE - 16, y: window.innerHeight - BUTTON_SIZE - 96 })
}

/** The floating total. Drag it anywhere; tap it to open the counter. */
function FloatingButton({ amount, onTap }) {
    const [position, setPosition] = useState(loadPosition)
    const drag = useRef(null)

    useEffect(() => {
        const keepOnScreen = () => setPosition((current) => clampToScreen(current))
        window.addEventListener('resize', keepOnScreen)
        return () => window.removeEventListener('resize', keepOnScreen)
    }, [])

    const onPointerDown = (event) => {
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { startX: event.clientX, startY: event.clientY, from: position, moved: false }
    }
    const onPointerMove = (event) => {
        const d = drag.current
        if (!d) return
        const dx = event.clientX - d.startX
        const dy = event.clientY - d.startY
        if (!d.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD) return
        d.moved = true
        setPosition(clampToScreen({ x: d.from.x + dx, y: d.from.y + dy }))
    }
    const onPointerUp = () => {
        const d = drag.current
        drag.current = null
        if (!d) return
        if (d.moved) {
            setPosition((current) => {
                try { localStorage.setItem(POSITION_KEY, JSON.stringify(current)) } catch { /* not saved */ }
                return current
            })
        } else {
            onTap()
        }
    }

    return (
        <button
            className={`tally-fab ${amount > 0 ? 'up' : amount < 0 ? 'down' : ''}`}
            style={{ left: position.x, top: position.y }}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => { drag.current = null }}
            aria-label="Points counter"
        >
            <small>Points</small>
            <strong>{formatPoints(amount)}</strong>
        </button>
    )
}

const QUICK = [1, 2, 3, 5]

function timeOf(at) {
    return new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

/** The counter's saved state, and `update(change)` to change it and save in one go. */
export function useTally() {
    const [tally, setTally] = useState(loadTally)
    const update = (change) => setTally((current) => {
        const next = change(current)
        saveTally(next)
        return next
    })
    return [tally, update]
}

/**
 * Result buttons under the hand. A win or a tie is one tap: a win pays your own multiplier.
 * A loss asks which hand beat you first, since the loser pays the WINNER's multiplier.
 * Once counted they turn into "Added ✓ · Undo", so a hand isn't counted twice in one round;
 * `round` changes on every New round, so the same cards dealt again later count again.
 */
export function HandTallyButtons({ tally, update, hand, round, result, rules }) {
    const [askingLoss, setAskingLoss] = useState(false)
    const key = `${round}:${keyOf(hand)}`
    const added = entryForHand(tally, key)
    const amount = result.multiplier * tally.bet
    const what = `${result.name} ×${result.multiplier}`

    // A new hand or round starts with the plain buttons again.
    useEffect(() => setAskingLoss(false), [key])

    if (added) {
        return (
            <div className="hand-tally added">
                <span>{added.amount === 0 ? 'Tie added ✓' : `${formatPoints(added.amount)} added ✓`}</span>
                <button onClick={() => update((t) => removeEntry(t, added.id))}>Undo</button>
            </div>
        )
    }
    if (askingLoss) {
        // A better hand can't pay less than yours, so only your multiplier and up are offered.
        const choices = payoutGroups(rules).filter((group) => group.multiplier >= result.multiplier)
        return (
            <div className="hand-tally asking">
                <div className="asking-head">
                    <span>Lost to which hand?</span>
                    <button onClick={() => setAskingLoss(false)}>Cancel</button>
                </div>
                {choices.map(({ multiplier, hands }) => {
                    const loss = multiplier * tally.bet
                    return (
                        <button key={multiplier} className="lose-to"
                                onClick={() => update((t) => addEntry(t, -loss, `Lost ×${multiplier} · had ${what}`, key))}>
                            <b>−{loss}</b>
                            <span>×{multiplier} · {hands.join(', ')}</span>
                        </button>
                    )
                })}
            </div>
        )
    }
    // No Ngau can't win - it only ties or loses.
    const canWin = result.points > 0 || Boolean(result.special)
    return (
        <div className={`hand-tally ${canWin ? '' : 'no-win'}`}>
            {canWin && <button className="win" onClick={() => update((t) => addEntry(t, amount, `Won · ${what}`, key))}>Won +{amount}</button>}
            <button className="tie" onClick={() => update((t) => addEntry(t, 0, `Tie · ${what}`, key))}>Tie</button>
            <button className="lose" onClick={() => setAskingLoss(true)}>Lost…</button>
        </div>
    )
}

/**
 * A running count of points won and lost through the night: the floating total, and the sheet
 * it opens. The app holds the state (useTally) so the hand's result buttons can add to it too.
 */
export default function Tally({ tally, update, isOpen, onOpen, onClose }) {
    const [custom, setCustom] = useState('')

    const sum = total(tally)
    const customAmount = Number(custom)

    const addCustom = (sign) => {
        if (!(customAmount > 0)) return
        update((t) => addEntry(t, sign * customAmount, 'Custom'))
        setCustom('')
    }
    const resetAll = () => {
        if (window.confirm('Clear every entry and start the count from 0?')) update((t) => ({ ...EMPTY_TALLY, bet: t.bet }))
    }

    return (
        <>
            <FloatingButton amount={sum} onTap={onOpen} />

            {isOpen && (
                <div className="picker-backdrop" onClick={onClose}>
                    <div className="picker tally" onClick={(event) => event.stopPropagation()}>
                        <div className="picker-head">
                            <strong>Points counter</strong>
                            <div className="picker-actions"><button onClick={onClose}>Done</button></div>
                        </div>

                        <div className={`tally-total ${sum > 0 ? 'up' : sum < 0 ? 'down' : ''}`}>
                            <strong>{formatPoints(sum)}</strong>
                            <span>{tally.entries.length} {tally.entries.length === 1 ? 'round' : 'rounds'}</span>
                        </div>

                        <div className="tally-bet">
                            <span>Bet per hand</span>
                            <div className="stepper">
                                <button onClick={() => update((t) => setBet(t, t.bet - 1))} disabled={tally.bet <= 1}>−</button>
                                <input type="number" inputMode="decimal" min="0" value={tally.bet}
                                       onChange={(event) => update((t) => setBet(t, event.target.value))} />
                                <button onClick={() => update((t) => setBet(t, t.bet + 1))}>+</button>
                            </div>
                        </div>

                        <h3 className="tally-sub">Quick add</h3>
                        <div className="tally-quick">
                            {QUICK.map((n) => <button key={`+${n}`} className="win" onClick={() => update((t) => addEntry(t, n * t.bet, `Won ×${n}`))}>+{n * tally.bet}</button>)}
                            {QUICK.map((n) => <button key={`-${n}`} className="lose" onClick={() => update((t) => addEntry(t, -n * t.bet, `Lost ×${n}`))}>−{n * tally.bet}</button>)}
                        </div>
                        <div className="tally-custom">
                            <input type="number" inputMode="decimal" min="0" placeholder="Other amount" value={custom}
                                   onChange={(event) => setCustom(event.target.value)} />
                            <button className="win" disabled={!(customAmount > 0)} onClick={() => addCustom(1)}>+ Add</button>
                            <button className="lose" disabled={!(customAmount > 0)} onClick={() => addCustom(-1)}>− Take</button>
                        </div>

                        {tally.entries.length > 0 && (
                            <>
                                <h3 className="tally-sub">History</h3>
                                <ol className="tally-history">
                                    {[...tally.entries].reverse().map((entry, i) => (
                                        <li key={entry.id}>
                                            <span className="n">{tally.entries.length - i}</span>
                                            <span className="note">{entry.note || (entry.amount > 0 ? 'Won' : entry.amount < 0 ? 'Lost' : 'Tie')}<small>{timeOf(entry.at)}</small></span>
                                            <b className={entry.amount > 0 ? 'up' : entry.amount < 0 ? 'down' : ''}>{formatPoints(entry.amount)}</b>
                                            <button onClick={() => update((t) => removeEntry(t, entry.id))} aria-label="Delete entry">×</button>
                                        </li>
                                    ))}
                                </ol>
                                <div className="tally-footer">
                                    <button onClick={() => update(undoLast)}>Undo last</button>
                                    <button className="danger" onClick={resetAll}>Reset to 0</button>
                                </div>
                            </>
                        )}
                    </div>
                </div>
            )}
        </>
    )
}
