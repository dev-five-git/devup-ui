import { SOCIAL_PATHS } from './socialPaths'

export type SocialType = keyof typeof SOCIAL_PATHS

/** What screen readers say for each */
export const SOCIAL_NAMES: Record<SocialType, string> = {
  blog: 'Naver Blog',
  facebook: 'Facebook',
  home: 'Home',
  instagram: 'Instagram',
  kakao: 'KakaoTalk',
  link: 'Link',
  x: 'X',
  youtube: 'YouTube',
}

export function SocialIcon({ type }: { type: SocialType }) {
  return (
    <svg
      aria-hidden
      fill="currentColor"
      height="28"
      viewBox="-2.67 -2.67 32 32"
      width="28"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path clipRule="evenodd" d={SOCIAL_PATHS[type]} fillRule="evenodd" />
    </svg>
  )
}
