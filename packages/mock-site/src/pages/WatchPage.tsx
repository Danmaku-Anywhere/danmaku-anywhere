import { useState } from 'react'
import {
  catalog,
  type EpisodeRef,
  episodeTotal,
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

export function WatchPage({ current }: { current: EpisodeRef }) {
  const { t, lang } = useSettings()
  const [theater, setTheater] = useState(false)
  const { show, season, episode, number } = current
  const episodeTitle = episode.title[lang]
  const clipUrl = useClipUrl(episode.video)
  const src = clipUrl && `${clipUrl}#${show.id}-${season.number}-${number}`
  const episodeKey = `${show.id}-${season.number}-${number}`
  const others = catalog.shows.filter(({ id }) => id !== show.id).slice(0, 4)
  const next = nextEpisode(current)
  const nextPath = next ? watchPath(next) : undefined

  function playNext() {
    if (nextPath) {
      navigate(nextPath)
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
