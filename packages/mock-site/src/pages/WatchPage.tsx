import { useState } from 'react'
import {
  catalog,
  type EpisodeRef,
  firstEpisode,
  seriesPath,
  watchPath,
} from '../catalog'
import { Link } from '../components/Link'
import { Player } from '../components/Player'
import { Poster } from '../components/Poster'
import { markers } from '../selectors'
import { useSettings } from '../SettingsProvider'
import { videos } from '../videos'

export function WatchPage({ current }: { current: EpisodeRef }) {
  const { t, lang } = useSettings()
  const [theater, setTheater] = useState(false)
  const { show, season, episode, number } = current
  const episodeTitle = episode.title ? episode.title[lang] : ''
  const src = `${videos[episode.video]}#${show.id}-${season.number}-${number}`
  const others = catalog.shows.filter(({ id }) => id !== show.id).slice(0, 4)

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
        />
        <div className="ms-watch-info">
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
          <p className="ms-muted">
            {t.parodyOf} {show.parodyOf[lang]} · {show.studio[lang]} ·{' '}
            {show.year}
          </p>
          <p className="ms-synopsis">{show.synopsis[lang]}</p>
        </div>
        <section className="ms-comments">
          <h2>{t.comments}</h2>
          {t.sampleComments.map(([name, text]) => (
            <div key={name} className="ms-comment">
              <span className="ms-avatar" aria-hidden="true">
                {name.slice(0, 1).toUpperCase()}
              </span>
              <div>
                <strong>{name}</strong>
                <p>{text}</p>
              </div>
            </div>
          ))}
        </section>
      </div>
      <aside className="ms-watch-side">
        <section className="ms-panel">
          <div className="ms-panel-head">
            <h2>{t.episodes}</h2>
            <span className="ms-muted">
              {t.airs(t.days[show.airDay], show.airTime)}
            </span>
          </div>
          <SeasonTabs current={current} />
          <div className="ms-episode-grid">
            {season.episodes.map((item, index) => (
              <Link
                key={index}
                to={watchPath({
                  show,
                  season,
                  episode: item,
                  number: index + 1,
                })}
                className="ms-episode"
                aria-current={index + 1 === number ? 'page' : undefined}
                aria-label={t.episodeName(index + 1)}
              >
                {index + 1}
              </Link>
            ))}
          </div>
        </section>
        <section className="ms-up-next">
          <h2>{t.upNext}</h2>
          {others.map((other) => (
            <Link
              key={other.id}
              to={watchPath(firstEpisode(other))}
              className="ms-up-next-item"
            >
              <Poster show={other} shape="landscape" />
              <span>
                <strong>{other.title[lang]}</strong>
                <span className="ms-muted">{t.seasonTab(1)}</span>
              </span>
            </Link>
          ))}
        </section>
      </aside>
    </main>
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
