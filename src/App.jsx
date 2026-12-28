import { useEffect, useMemo, useState } from 'react'
import { loadDetector } from './detector.js'
import { evaluateHand } from './ngau.js'
import { isJoker } from './cards.js'
import { SPECIAL_INFO, SPECIAL_ORDER, clearSavedRules, decodeRules, loadRules, mergeRules, sameRules, saveRules } from './rules.js'
import HandPanel from './HandPanel.jsx'
import RulesMenu, { PayBands } from './RulesMenu.jsx'
import Guide from './Guide.jsx'
import Tally, { useTally } from './Tally.jsx'

// round: a fresh id every New round, so the same cards dealt again count as a new round in the points counter.
const emptyHand = () => ({ cards: [], photoUrl: null, boxes: [], message: '', round: Date.now() })

/** Rules from a shared link (#rules=...), if the page was opened from one. */
function rulesFromLink() {
    const match = window.location.hash.match(/rules=([0-9.]+)/)
    return match ? decodeRules(match[1]) : null
}

function forgetLink() {
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
}

/** Shown when someone opens a shared link whose rules differ from theirs. */
function SharedRulesBanner({ rules, onUse, onIgnore }) {
    return (
        <section className="shared">
            <h2>Use these house rules?</h2>
            <p>Someone shared their Ngau rules with you:</p>
            <ul>
                {SPECIAL_ORDER.map((key) => (
                    <li key={key}>
                        {SPECIAL_INFO[key].label}: {rules.specials[key].enabled ? `×${rules.specials[key].multiplier}` : 'not played'}
                    </li>
                ))}
                <li>Normal hands: <PayBands pointPays={rules.pointPays} /></li>
                <li>3 and 6 swap: {rules.swapThreeAndSix ? 'yes' : 'no'}</li>
                <li>Jokers: {rules.jokersInPlay ? 'played, fully wild' : 'not played'}</li>
            </ul>
            <div className="buttons">
                <button onClick={onUse}>Use these rules</button>
                <button className="secondary" onClick={onIgnore}>Keep mine</button>
            </div>
        </section>
    )
}

/** Evaluated hand, or null while it doesn't have exactly 5 different cards. */
function tryEvaluate(cards, rules) {
    if (cards.length !== 5) return null
    try {
        return evaluateHand(cards, rules)
    } catch {
        return null
    }
}

export default function App() {
    const [hand, setHand] = useState(emptyHand)
    const [rules, setRules] = useState(() => loadRules())
    const [showMenu, setShowMenu] = useState(false)
    const [showGuide, setShowGuide] = useState(false)
    const [showTally, setShowTally] = useState(false)
    const [tally, updateTally] = useTally()
    const [offeredRules, setOfferedRules] = useState(null)
    const [detector, setDetector] = useState('loading') // loading | ready | missing

    // A shared link: offer its rules, unless they are already the ones in use.
    useEffect(() => {
        const shared = rulesFromLink()
        if (window.location.hash) forgetLink()
        if (shared && !sameRules(shared, rules)) setOfferedRules(shared)
        // Only on opening the page.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [])

    useEffect(() => {
        loadDetector().then(() => setDetector('ready')).catch(() => setDetector('missing'))
    }, [])

    // Each scan's photo is kept in memory under a temporary URL; free the old one once it's replaced.
    useEffect(() => {
        const url = hand.photoUrl
        return () => { if (url) URL.revokeObjectURL(url) }
    }, [hand.photoUrl])

    const result = useMemo(() => tryEvaluate(hand.cards, rules), [hand.cards, rules])

    // Switching jokers off takes any out of the hand rather than leaving it unscorable.
    const dropJokersIfOff = (next) => {
        if (!next.jokersInPlay) setHand((current) => ({ ...current, cards: current.cards.filter((card) => !isJoker(card)) }))
    }
    const changeRules = (next) => {
        setRules(next)
        saveRules(next)
        dropJokersIfOff(next)
    }
    const resetRules = () => {
        clearSavedRules()
        const defaults = mergeRules(null)
        setRules(defaults)
        dropJokersIfOff(defaults)
    }

    if (showGuide) {
        return <div className="app"><Guide rules={rules} onClose={() => setShowGuide(false)} /></div>
    }

    return (
        <div className="app">
            <header className="top">
                <div>
                    <h1>Ngau Scanner</h1>
                    <span className={`status status-${detector}`}>
                        {{ loading: 'Loading card reader…', ready: 'Card reader ready', missing: 'No card reader - pick cards by hand' }[detector]}
                    </span>
                </div>
                <div className="top-buttons">
                    <button className="menu-button guide-button" onClick={() => setShowGuide(true)}>How to play</button>
                    <button className="menu-button" onClick={() => setShowMenu(true)} aria-label="House rules">☰</button>
                </div>
            </header>

            {offeredRules && (
                <SharedRulesBanner
                    rules={offeredRules}
                    onUse={() => { changeRules(offeredRules); setOfferedRules(null) }}
                    onIgnore={() => setOfferedRules(null)}
                />
            )}

            <HandPanel
                hand={hand}
                result={result}
                rules={rules}
                canScan={detector === 'ready'}
                jokersInPlay={rules.jokersInPlay}
                onChange={(changes) => setHand((current) => ({ ...current, ...changes }))}
                onClear={() => setHand(emptyHand())}
                tally={tally}
                updateTally={updateTally}
            />

            <Tally tally={tally} update={updateTally} isOpen={showTally} onOpen={() => setShowTally(true)} onClose={() => setShowTally(false)} />

            {showMenu && (
                <RulesMenu rules={rules} onChange={changeRules} onReset={resetRules} onClose={() => setShowMenu(false)} />
            )}
        </div>
    )
}
