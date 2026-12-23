import type { MouseEvent, ReactNode } from 'react'
import { navigate } from '../router'

interface LinkProps {
  to: string
  className?: string
  children: ReactNode
  'aria-current'?: 'page'
  'aria-label'?: string
}

export function Link({ to, children, ...rest }: LinkProps) {
  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    if (
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.button !== 0
    ) {
      return
    }
    event.preventDefault()
    navigate(to)
  }

  return (
    <a href={to} onClick={handleClick} {...rest}>
      {children}
    </a>
  )
}
