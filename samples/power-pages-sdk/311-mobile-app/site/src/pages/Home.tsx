import { Link } from 'react-router-dom'
import SearchBar from '../components/SearchBar'
import { useI18n } from '../i18n'
import Icon from '../components/Icon'
import { ArrowRight } from '../components/Icon'
import './Home.css'

// `tint` picks one of the category colour pairs shared with the mobile app (see --cat-* in theme.css).
const popularTopics = [
  { id: 'pothole', labelKey: 'home.topicPotholes', slug: 'pothole-repair', tint: 'roads' },
  { id: 'missed-pickup', labelKey: 'home.topicMissedPickup', slug: 'missed-waste-pickup', tint: 'waste' },
  { id: 'streetlight', labelKey: 'home.topicStreetlight', slug: 'streetlight-outage', tint: 'roads' },
  { id: 'water-leak', labelKey: 'home.topicWaterLeak', slug: 'water-leak', tint: 'water' },
  { id: 'graffiti-removal', labelKey: 'home.topicGraffiti', slug: 'graffiti-removal', tint: 'neighbourhood' },
  { id: 'noise-complaint', labelKey: 'home.topicNoise', slug: 'noise-complaint', tint: 'neighbourhood' },
]

// The same four stages the mobile app tracks.
const steps = ['step1', 'step2', 'step3', 'step4'] as const

export default function Home() {
  const { t } = useI18n()

  return (
    <div className="home">
      {/* Hero */}
      <section className="home-hero">
        <div className="container home-hero-content">
          <h1 className="home-hero-title animate-in animate-in-2">
            <span>{t('home.heroLine1')}</span>{' '}
            <span className="home-hero-title-accent">{t('home.heroLine2')}</span>
          </h1>
          <p className="home-hero-subtitle animate-in animate-in-3">
            {t('home.subtitle')}
          </p>
          <div className="home-hero-actions animate-in animate-in-4">
            <Link to="/services" className="btn btn-accent btn-lg">
              {t('home.ctaReport')}
            </Link>
            <Link to="/track" className="btn btn-lg home-hero-btn-outline">
              {t('home.ctaTrackMine')}
            </Link>
          </div>
          <div className="home-hero-search animate-in animate-in-5">
            <p className="home-hero-search-label">{t('home.searchLabel')}</p>
            <SearchBar large />
          </div>
        </div>
      </section>

      {/* Popular problems */}
      <section className="home-section">
        <div className="container">
          <div className="home-section-head">
            <h2 className="home-section-title">{t('home.popularTopics')}</h2>
            <Link to="/services" className="home-section-link">
              {t('home.viewAllServices')} <ArrowRight size={16} />
            </Link>
          </div>
          <div className="home-topics-grid">
            {popularTopics.map(topic => (
              <Link
                key={topic.slug}
                to={`/services/${topic.slug}`}
                className={`home-topic-card card card-interactive tint-${topic.tint}`}
              >
                <span className="home-topic-icon">
                  <Icon name={topic.id} size={24} />
                </span>
                <span className="home-topic-label">{t(topic.labelKey)}</span>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="home-section home-how-section">
        <div className="container">
          <div className="home-how">
            <div className="home-how-intro">
              <h2 className="home-section-title home-how-title">{t('home.howTitle')}</h2>
              <p className="home-how-subtitle">{t('home.howSubtitle')}</p>
            </div>
            <ol className="home-steps">
              {steps.map((step, i) => (
                <li key={step} className="home-step">
                  <span className="home-step-num">{i + 1}</span>
                  <h3 className="home-step-title">{t(`home.${step}Title`)}</h3>
                  <p className="home-step-desc">{t(`home.${step}Desc`)}</p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </div>
  )
}
