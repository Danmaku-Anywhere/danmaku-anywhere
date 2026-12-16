import { useRef, useState } from 'react'
import { markers } from '../selectors'
import { useSettings } from '../SettingsProvider'
import { Icon } from './Icon'

interface PlayerProps {
  src: string
  theater: boolean
  onToggleTheater: () => void
}

function formatTime(seconds: number) {
  const whole = Math.floor(seconds)
  const minutes = Math.floor(whole / 60)
  return `${minutes}:${String(whole % 60).padStart(2, '0')}`
}

function finiteOrZero(value: number) {
  return Number.isFinite(value) ? value : 0
}

export function Player({ src, theater, onToggleTheater }: PlayerProps) {
  const { t } = useSettings()
  const frameRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)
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
    }
  }

  function toggleFullscreen() {
    if (document.fullscreenElement) {
      void document.exitFullscreen()
      return
    }
    void frameRef.current?.requestFullscreen()
  }

  return (
    <div ref={frameRef} className="ms-player">
      <video
        ref={videoRef}
        {...markers.player}
        src={src}
        autoPlay
        muted={muted}
        playsInline
        loop
        onClick={togglePlay}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(event) => setTime(event.currentTarget.currentTime)}
        onDurationChange={(event) =>
          setDuration(finiteOrZero(event.currentTarget.duration))
        }
      />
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
          >
            <Icon name={playing ? 'pause' : 'play'} />
          </button>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? t.unmute : t.mute}
          >
            <Icon name={muted ? 'muted' : 'volume'} />
          </button>
          <span className="ms-time">
            {formatTime(time)} / {formatTime(duration)}
          </span>
          <span className="ms-spacer" />
          <button
            type="button"
            onClick={onToggleTheater}
            aria-label={t.theater}
            aria-pressed={theater}
          >
            <Icon name="theater" />
          </button>
          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={t.fullscreen}
          >
            <Icon name="fullscreen" />
          </button>
        </div>
      </div>
    </div>
  )
}
