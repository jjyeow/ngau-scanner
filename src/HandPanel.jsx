import { useRef, useState } from 'react'
import { SUIT_SYMBOL, isJoker, isRed, label, rankOf, suitOf } from './cards.js'
import { detectCards } from './detector.js'
import CardPicker from './CardPicker.jsx'
import OtherWays from './OtherWays.jsx'
import { HandTallyButtons } from './Tally.jsx'
import LiveScanner, { canUseLiveCamera, prefersPhoto, setPrefersPhoto } from './LiveScanner.jsx'

/** A drawn playing card: rank and suit in the corner, a big suit in the middle. Tap removes it. */
function Card({ code, role, size, onTap }) {
    const joker = isJoker(code)
    const suit = joker ? '' : SUIT_SYMBOL[suitOf(code)]
    return (
        <button className={`card ${size || ''} ${isRed(code) ? 'red' : ''} ${joker ? 'joker' : ''} ${role || ''}`} onClick={onTap} title="Tap to remove">
            {joker ? <span className="pip">🃏</span> : (
                <>
                    <span className="corner">{rankOf(code)}<br />{suit}</span>
                    <span className="pip">{suit}</span>
                    <span className="corner flip">{rankOf(code)}<br />{suit}</span>
                </>
            )}
        </button>
    )
}

/** The photo with a box drawn round every card corner the model found. */
function BoxedPhoto({ url, boxes, size }) {
    return (
        <div className="photo">
            <img src={url} alt="Scanned hand" />
            <svg viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="none">
                {boxes.map((box, i) => (
                    <g key={i}>
                        <rect x={box.x} y={box.y} width={box.w} height={box.h} />
                        <text x={box.x} y={box.y - 6} style={{ fontSize: Math.max(size.width / 30, 14) }}>
                            {label(box.code)} {Math.round(box.confidence * 100)}%
                        </text>
                    </g>
                ))}
            </svg>
        </div>
    )
}

/** A small thumbnail of the scan, so the result stays in view; tap it to check the photo full size. */
function PhotoThumb({ url, boxes, size }) {
    const [isOpen, setIsOpen] = useState(false)
    if (!url || !size) return null
    return (
        <>
            <button className="photo-thumb" onClick={() => setIsOpen(true)}>
                <img src={url} alt="" />
                <span>Scanned photo<small>Tap to check what was read</small></span>
            </button>
            {isOpen && (
                <div className="photo-viewer" onClick={() => setIsOpen(false)}>
                    <BoxedPhoto url={url} boxes={boxes} size={size} />
                    <p>Tap anywhere to close</p>
                </div>
            )}
        </>
    )
}

const NONE = new Set()

