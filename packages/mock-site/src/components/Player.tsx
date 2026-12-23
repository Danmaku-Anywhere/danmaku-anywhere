import { type CSSProperties, type KeyboardEvent, useRef, useState } from 'react'
import { markers } from '../selectors'
import { useSettings } from '../SettingsProvider'
import { Icon } from './Icon'

const SEEK_STEP_SECONDS = 5

interface PlayerProps {
  src: string | undefined
  theater: boolean
  onToggleTheater: () => void
  onNext?: () => void
  loop: boolean
  onEnded?: () => void
}

function formatTime(seconds: number) {
  const whole = Math.floor(seconds)
  const minutes = Math.floor(whole / 60)
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`
}

function finiteOrZero(value: number) {
  return Number.isFinite(value) ? value : 0
}

function isControl(target: EventTarget) {
  return (
    target instanceof HTMLButtonElement || target instanceof HTMLInputElement
  )
}

export function Player({
  src,
  theater,
  onToggleTheater,
  onNext,
  loop,
  onEnded,
}: PlayerProps) {
  const { t } = useSettings()
  const frameRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(true)
  const [muted, setMuted] = useState(true)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)

  function togglePlay() {
    const video = videoRef.current
    if (!video) {
      return
    }
    if (video.paused) {
      void video.play()
    } else {
      video.pause()
    }
  }

  function toggleMute() {
    const video = videoRef.current
    if (!video) {
      return
    }
    video.muted = !video.muted
    setMuted(video.muted)
  }

  function seek(value: number) {
    const video = videoRef.current
    if (video) {
      video.currentTime = value
      setTime(value)
    }
  }

  function seekBy(delta: number) {
    const video = videoRef.current
    if (video) {
      seek(Math.min(Math.max(video.currentTime + delta, 0), duration))
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen()
      return
    }
    void frameRef.current?.requestFullscreen()
  }

  const shortcuts: Record<string, () => void> = {
    ' ': togglePlay,
    k: togglePlay,
    m: toggleMute,
    f: toggleFullscreen,
    t: onToggleTheater,
    ArrowLeft: () => seekBy(-SEEK_STEP_SECONDS),
    ArrowRight: () => seekBy(SEEK_STEP_SECONDS),
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return
    }
    if (isControl(event.target)) {
      return
    }
    const run = shortcuts[event.key]
    if (run) {
      event.preventDefault()
      run()
    }
  }

  const played = duration > 0 ? (time / duration) * 100 : 0
  const progress = { '--ms-played': `${played}%` } as CSSProperties

  return (
    <div
      ref={frameRef}
      className="ms-player"
      data-paused={playing ? undefined : ''}
      style={progress}
      tabIndex={0}
      onKeyDown={handleKeyDown}
    >
      <video
        ref={videoRef}
        {...markers.player}
        src={src}
        autoPlay
        muted={muted}
        playsInline
        loop={loop}
        onEnded={onEnded}
        onClick={togglePlay}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onDurationChange={(event) =>
          setDuration(finiteOrZero(event.currentTarget.duration))
        }
      />
      <button
        type="button"
        className="ms-big-play"
        tabIndex={-1}
        aria-hidden="true"
        onClick={togglePlay}
      >
        <Icon name="play" size={34} />
      </button>
      <div className="ms-progress-line" aria-hidden="true" />
      <div className="ms-controls">
        <input
          className="ms-seek"
          type="range"
          min={0}
          max={duration}
          step={0.1}
          value={time}
          aria-label={t.seek}
          onChange={(event) => seek(Number(event.currentTarget.value))}
        />
        <div className="ms-controls-row">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={playing ? t.pause : t.play}
            title={playing ? t.pause : t.play}
          >
            <Icon name={playing ? 'pause' : 'play'} />
          </button>
          {onNext && (
            <button
              type="button"
              onClick={onNext}
              aria-label={t.nextEpisode}
              title={t.nextEpisode}
            >
              <Icon name="next" />
            </button>
          )}
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? t.unmute : t.mute}
            title={muted ? t.unmute : t.mute}
          >
            <Icon name={muted ? 'muted' : 'volume'} />
          </button>
          <span className="ms-time">
            {formatTime(time)} <span>/ {formatTime(duration)}</span>
          </span>
          <span className="ms-spacer" />
          <button
            type="button"
            onClick={onToggleTheater}
            aria-label={t.theater}
            title={t.theater}
            aria-pressed={theater}
          >
            <Icon name="theater" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={t.fullscreen}
            title={t.fullscreen}
          >
            <Icon name="fullscreen" />
          </button>
        </div>
      </div>
    </div>
  )
}
