import { useState } from 'react'
import { JOKERS, RANKS, SUITS, SUIT_SYMBOL, isJoker, isRed, rankOf, suitOf } from './cards.js'

/**
 * Picking cards by hand in two big taps: the rank, then the suit ("7", then "♥").
 * The hand so far sits on top; tap a card there to take it out.
 */
export default function CardPicker({ selected, disabled, showJokers, onToggle, onClear, onClose }) {
    const [rank, setRank] = useState(null)
    const isFull = selected.length >= 5
    const suitsPicked = (r) => SUITS.filter((suit) => selected.includes(r + suit))
    const freeJoker = JOKERS.find((code) => !selected.includes(code))
    const jokerCount = selected.filter(isJoker).length

    const pickSuit = (suit) => {
        onToggle(rank + suit)
        setRank(null) // ready for the next card
    }

    return (
        <div className="picker-backdrop" onClick={onClose}>
            <div className="picker" onClick={(event) => event.stopPropagation()}>
                <div className="picker-head">
                    <strong>{selected.length} / 5 cards</strong>
                    <div className="picker-actions">
                        <button className="secondary" disabled={selected.length === 0} onClick={() => { onClear(); setRank(null) }}>Clear</button>
                        <button onClick={onClose}>Done</button>
                    </div>
                </div>

                <div className="picker-tray">
                    {[0, 1, 2, 3, 4].map((slot) => {
                        const code = selected[slot]
                        if (!code) return <span key={slot} className="tray-slot" />
                        return (
                            <button key={code} className={`tray-card ${isRed(code) ? 'red' : ''}`} onClick={() => onToggle(code)} title="Tap to remove">
                                {isJoker(code) ? '🃏' : <>{rankOf(code)}<span>{SUIT_SYMBOL[suitOf(code)]}</span></>}
                            </button>
                        )
                    })}
                </div>

                <div className="rank-grid">
                    {RANKS.map((r) => {
                        const picked = suitsPicked(r)
                        return (
                            <button
                                key={r}
                                className={`rank-key ${rank === r ? 'on' : ''}`}
                                disabled={isFull && picked.length === 0}
                                onClick={() => setRank(rank === r ? null : r)}
                            >
                                {r}
                                {picked.length > 0 && (
                                    <small>{picked.map((suit) => <i key={suit} className={isRed(r + suit) ? 'red' : ''}>{SUIT_SYMBOL[suit]}</i>)}</small>
                                )}
                            </button>
                        )
                    })}
                    {showJokers && (
                        <button className="rank-key joker" disabled={!freeJoker || isFull} onClick={() => { onToggle(freeJoker); setRank(null) }}>
                            🃏{jokerCount > 0 && <small>{jokerCount} in</small>}
                        </button>
                    )}
                </div>

                <div className={`suit-step ${rank ? '' : 'idle'}`}>
                    <p>{rank ? <><b>{rank}</b> of …</> : 'Tap a rank, then its suit'}</p>
                    <div className="suit-row">
                        {SUITS.map((suit) => {
                            const code = rank ? rank + suit : null
                            const isPicked = code && selected.includes(code)
                            return (
                                <button
                                    key={suit}
                                    className={`suit-key ${['H', 'D'].includes(suit) ? 'red' : ''} ${isPicked ? 'on' : ''}`}
                                    disabled={!rank || disabled.has(code) || (isFull && !isPicked)}
                                    onClick={() => pickSuit(suit)}
                                >
                                    {SUIT_SYMBOL[suit]}
                                </button>
                            )
                        })}
                    </div>
                </div>
                {showJokers && <p className="joker-note">🃏 Joker is wild - counts as whatever card helps most.</p>}
            </div>
        </div>
    )
}
