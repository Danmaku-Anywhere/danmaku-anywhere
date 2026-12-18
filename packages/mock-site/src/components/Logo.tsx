import { useId } from 'react'
import { useSettings } from '../SettingsProvider'
import { Link } from './Link'

export function LogoMark() {
  const maskId = useId()
  return (
    <svg className="ms-logo-mark" viewBox="0 0 32 32" aria-hidden="true">
      <mask id={maskId}>
        <rect width="32" height="32" fill="#fff" />
        <rect x="11.4" y="6.9" width="22" height="7.2" rx="3.6" />
        <rect x="-2" y="17.9" width="22.6" height="7.2" rx="3.6" />
      </mask>
      <circle
        className="ms-logo-moon"
        cx="16"
        cy="16"
        r="12"
        mask={`url(#${maskId})`}
      />
      <rect
        className="ms-logo-streak"
        x="13"
        y="8.5"
        width="18"
        height="4"
        rx="2"
      />
      <rect
        className="ms-logo-streak"
        x="1"
        y="19.5"
        width="18"
        height="4"
        rx="2"
      />
    </svg>
  )
}

function WordmarkZh() {
  return (
    <svg
      className="ms-logo-word"
      viewBox="0 0 36 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M8.5 2.5v2.3M2 8.3V5.8h13v2.5M6.3 8.5 3.3 11.7M10.7 8.5l3 3.2M3.8 14.5h9.4M8.5 14.5v6M1.8 20.5h13.4" />
      <path d="M22.5 3.5h9V12M22.5 3.5V12M27 6.8v4.7c0 4-2 7-6 8.8M29.5 13v5.5c0 1.3.7 2 2 2h1.8c.8 0 1.2-.4 1.2-1.2v-1.8" />
    </svg>
  )
}

function WordmarkEn() {
  return (
    <svg
      className="ms-logo-word"
      viewBox="0 0 72 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9.6 6.6C9.1 5 7.6 4 5.6 4 3.3 4 1.6 5.4 1.6 7.4c0 4.6 8.4 2.6 8.4 7.2 0 2.1-1.8 3.4-4.2 3.4-2.3 0-4-1.1-4.4-2.8" />
      <circle cx="19.5" cy="13" r="5" />
      <path d="M29.5 8v10M29.5 12.5C29.5 9.8 31.2 8 34 8" />
      <circle cx="42" cy="13" r="5" />
      <path d="M47 8v10M52.3 8v10M52.3 12c0-2.4 1.3-4 3.3-4s3.2 1.6 3.2 4v6M58.8 12c0-2.4 1.3-4 3.3-4s3.2 1.6 3.2 4v6M70.3 8.5V18" />
      <circle
        className="ms-logo-moon"
        cx="70.3"
        cy="3.4"
        r="1.9"
        stroke="none"
      />
    </svg>
  )
}

export function Logo() {
  const { t, lang } = useSettings()
  return (
    <Link to="/home" className="ms-logo" aria-label={t.brand}>
      <LogoMark />
      {lang === 'zh' ? <WordmarkZh /> : <WordmarkEn />}
    </Link>
  )
}
