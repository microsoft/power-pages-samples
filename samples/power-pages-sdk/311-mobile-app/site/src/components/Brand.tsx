import { useI18n } from '../i18n'
import './Brand.css'

interface BrandProps {
  /** 'dark' sits on light backgrounds (navy wordmark); 'light' sits on navy (white wordmark). */
  variant?: 'dark' | 'light'
  size?: 'md' | 'lg'
  className?: string
}

export default function Brand({ variant = 'dark', size = 'md', className }: BrandProps) {
  const { t } = useI18n()
  return (
    <span className={`brand brand-${variant} brand-${size}${className ? ` ${className}` : ''}`}>
      <span className="brand-badge" aria-hidden="true">311</span>
      <span className="brand-name">{t('brand.name')}</span>
    </span>
  )
}
