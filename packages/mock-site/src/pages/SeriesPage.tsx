import { useState } from 'react'
import { episodeTotal, firstEpisode, type Show, watchPath } from '../catalog'
import { Icon } from '../components/Icon'
import { Link } from '../components/Link'
import { Poster } from '../components/Poster'
import { useSettings } from '../SettingsProvider'

export function SeriesPage({ show }: { show: Show }) {
  const { t, lang } = useSettings()
  const [seasonNumber, setSeasonNumber] = useState(1)
  const season =
    show.seasons.find(({ number }) => number === seasonNumber) ??
    show.seasons[0]

  return (
    <main>
      <section className="ms-series-hero">
        <div className="ms-series-backdrop">
          <Poster show={show} shape="landscape" />
        </div>
        <div className="ms-container ms-series-hero-row">
          <div className="ms-series-poster">
            <Poster show={show} shape="portrait" />
          </div>
          <div className="ms-series-text">
            <span className="ms-kicker">
              {t.airs(t.days[show.airDay], show.airTime)}
            </span>
            <h1>{show.title[lang]}</h1>
            <p className="ms-meta">
              <span>{show.studio[lang]}</span>
              <span>{show.year}</span>
              <span>{t.episodeCount(episodeTotal(show))}</span>
            </p>
            <p className="ms-synopsis">{show.synopsis[lang]}</p>
            <Link to={watchPath(firstEpisode(show))} className="ms-cta">
              <Icon name="play" size={18} />
              {t.playEpisode}
            </Link>
          </div>
        </div>
      </section>
      <section className="ms-container ms-section">
        <div className="ms-section-head">
          <h2>{t.episodes}</h2>
          <span className="ms-muted">
            {t.episodeCount(season.episodes.length)}
          </span>
        </div>
        {show.seasons.length > 1 && (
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
        )}
        <div className="ms-card-grid ms-episode-cards">
          {season.episodes.map((episode, index) => (
            <Link
              key={index}
              to={watchPath({ show, season, episode, number: index + 1 })}
              className="ms-card"
            >
              <span className="ms-thumb">
                <Poster show={show} shape="landscape" />
                <span className="ms-thumb-number">
                  {String(index + 1).padStart(2, '0')}
                </span>
                <span className="ms-thumb-play">
                  <Icon name="play" size={22} />
                </span>
              </span>
              <span className="ms-card-body">
                <strong>
                  {episode.title
                    ? episode.title[lang]
                    : t.episodeName(index + 1)}
                </strong>
                <span className="ms-muted">
                  {t.seasonTab(season.number)} · {t.episodeName(index + 1)}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  )
}
