import type { SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number }

function svgProps({ size = 22, ...props }: IconProps) {
  return {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    'aria-hidden': true as const,
    ...props,
  }
}

/** Label-scan camera with produce leaf in the lens */
export function CameraIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path
        d="M4 8.2h2.1l1-1.7h9.8l1 1.7H20a1.6 1.6 0 0 1 1.6 1.6v8.1A1.6 1.6 0 0 1 20 19.5H4A1.6 1.6 0 0 1 2.4 17.9V9.8A1.6 1.6 0 0 1 4 8.2Z"
        fill="currentColor"
        opacity="0.18"
      />
      <path
        d="M4 8.2h2.1l1-1.7h9.8l1 1.7H20a1.6 1.6 0 0 1 1.6 1.6v8.1A1.6 1.6 0 0 1 20 19.5H4A1.6 1.6 0 0 1 2.4 17.9V9.8A1.6 1.6 0 0 1 4 8.2Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="14" r="3.55" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M13.15 12.55c-.25-.7-.85-1.15-1.55-1.15-.95 0-1.7.8-1.7 1.75 0 1.65 1.65 2.55 3.2 3.45.45-.8.8-1.75.8-2.65 0-.5-.15-.95-.4-1.4Z"
        fill="currentColor"
      />
      <circle cx="18.15" cy="11.15" r="0.85" fill="currentColor" />
    </svg>
  )
}

/** Grocery barcode with safety check badge */
export function BarcodeIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path d="M3.2 4.8h1.35v11.2H3.2z" fill="currentColor" />
      <path d="M5.7 4.8h.85v11.2H5.7z" fill="currentColor" />
      <path d="M7.7 4.8h1.7v11.2H7.7z" fill="currentColor" />
      <path d="M10.5 4.8h.85v11.2h-.85z" fill="currentColor" />
      <path d="M12.5 4.8h1.55v8.2H12.5z" fill="currentColor" />
      <path d="M15.2 4.8h.85v6.4h-.85z" fill="currentColor" />
      <path d="M17.2 4.8h.7v5h-.7z" fill="currentColor" />
      <path d="M19.1 4.8h1.7v11.2h-1.7z" fill="currentColor" />
      <circle cx="17.1" cy="17.4" r="3.5" fill="currentColor" opacity="0.22" />
      <circle cx="17.1" cy="17.4" r="3.5" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M15.45 17.45l1.15 1.15 2.25-2.45"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Ingredient list clipboard with leaf (replaces pencil emoji) */
export function IngredientsIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path
        d="M7.5 3.8h9a2.1 2.1 0 0 1 2.1 2.1v13.2a2.1 2.1 0 0 1-2.1 2.1h-9a2.1 2.1 0 0 1-2.1-2.1V5.9A2.1 2.1 0 0 1 7.5 3.8Z"
        fill="currentColor"
        opacity="0.16"
      />
      <path
        d="M7.5 3.8h9a2.1 2.1 0 0 1 2.1 2.1v13.2a2.1 2.1 0 0 1-2.1 2.1h-9a2.1 2.1 0 0 1-2.1-2.1V5.9A2.1 2.1 0 0 1 7.5 3.8Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M9.4 3.8V3.3A1.5 1.5 0 0 1 10.9 1.8h2.2A1.5 1.5 0 0 1 14.6 3.3v.5"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path d="M8.8 9.6h4.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M8.8 12.6h3.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M8.8 15.6h2.4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      <path
        d="M17.35 11.05c-.2-.6-.7-1-1.3-1-.85 0-1.45.7-1.45 1.5 0 1.4 1.4 2.2 2.75 3 .4-.7.7-1.5.7-2.3 0-.4-.1-.8-.3-1.2Z"
        fill="currentColor"
      />
    </svg>
  )
}

/** Photo library / upload */
export function LibraryIcon(props: IconProps) {
  return (
    <svg {...svgProps(props)}>
      <path
        d="M4.2 7.3h15.6A1.7 1.7 0 0 1 21.5 9v9.7a1.7 1.7 0 0 1-1.7 1.7H4.2A1.7 1.7 0 0 1 2.5 18.7V9A1.7 1.7 0 0 1 4.2 7.3Z"
        fill="currentColor"
        opacity="0.16"
      />
      <path
        d="M4.2 7.3h15.6A1.7 1.7 0 0 1 21.5 9v9.7a1.7 1.7 0 0 1-1.7 1.7H4.2A1.7 1.7 0 0 1 2.5 18.7V9A1.7 1.7 0 0 1 4.2 7.3Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
      <path
        d="M7.8 7.3V5.9A1.8 1.8 0 0 1 9.6 4.1h4.8A1.8 1.8 0 0 1 16.2 5.9v1.4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path
        d="M8.6 14.1 11 16.2l3.6-4.5 3.5 4.2"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="8.8" cy="11.2" r="1.15" fill="currentColor" />
    </svg>
  )
}

/** Brand leaf */
export function LeafMark(props: IconProps) {
  return (
    <svg {...svgProps({ size: 18, ...props })}>
      <path
        d="M12 20.5c0-6.2 3.6-11 9-12.8-1.1 7-4.7 11.5-9 12.8Z"
        fill="currentColor"
        opacity="0.95"
      />
      <path
        d="M12 20.5C12 14.3 8.4 9.5 3 7.7c1.1 7 4.7 11.5 9 12.8Z"
        fill="currentColor"
        opacity="0.62"
      />
      <path
        d="M12 20.5V9"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        opacity="0.9"
      />
    </svg>
  )
}
