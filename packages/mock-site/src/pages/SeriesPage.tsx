import { useState } from 'react'
import { firstEpisode, type Show, watchPath } from '../catalog'
import { Link } from '../components/Link'
import { Poster } from '../components/Poster'
import { useSettings } from '../settings'
import { pick } from '../strings'

export function SeriesPage({ show }: { show: Show }) {
  const { t, lang } = useSettings()
  const [seasonNumber, setSeasonNumber] = useState(1)
  const season =
    show.seasons.find(({ number }) => number === seasonNumber) ??
    show.seasons[0]

  return (
    <main>
      <section className="ms-series-hero">
        <div className="ms-container ms-series-hero-row">
          <div className="ms-series-poster">
            <Poster show={show} shape="portrait" />
          </div>
          <div className="ms-series-text">
            <span className="ms-kicker">
              {t.airs(t.days[show.airDay], show.airTime)}
            </span>
            <h1>{pick(show.title, lang)}</h1>
            <p className="ms-muted">
              {t.parodyOf} {pick(show.parodyOf, lang)} ·{' '}
              {pick(show.studio, lang)} · {show.year}
            </p>
            <p className="ms-synopsis">{pick(show.synopsis, lang)}</p>
            <Link to={watchPath(firstEpisode(show))} className="ms-cta">
              {t.playEpisode}
            </Link>
          </div>
        </div>
      </section>
      <section className="ms-container ms-section">
        <div className="ms-tabs" role="tablist">
          {show.seasons.map((item) => (
            <button
              key={item.number}
              type="button"
              role="tab"
              className="ms-tab"
              aria-selected={item.number === season.number}
              onClick={() => setSeasonNumber(item.number)}
            >
              {t.seasonTab(item.number)}
            </button>
          ))}
        </div>
        <p className="ms-muted">{t.episodeCount(season.episodes.length)}</p>
        <div className="ms-card-grid">
          {season.episodes.map((episode, index) => (
            <Link
              key={index}
              to={watchPath({ show, season, episode, number: index + 1 })}
              className="ms-card"
            >
              <Poster show={show} shape="landscape" />
              <span className="ms-card-body">
                <span className="ms-muted">
                  S{season.number} · E{String(index + 1).padStart(2, '0')}
                </span>
                <strong>
                  {episode.title
                    ? pick(episode.title, lang)
                    : t.episodeName(index + 1)}
                </strong>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  )
}
