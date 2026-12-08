import { Link } from 'react-router-dom'
import { useI18n } from '../i18n'
import Brand from './Brand'
import './Footer.css'

export default function Footer() {
  const { t } = useI18n()

  return (
    <footer className="site-footer">
      <div className="footer-container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Link to="/" className="footer-logo" aria-label={t('header.logoAria')}>
              <Brand variant="light" />
            </Link>
            <p className="footer-tagline">
              {t('footer.tagline')}
            </p>
          </div>

          <div className="footer-col">
            <h2 className="footer-heading">{t('footer.servicesHeading')}</h2>
            <Link to="/services" className="footer-link">{t('footer.browseAllServices')}</Link>
            <Link to="/services?category=roads-sidewalks" className="footer-link">{t('footer.roadsSidewalks')}</Link>
            <Link to="/services?category=waste-recycling" className="footer-link">{t('footer.wasteRecycling')}</Link>
            <Link to="/services?category=parks-public-spaces" className="footer-link">{t('footer.parksGreenSpaces')}</Link>
          </div>

          <div className="footer-col">
            <h2 className="footer-heading">{t('footer.helpHeading')}</h2>
            <Link to="/track" className="footer-link">{t('footer.trackRequest')}</Link>
            <Link to="/contact" className="footer-link">{t('footer.contactUs')}</Link>
            <Link to="/requests/map" className="footer-link">{t('footer.exploreRequests')}</Link>
          </div>

          <div className="footer-col">
            <h2 className="footer-heading">{t('footer.contactHeading')}</h2>
            <p className="footer-contact-item">
              <span className="footer-contact-label">{t('footer.phone')}</span> (555) 012-0311
            </p>
            <p className="footer-contact-item">
              <span className="footer-contact-label">{t('footer.email')}</span> services@yourcity.gov
            </p>
            <p className="footer-contact-item">
              <span className="footer-contact-label">{t('footer.hours')}</span> {t('footer.hoursTimes')}
            </p>
          </div>
        </div>

        <div className="footer-bottom">
          <p className="footer-copyright">
            &copy; {new Date().getFullYear()} {t('footer.copyright')}
          </p>
          <div className="footer-bottom-links">
            <Link to="/contact" className="footer-bottom-link">{t('footer.accessibility')}</Link>
          </div>
        </div>
      </div>
    </footer>
  )
}
