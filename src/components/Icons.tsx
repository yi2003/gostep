import type { ReactNode } from 'react'

const Icon = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {children}
  </svg>
)

export const MenuIcon = () => (
  <Icon>
    <path d="M4 7h16M4 12h11M4 17h14" />
  </Icon>
)
export const CloseIcon = () => (
  <Icon>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
)
export const LibertyIcon = () => (
  <Icon>
    <circle cx="12" cy="12" r="3.6" />
    <g fill="currentColor" stroke="none">
      <circle cx="12" cy="3.6" r="1.9" />
      <circle cx="12" cy="20.4" r="1.9" />
      <circle cx="3.6" cy="12" r="1.9" />
      <circle cx="20.4" cy="12" r="1.9" />
    </g>
  </Icon>
)
export const SoundIcon = ({ on }: { on: boolean }) => (
  <Icon>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
    {on ? <path d="M15.5 9a4.2 4.2 0 010 6M18 6.5a7.8 7.8 0 010 11" /> : <path d="M16 9.5l5 5M21 9.5l-5 5" />}
  </Icon>
)
