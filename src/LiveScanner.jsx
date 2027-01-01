import { useEffect, useRef, useState } from 'react'
import { SUIT_SYMBOL, isRed, label, rankOf, suitOf } from './cards.js'
import { detectCards, readsOnCpu } from './detector.js'

// How carefully a card is taken. Raise these to make it slower and surer, lower them to make it quicker.
// A card is taken only once it has been read in HITS_TO_LOCK of the last WINDOW frames, each time at
// LOCK_CONFIDENCE or more - a steady view of about a second. A misread that flickers in now and then
// never builds up enough.
const WINDOW = 8
const HITS_TO_LOCK = 5
const LOCK_CONFIDENCE = 0.6
// Once all the cards are found, wait this long before going back to the hand - a moment to spot a
// wrong one and tap it out, which cancels. With fewer found it never goes on by itself.
const FINISH_DELAY_MS = 1200
// Pause between frames. Reading flat out gives no better results and makes the phone hot.
// Longer on phones that read on the CPU (iPhone, iPad, Android - see detector.js): room to breathe.
const FRAME_GAP_MS = readsOnCpu() ? 150 : 120

// Remembered when the player says the live camera looks wrong, so Scan goes straight to the phone's
// own camera app next time. "Try the live camera again" on the hand clears it.
const PREFER_PHOTO_KEY = 'ngau.preferPhoto'
export const prefersPhoto = () => {
    try { return localStorage.getItem(PREFER_PHOTO_KEY) === '1' } catch { return false }
}
export const setPrefersPhoto = (yes) => {
    try { yes ? localStorage.setItem(PREFER_PHOTO_KEY, '1') : localStorage.removeItem(PREFER_PHOTO_KEY) } catch { /* private mode */ }
}

/** Whether this browser can show the camera inside the page (needs https, or localhost). */
export const canUseLiveCamera = () => Boolean(navigator.mediaDevices?.getUserMedia)

/**
 * The camera, live, inside the app. Frames are read a few times a second; a card is taken once it
 * has been read steadily (see WINDOW), and stays taken while the phone moves, so corners can be
 * caught one at a time. When all `need` cards are found reading stops, and it goes back to the
 * hand by itself after FINISH_DELAY_MS. With fewer, the player taps Use. onDone gets { codes, photoUrl, boxes, size }.
 */
