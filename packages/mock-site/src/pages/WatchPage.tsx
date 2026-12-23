import { useState } from 'react'
import {
  catalog,
  type EpisodeRef,
  episodeTotal,
  episodeVideos,
  firstEpisode,
  nextEpisode,
  seriesPath,
  watchPath,
} from '../catalog'
import { Comments } from '../components/Comments'
import { Icon } from '../components/Icon'
import { Link } from '../components/Link'
import { Player } from '../components/Player'
import { Poster } from '../components/Poster'
import { episodeComments } from '../episodeComments'
import { navigate } from '../router'
import { markers } from '../selectors'
import { useSettings } from '../SettingsProvider'
import { useClipUrl } from '../useClipUrl'

interface WatchPageProps {
  current: EpisodeRef
  part: number
}

export function WatchPage({ current, part }: WatchPageProps) {
  const { t, lang } = useSettings()
  const [theater, setTheater] = useState(false)
  const { show, season, episode, number } = current
  const episodeTitle = episode.title[lang]
  const parts = episodeVideos(episode)
  const split = parts.length > 1
  const clipUrl = useClipUrl(parts[part - 1])
  const episodeKey = `${show.id}-${season.number}-${number}`
  const videoKey = split ? `${episodeKey}-part${part}` : episodeKey
  const src = clipUrl && `${clipUrl}#${videoKey}`
  const others = catalog.shows.filter(({ id }) => id !== show.id).slice(0, 4)
  const next = nextEpisode(current)
  const nextPath = next ? watchPath(next) : undefined

  function playNext() {
    if (nextPath) {
      navigate(nextPath)
    }
  }

  function playNextPart() {
    if (part < parts.length) {
      navigate(watchPath(current, part + 1))
    }
  }

  return (
    <main
      className={
        theater ? 'ms-container ms-watch ms-theater' : 'ms-container ms-watch'
      }
    >
      <div className="ms-watch-main">
        <Player
          src={src}
          theater={theater}
          onToggleTheater={() => setTheater(!theater)}
          onNext={nextPath ? playNext : undefined}
          loop={!split}
          onEnded={playNextPart}
        />
        <div className="ms-watch-info">
          <div className="ms-watch-heading">
            <div className="ms-watch-names">
              <h1 className="ms-watch-title">
                <Link to={seriesPath(show)}>
                  <span {...markers.title}>{show.title[lang]}</span>
                </Link>
              </h1>
              <EpisodeLine
                season={season.number}
                episode={number}
                title={episodeTitle}
              />
            </div>
            <div className="ms-watch-actions">
              {nextPath && (
                <Link to={nextPath} className="ms-cta">
                  <Icon name="next" size={18} />
                  {t.nextEpisode}
                </Link>
              )}
              <Link to={seriesPath(show)} className="ms-button">
                {t.seriesDetails}
              </Link>
            </div>
          </div>
          {split && (
            <PartTabs current={current} part={part} count={parts.length} />
          )}
          <p className="ms-meta">
            <span>{show.year}</span>
            <span>{t.airs(t.days[show.airDay], show.airTime)}</span>
          </p>
          <p className="ms-episode-synopsis">{episode.synopsis[lang]}</p>
          <p className="ms-synopsis">{show.synopsis[lang]}</p>
        </div>
        <Comments
          key={episodeKey}
          initial={episodeComments(show.id, season.number, number, lang)}
        />
      </div>
      <aside className="ms-watch-side">
        <section className="ms-panel">
          <div className="ms-panel-head">
            <h2>{t.episodes}</h2>
            <span className="ms-muted">
              {t.episodeCount(season.episodes.length)}
            </span>
          </div>
          <SeasonTabs current={current} />
          <div className="ms-episode-list">
            {season.episodes.map((item, index) => (
              <EpisodeRow
                key={index}
                target={{ show, season, episode: item, number: index + 1 }}
                playing={index + 1 === number}
              />
            ))}
          </div>
        </section>
        <section className="ms-recommended">
          <h2>{t.recommended}</h2>
          {others.map((other) => (
            <Link
              key={other.id}
              to={watchPath(firstEpisode(other))}
              className="ms-recommended-item"
            >
              <span className="ms-thumb">
                <Poster show={other} shape="landscape" />
              </span>
              <span className="ms-recommended-text">
                <strong>{other.title[lang]}</strong>
                <span className="ms-muted">
                  {t.episodeCount(episodeTotal(other))}
                </span>
              </span>
            </Link>
          ))}
        </section>
      </aside>
    </main>
  )
}

function EpisodeRow({
  target,
  playing,
}: {
  target: EpisodeRef
  playing: boolean
}) {
  const { t, lang } = useSettings()
  const { episode, number } = target
  const partCount = episodeVideos(episode).length
  return (
    <Link
      to={watchPath(target)}
      className="ms-episode"
      aria-current={playing ? 'page' : undefined}
    >
      <span className="ms-episode-number">
        {String(number).padStart(2, '0')}
      </span>
      <span className="ms-episode-text">
        <strong>{episode.title[lang]}</strong>
        <span className="ms-muted">
          {playing ? t.nowPlaying : t.episodeName(number)}
          {partCount > 1 && ` · ${t.partCount(partCount)}`}
        </span>
      </span>
      {playing && (
        <span className="ms-bars" aria-hidden="true">
          <i />
          <i />
          <i />
        </span>
      )}
    </Link>
  )
}

interface EpisodeLineProps {
  season: number
  episode: number
  title: string
}

// One element shape in both languages, so a language switch only changes
// text and the extension keeps the season and episode nodes it found.
function EpisodeLine({ season, episode, title }: EpisodeLineProps) {
  const { t } = useSettings()
  const suffix = title ? ` · ${title}` : ''
  return (
    <p className="ms-episode-line">
      {t.seasonPrefix}
      <span {...markers.season}>{season}</span>
      {t.seasonSuffix}
      <span {...markers.episode}>{episode}</span>
      {t.episodeSuffix}
      {suffix}
    </p>
  )
}

interface PartTabsProps {
  current: EpisodeRef
  part: number
  count: number
}

function PartTabs({ current, part, count }: PartTabsProps) {
  const { t } = useSettings()
  const numbers = Array.from({ length: count }, (_, index) => index + 1)
  return (
    <nav className="ms-tabs" aria-label={t.parts}>
      {numbers.map((number) => (
        <Link
          key={number}
          to={watchPath(current, number)}
          className="ms-tab"
          aria-current={number === part ? 'page' : undefined}
        >
          {t.part(number)}
        </Link>
      ))}
    </nav>
  )
}

function SeasonTabs({ current }: { current: EpisodeRef }) {
  const { t } = useSettings()
  const { show, season } = current
  if (show.seasons.length < 2) {
    return null
  }
  return (
    <nav className="ms-tabs" aria-label={t.episodes}>
      {show.seasons.map((item) => (
        <Link
          key={item.number}
          to={watchPath({
            show,
            season: item,
            episode: item.episodes[0],
            number: 1,
          })}
          className="ms-tab"
          aria-current={item.number === season.number ? 'page' : undefined}
        >
          {t.seasonTab(item.number)}
        </Link>
      ))}
    </nav>
  )
}
