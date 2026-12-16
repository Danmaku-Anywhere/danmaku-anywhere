import {
  catalog,
  episodeTotal,
  featuredEpisode,
  firstEpisode,
  seriesPath,
  watchPath,
} from '../catalog'
import { Icon } from '../components/Icon'
import { Link } from '../components/Link'
import { Poster } from '../components/Poster'
import { useSettings } from '../SettingsProvider'

export function HomePage() {
  const { t, lang } = useSettings()
  const featured = featuredEpisode()
  const { show } = featured
  const today = new Date().getDay()

  return (
    <main className="ms-container ms-home">
      <section className="ms-hero">
        <Poster show={show} shape="landscape" />
        <div className="ms-hero-text">
          <span className="ms-kicker">
            {t.airs(t.days[show.airDay], show.airTime)}
          </span>
          <h1>{show.title[lang]}</h1>
          <p className="ms-hero-meta">
            {show.studio[lang]} · {show.year} ·{' '}
            {t.episodeCount(episodeTotal(show))}
          </p>
          <p className="ms-synopsis">{show.synopsis[lang]}</p>
          <div className="ms-hero-actions">
            <Link to={watchPath(featured)} className="ms-cta">
              <Icon name="play" size={18} />
              {t.playEpisode}
            </Link>
            <Link to={seriesPath(show)} className="ms-button ms-button-glass">
              {t.seriesDetails}
            </Link>
          </div>
        </div>
      </section>

      <section className="ms-section">
        <div className="ms-section-head">
          <h2>{t.continueWatching}</h2>
        </div>
        <div className="ms-card-grid">
          {catalog.shows.slice(0, 4).map((item, index) => (
            <Link
              key={item.id}
              to={watchPath(firstEpisode(item))}
              className="ms-card"
            >
              <span className="ms-thumb">
                <Poster show={item} shape="landscape" />
                <span className="ms-thumb-play">
                  <Icon name="play" size={22} />
                </span>
                <span
                  className="ms-progress"
                  style={{ width: `${20 + index * 20}%` }}
                />
              </span>
              <span className="ms-card-body">
                <strong>{item.title[lang]}</strong>
                <span className="ms-muted">
                  {t.episodeName(1)} · {t.watched(20 + index * 20)}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </section>

      <section className="ms-section">
        <div className="ms-section-head">
          <h2>{t.schedule}</h2>
        </div>
        <div className="ms-schedule">
          {t.days.map((day, dayIndex) => (
            <div
              key={day}
              className="ms-schedule-day"
              data-today={dayIndex === today ? '' : undefined}
            >
              <span className="ms-schedule-head">
                <strong>{day}</strong>
                {dayIndex === today && (
                  <span className="ms-badge">{t.today}</span>
                )}
              </span>
              {catalog.shows
                .filter(({ airDay }) => airDay === dayIndex)
                .map((item) => (
                  <Link
                    key={item.id}
                    to={seriesPath(item)}
                    className="ms-schedule-item"
                  >
                    <span className="ms-schedule-time">{item.airTime}</span>
                    <span>{item.title[lang]}</span>
                  </Link>
                ))}
            </div>
          ))}
        </div>
      </section>

      <section className="ms-section">
        <div className="ms-section-head">
          <h2>{t.thisSeason}</h2>
          <span className="ms-muted">{catalog.shows.length}</span>
        </div>
        <div className="ms-poster-grid">
          {catalog.shows.map((item) => (
            <Link
              key={item.id}
              to={seriesPath(item)}
              className="ms-poster-card"
            >
              <Poster show={item} shape="portrait" />
              <strong>{item.title[lang]}</strong>
              <span className="ms-muted">
                {item.studio[lang]} · {t.episodeCount(episodeTotal(item))}
              </span>
            </Link>
          ))}
        </div>
      </section>
    </main>
  )
}