export default function LiveScanner({ need, onDone, onCancel, onUsePhoto, onCameraLooksWrong }) {
    const video = useRef(null)
    const [error, setError] = useState('')
    const [boxes, setBoxes] = useState([])
    const [size, setSize] = useState(null)
    const [locked, setLocked] = useState([])
    const lockedRef = useRef([])
    const ignored = useRef(new Set())
    const lastBoxes = useRef([])
    const finished = useRef(false)

    // Start the back camera, and read frames one after another for as long as it's open.
    useEffect(() => {
        let stream = null
        let stopped = false
        const recent = [] // the cards read in each of the last WINDOW frames

        const readFrames = async () => {
            const element = video.current
            while (!stopped) {
                // All found: stop reading, so nothing changes while the player checks them.
                const isFull = lockedRef.current.length >= need
                if (!isFull && !document.hidden && element.readyState >= 2 && element.videoWidth) {
                    try {
                        const found = await detectCards(element)
                        if (stopped) break
                        lastBoxes.current = found.boxes
                        setBoxes(found.boxes)
                        recent.push(new Set(found.cards.filter((card) => card.confidence >= LOCK_CONFIDENCE).map((card) => card.code)))
                        if (recent.length > WINDOW) recent.shift()
                        let next = lockedRef.current
                        for (const code of recent[recent.length - 1]) {
                            if (ignored.current.has(code) || next.includes(code) || next.length >= need) continue
                            const hits = recent.filter((frame) => frame.has(code)).length
                            if (hits >= HITS_TO_LOCK) next = [...next, code]
                        }
                        if (next !== lockedRef.current) {
                            lockedRef.current = next
                            setLocked(next)
                        }
                    } catch (reason) {
                        // A bad frame is skipped; the next one is read.
                        console.warn('Live scan frame failed', reason)
                    }
                }
                await new Promise((resolve) => setTimeout(resolve, FRAME_GAP_MS))
            }
        }

        navigator.mediaDevices.getUserMedia({
            // 720p, not 1080p: the model shrinks every frame to 640 anyway, and some Android phones
            // hand Chrome a full-HD mode that it draws as a grid of white stripes.
            video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
            audio: false,
        }).then(async (media) => {
            stream = media
            if (stopped) return media.getTracks().forEach((track) => track.stop())
            const element = video.current
            element.srcObject = media
            await element.play()
            setSize({ width: element.videoWidth, height: element.videoHeight })
            readFrames()
        }).catch((reason) => {
            setError(reason?.name === 'NotAllowedError'
                ? 'Camera access was blocked. Allow the camera for this site, or take a photo instead.'
                : 'Could not open the camera. Take a photo instead.')
        })

        return () => {
            stopped = true
            stream?.getTracks().forEach((track) => track.stop())
        }
    }, [need])

    // The current frame as a still, for the thumbnail and the "check what was read" view.
    const finish = () => {
        if (finished.current) return
        finished.current = true
        const element = video.current
        const codes = lockedRef.current
        if (!element?.videoWidth) return onDone({ codes, photoUrl: null, boxes: [], size: null })
        const canvas = document.createElement('canvas')
        canvas.width = element.videoWidth
        canvas.height = element.videoHeight
        canvas.getContext('2d').drawImage(element, 0, 0)
        const frameBoxes = lastBoxes.current
        const size = { width: canvas.width, height: canvas.height }
        canvas.toBlob((blob) => {
            canvas.width = 0 // let the phone free the full-size still straight away
            onDone({ codes, photoUrl: blob ? URL.createObjectURL(blob) : null, boxes: frameBoxes, size })
        }, 'image/jpeg', 0.85)
    }

    const isComplete = locked.length >= need
    useEffect(() => {
        if (!isComplete) return
        const timer = setTimeout(finish, FINISH_DELAY_MS)
        return () => clearTimeout(timer) // a card tapped out in the meantime cancels it
        // finish reads refs only.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isComplete])

    const unlock = (code) => {
        ignored.current.add(code) // a misread taken out stays out for this scan
        lockedRef.current = lockedRef.current.filter((c) => c !== code)
        setLocked(lockedRef.current) // and reading carries on, if it had stopped with all found
    }

    return (
        <div className="live">
            <div className="live-view">
                <video ref={video} playsInline muted autoPlay />
                {size && (
                    <svg viewBox={`0 0 ${size.width} ${size.height}`} preserveAspectRatio="xMidYMid slice">
                        {boxes.map((box, i) => (
                            <rect key={i} x={box.x} y={box.y} width={box.w} height={box.h}
                                  className={locked.includes(box.code) ? 'taken' : ''} />
                        ))}
                    </svg>
                )}
                {error && <div className="live-error"><p>{error}</p><button onClick={onUsePhoto}>Take a photo</button></div>}
                {!error && (
                    <p className="live-hint">
                        {isComplete ? 'All found ✓ - tap a wrong card to take it out' : 'Hold steady over your cards - each corner in view, close up'}
                    </p>
                )}
                {!error && (
                    <button className="live-wrong" onClick={onCameraLooksWrong}>Camera looks wrong? Use photo instead</button>
                )}
            </div>

            <div className="live-panel">
                <div className="picker-tray">
                    {Array.from({ length: need }, (_, slot) => {
                        const code = locked[slot]
                        if (!code) return <span key={slot} className="tray-slot" />
                        return (
                            <button key={code} className={`tray-card ${isRed(code) ? 'red' : ''}`} onClick={() => unlock(code)} title={`Take out ${label(code)}`}>
                                {rankOf(code)}<span>{SUIT_SYMBOL[suitOf(code)]}</span>
                            </button>
                        )
                    })}
                </div>
                <p className="live-count">{locked.length} of {need} found{locked.length > 0 && ' · tap a wrong card to take it out'}</p>
                <div className="live-actions">
                    <button className="secondary" onClick={onCancel}>Cancel</button>
                    <button className="secondary" onClick={onUsePhoto}>Take photo</button>
                    <button className={isComplete ? 'ready' : ''} onClick={finish} disabled={locked.length === 0}>Use {locked.length || ''}</button>
                </div>
            </div>
        </div>
    )
}
