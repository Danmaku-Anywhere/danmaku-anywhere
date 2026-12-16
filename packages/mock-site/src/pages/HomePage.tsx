import {
  catalog,
  featuredEpisode,
  firstEpisode,
  seriesPath,
  watchPath,
} from '../catalog'
import { Link } from '../components/Link'
import { Poster } from '../components/Poster'
import { useSettings } from '../settings'
import { pick } from '../strings'

export function HomePage() {
  const { t, lang } = useSettings()
  const featured = featuredEpisode()
  const { show } = featured

  return (
    <main className="ms-container ms-home">
      <section className="ms-hero">
        <div className="ms-hero-text">
          <span className="ms-kicker">
            {t.airs(t.days[show.airDay], show.airTime)}
          </span>
          <h1>{pick(show.title, lang)}</h1>
          <p className="ms-synopsis">{pick(show.synopsis, lang)}</p>
          <div className="ms-hero-actions">
            <Link to={watchPath(featured)} className="ms-cta">
              {t.playEpisode}
            </Link>
            <Link to={seriesPath(show)} className="ms-button">
              {t.seriesDetails}
            </Link>
          </div>
        </div>
        <Link
          to={watchPath(featured)}
          className="ms-hero-art"
          aria-label={pick(show.title, lang)}
        >
          <Poster show={show} shape="landscape" />
        </Link>
      </section>

      <section className="ms-section">
        <h2>{t.continueWatching}</h2>
        <div className="ms-card-grid">
          {catalog.shows.slice(0, 4).map((item, index) => (
            <Link
              key={item.id}
              to={watchPath(firstEpisode(item))}
              className="ms-card"
            >
              <span className="ms-progress-art">
                <Poster show={item} shape="landscape" />
                <span
                  className="ms-progress"
                  style={{ width: `${20 + index * 20}%` }}
                />
              </span>
              <span className="ms-card-body">
                <strong>{pick(item.title, lang)}</strong>
                <span className="ms-muted">{t.episodeName(1)}</span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="ms-section">
        <h2>{t.schedule}</h2>
        <div className="ms-schedule">
          {t.days.map((day, dayIndex) => (
            <div key={day} className="ms-schedule-day">
              <strong>{day}</strong>
              {catalog.shows
                .filter(({ airDay }) => airDay === dayIndex)
                .map((item) => (
                  <Link
                    key={item.id}
                    to={seriesPath(item)}
                    className="ms-schedule-item"
                  >
                    <span className="ms-muted">{item.airTime}</span>
                    <span>{pick(item.title, lang)}</span>
                  </Link>
                ))}
            </div>
          ))}
        </div>
      </section>

      <section className="ms-section">
        <h2>{t.thisSeason}</h2>
        <div className="ms-poster-grid">
          {catalog.shows.map((item) => (
            <Link
              key={item.id}
              to={seriesPath(item)}
              className="ms-poster-card"
            >
              <Poster show={item} shape="portrait" />
              <strong>{pick(item.title, lang)}</strong>
              <span className="ms-muted">
                {t.parodyOf} {pick(item.parodyOf, lang)}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  )
}
