import { isJoker, isRed, label } from './cards.js'
import { allSplits } from './ngau.js'

function Chip({ code, tone }) {
    return <span className={`mini-card ${isRed(code) ? 'red' : ''} ${isJoker(code) ? 'joker' : ''} ${tone}`}>{label(code)}</span>
}

/** "1 + 3→6 + 3", with a swapped 3/6 written as from→to. */
function Sum({ terms }) {
    return terms.map((term, i) => (
        <span key={i}>{i > 0 && ' + '}{term.swapped ? <b>{term.value === 6 ? 3 : 6}→{term.value}</b> : term.value}</span>
    ))
}

const sameCards = (a, b) => a.length === b.length && a.every((code) => b.includes(code))

/**
 * Every way to split the hand, with the sums worked out, so people can learn how the
 * count works and see why the app picked the split it did.
 */
export default function OtherWays({ cards, result, rules, onClose }) {
    const isChosen = (split) => sameCards(split.base, result.base)
    const splits = allSplits(cards, rules, result.jokerAs)
    // The split the app shows goes first, even when another split ties with it.
    splits.sort((a, b) => isChosen(b) - isChosen(a))
    const working = splits.filter((split) => split.makesNgau)
    const failing = splits.filter((split) => !split.makesNgau)
    const jokers = Object.entries(result.jokerAs)

    return (
        <div className="picker-backdrop" onClick={onClose}>
            <div className="picker ways" onClick={(event) => event.stopPropagation()}>
                <div className="picker-head">
                    <strong>All 10 ways to split</strong>
                    <div className="picker-actions"><button onClick={onClose}>Done</button></div>
                </div>
                <p className="ways-intro">
                    Pick any 3 cards for the bottom. If they make 10, 20 or 30, the other 2 are your points
                    (last digit only).
                </p>
                {result.special === 'fiveDukes' && (
                    <p className="ways-note">All picture cards: <b>Five Dukes</b> beats every split below.</p>
                )}
                {jokers.map(([joker, card]) => (
                    <p key={joker} className="ways-note">🃏 is counted as {label(card)}, the card that helps most.</p>
                ))}

                {working.map((split, i) => {
                    const chosen = result.special !== 'fiveDukes' && isChosen(split)
                    return (
                        <div key={i} className={`way ${chosen ? 'chosen' : ''}`}>
                            <div className="way-head">
                                <strong>{split.name}</strong>
                                {chosen && <span className="pill small">Best</span>}
                                <b className="way-times">×{split.multiplier}</b>
                            </div>
                            <div className="way-cards">
                                <span className="mini-row">{split.base.map((code) => <Chip key={code} code={code} tone="base" />)}</span>
                                <span className="way-bar" />
                                <span className="mini-row">{split.pointCards.map((code) => <Chip key={code} code={code} tone="points" />)}</span>
                            </div>
                            <div className="way-sums">
                                <span><Sum terms={split.baseTerms} /> = {split.baseSum} ✓</span>
                                <span><Sum terms={split.pointTerms} /> = {split.pointSum}{split.pointSum >= 10 && ` → ${split.points % 10}`}</span>
                            </div>
                        </div>
                    )
                })}

                {failing.length > 0 && (
                    <>
                        <h3 className="ways-sub">
                            {working.length === 0 ? 'No split works - this hand is No Ngau' : `${failing.length} that don't make a Ngau`}
                        </h3>
                        {failing.map((split, i) => (
                            <div key={i} className="way miss">
                                <span className="mini-row">{split.base.map((code) => <Chip key={code} code={code} tone="" />)}</span>
                                <span className="way-miss-sum"><Sum terms={split.baseTerms} /> = {split.baseSum} ✗</span>
                            </div>
                        ))}
                    </>
                )}
            </div>
        </div>
    )
}
