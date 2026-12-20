import { useId } from 'react'

// Procedural artwork for the caption sample. The same frame renders on both sides.
function waves() {
  let state = 273
  const random = () => (state = (state * 16807) % 2147483647) / 2147483647
  return Array.from({ length: 260 }, (_, i) => {
    const t = random(),
      y = 218 + t * 147
    const x = i < 125 ? 212 + (random() - 0.5) * (40 + 240 * t) : random() * 720
    return (
      <path
        key={i}
        d={`M${x} ${y}h${random() * (12 + t * 64)}`}
        stroke={i < 125 ? '#ffcf91' : '#aea2ca'}
        opacity={random() * 0.5 + 0.08}
        strokeWidth={random() * t * 3 + 0.4}
      />
    )
  })
}
const ripples = waves()
export function Coast() {
  const id = useId().replaceAll(':', '')
  return (
    <svg
      className="coast"
      viewBox="0 0 720 360"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id + 'sky'} x2="0" y2="1">
          <stop stopColor="#6473aa" />
          <stop offset=".35" stopColor="#df9ab0" />
          <stop offset=".61" stopColor="#ffb171" />
          <stop offset="1" stopColor="#ffde9f" />
        </linearGradient>
        <linearGradient id={id + 'sea'} x2=".1" y2="1">
          <stop stopColor="#b88799" />
          <stop offset=".46" stopColor="#636699" />
          <stop offset="1" stopColor="#27355b" />
        </linearGradient>
        <linearGradient id={id + 'beam'}>
          <stop stopColor="#ffeda7" stopOpacity="0" />
          <stop offset="1" stopColor="#fff4cb" stopOpacity=".6" />
        </linearGradient>
        <radialGradient id={id + 'haze'}>
          <stop stopColor="#ffda99" stopOpacity=".96" />
          <stop offset="1" stopColor="#ff9377" stopOpacity="0" />
        </radialGradient>
        <filter id={id + 'noise'}>
          <feTurbulence
            type="fractalNoise"
            baseFrequency=".68"
            numOctaves="3"
            stitchTiles="stitch"
          />
        </filter>
      </defs>
      <path fill={`url(#${id}sky)`} d="M0 0H720V360H0z" />
      <circle cx="226" cy="160" r="182" fill={`url(#${id}haze)`} />
      <circle cx="226" cy="160" r="44" fill="#fff2b4" />
      <g fill="#ffd5b0" opacity=".55">
        <path d="M0 71l112 9 51 12 55 6-139-5-79-6zM425 49l107-12 82 2 106-13v15L549 45zM31 128l240 12-79-7-49-1zM203 175l53-7 110 6-89 3z" />
      </g>
      <path
        fill="#9c7693"
        d="M0 148l23 11 19-2 37 25 37 6 15 14 40 8 9 10H0zM720 121l-70 5-101 40-23-2-72 12-55 25-45 6-29 12h395z"
      />
      <path
        fill="#68658a"
        d="M0 175l42 9 16 20 57 10 12 6H0zM720 147l-143 2-123 43-12 13-43 6-23 11h344z"
      />
      <path fill={`url(#${id}sea)`} d="M0 217H720V360H0z" />
      {ripples}
      <g transform="translate(478 58)">
        <path fill="#ffdfba" d="M-10 43h22l11 91h-44z" />
        <path fill="#978396" d="M0 43h12l11 91H4z" />
        <path
          fill="#bc564c"
          d="M-13 71l28-8 2 17-32 9zM-18 108l38-10 2 17-42 11z"
        />
        <g fill="#263452">
          <path d="M-17 35h35v6l-7 4h-22l-6-5zM-12 15h25v22h-25zM-16 15L0 3l17 12v2h-33z" />
          <path stroke="#263452" strokeWidth="2" d="M0 8V-4" />
          <path d="M-5 56h4v7h-4zM-6 93h4v6h-4zM-7 120h8v13h-8z" />
        </g>
        <path fill="#fff9b2" d="M-9 20H8v12H-9z" />
        <path fill={`url(#${id}beam)`} d="M-9 21L-204 9v40l195-18z" />
        <path fill="#efba9b" d="M17 107h46v24H17z" />
        <path fill="#5a4559" d="M13 107l11-12h32l12 12z" />
        <path fill="#293451" d="M29 114h7v8h-7zM44 113h9v18h-9z" />
      </g>
      <path
        fill="#363953"
        d="M720 152l-59 22-42-7-65 15-41-4-12 7-37-3-38 13-14 14-18 6-3 16-36 4-8 8 265 9 108-30z"
      />
      <path
        fill="#202a44"
        d="M720 162l-71 31-48 1-52 24-54 2-31 18-33 7-7 14-40 9 45 7 291 24z"
      />
      <g fill="#151e35">
        {[590, 607, 616, 638, 655, 668, 685, 706, 714].map((x, i) => (
          <path
            key={x}
            transform={`translate(${x} ${194 - i * 3}) scale(${0.33 + (i % 4) * 0.12 + i * 0.06})`}
            d="M-22 0l12-21h-8l13-25h-8l13-45 13 45h-8l13 25h-8L22 0z"
          />
        ))}
        <path d="M720 210l-95 13-57 26-23 20-76 15-64 44-84 32h399zM0 247l63 12 22 24 46 20 31 36 64 21H0z" />
      </g>
      <g fill="none" stroke="#3b3653" strokeWidth="2.8" strokeLinecap="round">
        {[
          [311, 97],
          [337, 82],
          [360, 103],
          [102, 144],
        ].map(([x, y]) => (
          <path
            key={x}
            transform={`translate(${x} ${y})`}
            d="M-9 -2Q-3-2 0 3Q2 -2 8 -4"
          />
        ))}
      </g>
      <rect
        width="720"
        height="360"
        opacity=".125"
        filter={`url(#${id}noise)`}
        style={{ mixBlendMode: 'soft-light' }}
      />
    </svg>
  )
}