export default function HandPanel({ hand, result, rules, canScan, jokersInPlay, onChange, onClear, tally, updateTally }) {
    const fileInput = useRef(null)
    const [isScanning, setIsScanning] = useState(false)
    const [photoSize, setPhotoSize] = useState(null)
    const [showPicker, setShowPicker] = useState(false)
    const [showWays, setShowWays] = useState(false)
    const [showLive, setShowLive] = useState(false)

    // The reader never sees jokers, so any picked by hand stay through a re-scan.
    const keptJokers = hand.cards.filter(isJoker)

    /** Puts what a scan read into the hand, and opens the picker if cards are still missing. */
    const applyScan = (scanned, photoUrl, boxes) => {
        const codes = [...scanned, ...keptJokers]
        let message = ''
        if (codes.length === 0) message = 'No cards found. Get closer so each corner shows, and try again in good light.'
        else if (codes.length > 5) message = `Found ${codes.length} cards - tap the extra ones to remove them.`
        else if (codes.length < 5) message = `Found ${codes.length} of 5 - add the missing ones${jokersInPlay ? ' (or a 🃏 joker)' : ''} with “Pick cards”.`
        onChange({ cards: codes, photoUrl, boxes, message })
        // Some cards read but not all: open the picker so the missing ones can be tapped straight in.
        if (codes.length > 0 && codes.length < 5) setShowPicker(true)
    }

    // Live camera where the browser allows it and the player hasn't turned it off; the phone's own
    // camera app otherwise.
    const [photoMode, setPhotoMode] = useState(prefersPhoto)
    const startScan = () => (canUseLiveCamera() && !photoMode ? setShowLive(true) : fileInput.current.click())
    const usePhotoInstead = () => {
        setShowLive(false)
        fileInput.current.click()
    }
    const cameraLooksWrong = () => {
        setPrefersPhoto(true)
        setPhotoMode(true)
        usePhotoInstead()
    }
    const tryLiveAgain = () => {
        setPrefersPhoto(false)
        setPhotoMode(false)
        setShowLive(true)
    }

    const onPhoto = async (event) => {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        setIsScanning(true)
        const url = URL.createObjectURL(file)
        try {
            const image = new Image()
            image.src = url
            await image.decode()
            setPhotoSize({ width: image.naturalWidth, height: image.naturalHeight })
            const { cards, boxes } = await detectCards(image)
            applyScan(cards.map((card) => card.code), url, boxes)
        } catch (error) {
            onChange({ message: `Could not read the photo (${error.message}).` })
        } finally {
            setIsScanning(false)
        }
    }

    const remove = (code) => onChange({ cards: hand.cards.filter((c) => c !== code), message: '' })
    // A Ngau hand is laid out like it's played: the 2 point cards on top, big, and the 3 Ngau cards under.
    const arranged = result && result.base.length === 3

    return (
        <section className="hand">
            <div className="hand-head">
                <h2>Your hand</h2>
                {result && <button className="ways-button" onClick={() => setShowWays(true)}>🔍 Other ways</button>}
            </div>

            <div className="buttons">
                <button disabled={!canScan || isScanning} onClick={startScan}>
                    {isScanning ? 'Reading cards…' : '📷 Scan cards'}
                </button>
                <button className="secondary" onClick={() => setShowPicker(true)}>Pick cards</button>
                <input ref={fileInput} type="file" accept="image/*" capture="environment" hidden onChange={onPhoto} />
            </div>
            {photoMode && canUseLiveCamera() && canScan && (
                <button className="link-button" onClick={tryLiveAgain}>Scanning with photos · try the live camera again</button>
            )}

            <PhotoThumb url={hand.photoUrl} boxes={hand.boxes} size={photoSize} />

            {hand.message && <p className="message">{hand.message}</p>}

            {arranged ? (
                <div className="table">
                    <div className="tier top">
                        <span className="tier-label">Points</span>
                        <div className="tier-cards">
                            {result.pointCards.map((code) => <Card key={code} code={code} role="points" size="big" onTap={() => remove(code)} />)}
                        </div>
                    </div>
                    <div className="tier bottom">
                        <span className="tier-label">Ngau 牛</span>
                        <div className="tier-cards">
                            {result.base.map((code) => <Card key={code} code={code} role="base" onTap={() => remove(code)} />)}
                        </div>
                    </div>
                </div>
            ) : (
                <div className="cards">
                    {hand.cards.map((code) => <Card key={code} code={code} onTap={() => remove(code)} />)}
                    {hand.cards.length === 0 && <span className="empty">No cards yet</span>}
                </div>
            )}

            {result && (
                <div className={`result ${result.points === 0 ? 'none' : ''} ${result.special ? 'special' : ''}`}>
                    <strong>{result.name}</strong>
                    <span className="times">×{result.multiplier}</span>
                    <HandTallyButtons tally={tally} update={updateTally} hand={hand.cards} round={hand.round} result={result} rules={rules} />
                    {Object.entries(result.jokerAs).map(([joker, card]) => (
                        <small key={joker}>🃏 plays as {label(card)}</small>
                    ))}
                </div>
            )}

            {(hand.cards.length > 0 || hand.photoUrl) && (
                <button className="new-round" onClick={onClear}>New round</button>
            )}

            {showLive && (
                <LiveScanner
                    need={5 - keptJokers.length}
                    onCancel={() => setShowLive(false)}
                    onUsePhoto={usePhotoInstead}
                    onCameraLooksWrong={cameraLooksWrong}
                    onDone={({ codes, photoUrl, boxes, size }) => {
                        setShowLive(false)
                        setPhotoSize(size)
                        applyScan(codes, photoUrl, boxes)
                    }}
                />
            )}

            {showWays && result && (
                <OtherWays cards={hand.cards} result={result} rules={rules} onClose={() => setShowWays(false)} />
            )}

            {showPicker && (
                <CardPicker
                    selected={hand.cards}
                    disabled={NONE}
                    showJokers={jokersInPlay}
                    onToggle={(code) => onChange({
                        cards: hand.cards.includes(code) ? hand.cards.filter((c) => c !== code) : [...hand.cards, code],
                        message: '',
                    })}
                    onClear={() => onChange({ cards: [], message: '' })}
                    onClose={() => setShowPicker(false)}
                />
            )}
        </section>
    )
}
