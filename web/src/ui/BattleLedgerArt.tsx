import { numerals } from '../domain/battleLedger';
import { memo } from 'react';

// Original miniatures drawn on a common 36-unit grid for the register.
const stone = '#f0d7a9',
  shade = '#bc9060',
  roof = '#ad4428',
  iron = '#66777a',
  light = '#ede5cb',
  ink = '#40281e';
function Tower({ x, y = 0 }: { x: number; y?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path fill={stone} d="M1 30V13L0 11V6H3V9H5V6H8V9H10V6H13V11L12 13V30Z" />
      <path fill={shade} d="M9 13H12V30H9Z" stroke="none" />
      <path d="M1 13H12M6 17V21M1 26H5M8 24H12" fill="none" />
    </g>
  );
}
const hall = (
  <>
    <path fill={stone} d="M5 18H31V31H5Z" />
    <path fill={shade} d="M22 18H31V31H22Z" />
    <path fill={roof} d="M2 19L11 7H25L34 19Z" />
    <path fill={stone} d="M3 19L12 7L22 19Z" />
    <path fill={ink} d="M10 31V23H15V31M25 22H28V26H25Z" />
    <path d="M4 19H22V31M12 14V17M6 20V30" />
  </>
);
const blades = (
  <>
    <path fill={light} d="M3 2L10 5L29 27L26 30L5 10Z" />
    <path fill={iron} d="M33 2L26 5L7 27L10 30L31 10Z" />
    <path d="M6 6L26 27M30 6L10 27" strokeWidth="1" />
    <path d="M6 21L15 30M21 30L30 21M10 26L4 32M26 26L32 32" strokeWidth="3" />
  </>
);
const pictures: Record<string, React.ReactNode> = {
  Dark: (
    <>
      {hall}
      <path d="M3 19L12 6L23 19H32L25 7H12" fill="#c69a54" />
      <path d="M14 8L22 18M19 8L26 18M23 8L30 18M8 21H20" />
    </>
  ),
  Feudal: (
    <>
      {hall}
      <g transform="translate(19 -1) scale(.93 1.05)">
        <path fill={stone} d="M1 30V13H13V30Z" />
        <path d="M7 16V21M1 24H13" />
        <path fill={roof} d="M-1 13L7 2L15 13Z" />
      </g>
    </>
  ),
  Castle: (
    <>
      <path fill={shade} d="M8 13H28V30H8Z" />
      <path d="M15 30V23Q18 17 21 23V30" fill={ink} />
      <Tower x={2} />
      <Tower x={21} />
    </>
  ),
  Imperial: (
    <>
      <path d="M11 30V12H25V30Z" fill={stone} />
      <path d="M9 13L18 2L27 13Z" fill={roof} />
      <path d="M16 30V24Q18 20 20 24V30M18 15V19" fill={ink} />
      {[1, 24].map((x) => (
        <g key={x} transform={`translate(${x} 0)`}>
          <path fill={shade} d="M1 31V17H10V31Z" />
          <path fill={iron} d="M-1 17L6 4L12 17Z" />
          <path d="M5 21V25" />
        </g>
      ))}
    </>
  ),
  tc: hall,
  wood: (
    <>
      <path d="M3 24L20 12L33 18L15 32L3 30Z" fill="#a96c37" />
      <ellipse cx="9" cy="27" rx="6" ry="5" fill={stone} />
      <path fill={shade} d="M10 6L13 4L30 30L26 33Z" />
      <path fill={iron} d="M6 9L13 4L18 9Q23 6 24 2L31 13Q27 18 20 18L16 12L10 15Z" />
      <path stroke={light} d="M24 5L29 13" />
    </>
  ),
  mine: (
    <>
      <path fill={iron} d="M2 31L6 23L13 21L20 30L25 24L33 31Z" />
      <path fill={shade} d="M26 5L30 8L10 32L6 29Z" />
      <path fill={light} d="M4 6Q26 1 32 25L21 13Z" />
    </>
  ),
  tech: (
    <>
      <path fill={stone} d="M7 5H30L26 31H4Z" />
      <path d="M7 5Q2 6 5 11H26Q25 4 31 5Q35 6 31 11H26M4 26H23Q28 26 26 31H5Q1 30 4 26Z" fill={shade} />
      <path d="M10 15H23M9 19H20M8 23H15" />
      <circle fill={roof} cx="24" cy="24" r="5" />
    </>
  ),
  loom: (
    <>
      <path fill={light} d="M8 7H28V30H8Z" />
      <path d="M6 3V33M30 3V33M4 7H32M4 28H32" strokeWidth="3" />
      <path d="M11 8V27M15 8V27M19 8V27M23 8V27M27 8V27" />
      <path fill={roof} d="M7 17L27 13V23L7 26Z" />
    </>
  ),
  unit: (
    <>
      <path d="M6 19Q5 3 19 3Q30 4 31 18L27 31L19 28L16 33L9 29Z" fill={iron} />
      <path d="M6 18Q10 5 17 5L14 17Z" fill={light} />
      <path d="M4 17L30 13L32 18L18 20L16 33L13 30L13 21L4 22Z" fill={stone} />
      <path d="M19 22L28 20M21 25L26 24" strokeWidth="2" />
    </>
  ),
  raid: (
    <>
      <path d="M17 33C0 30 5 18 10 12Q9 21 14 19Q22 12 16 2Q28 7 25 19L30 13Q36 31 17 33Z" fill={roof} />
      <path d="M18 32Q8 28 20 16Q20 21 24 24Q26 29 18 32" fill="#ffcc72" />
    </>
  ),
  skirmish: blades,
  greatBattle: (
    <>
      <circle cx="18" cy="18" r="17" fill="#73271c" stroke="#542111" />
      <circle cx="18" cy="18" r="14.5" fill="#a73b23" stroke="#e49968" />
      <g transform="translate(4 4) scale(.78)" stroke={stone}>
        {blades}
      </g>
      <path fill="#f3d9a1" d="M12 7L16 9L18 5L20 9L24 7L22 13H14Z" />
    </>
  ),
  assist: (
    <path
      fill={iron}
      d="M4 6L18 3L32 6Q32 26 18 33Q4 26 4 6ZM15 9V15H9V20H15V26H21V20H27V15H21V9Z"
      fillRule="evenodd"
    />
  ),
};
export const Miniature = memo(function Miniature({ kind }: { kind: string }) {
  return (
    <svg
      className="bl-art"
      viewBox="0 0 36 36"
      aria-hidden="true"
      focusable="false"
      stroke={ink}
      strokeWidth="1.65"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      {pictures[kind === 'castle' ? 'Castle' : kind === 'cooperation' ? 'assist' : kind] ?? pictures.tech}
    </svg>
  );
});
export function Best() {
  return (
    <svg className="bl-best" viewBox="0 0 22 17" aria-label="Best recorded" role="img">
      <path fill="#ffc94e" stroke="#57300e" strokeWidth="1.25" d="M1 4L7 8 11 1 15 8 21 4 18 16H4Z" />
      <path stroke="#965016" d="M4 13H18" />
      <path fill="#9e281d" d="M11 7l2 3-2 2-2-2Z" />
    </svg>
  );
}
const contours: Record<string, string> = {
  Dark: 'M18 5a15 15 0 1 0 .1 0Z',
  Feudal: 'M18 2Q35 4 30 20L20 37Q18 40 16 37L6 20Q1 4 18 2Z',
  Castle: 'M3 4Q18 1 33 4V20Q32 29 18 37Q4 29 3 20Z',
  Imperial: 'M3 3H33L30 12Q24 16 33 18L32 29L18 37L4 29L3 18Q12 16 6 12Z',
};
export function AgeShield({ age }: { age: string }) {
  const d = contours[age];
  return (
    <svg className="bl-age-icon" viewBox="0 0 36 40" aria-hidden="true">
      <path d={d} fill="#17171d" stroke="#29170f" strokeWidth="4" />
      <path d={d} fill="none" stroke="#e6b964" strokeWidth="1.8" />
      {age === 'Dark' ? (
        <path fill="#c18236" d="M6 17Q11 3 26 10L19 12L27 17Q12 12 13 22L8 16Q12 31 28 26Q13 42 6 17" />
      ) : age === 'Feudal' ? (
        <path fill="#b52420" d="M15 5H21V11H28V17H21L18 35L15 17H8V11H15Z" />
      ) : age === 'Castle' ? (
        <>
          <path fill="#34346e" d="M5 11H18V34Q4 26 5 20Z" />
          <path fill="#a02321" d="M31 11H18V34Q32 26 31 20Z" />
          <path fill="#dea83d" d="M7 10V6H10V8H14V5H22V8H26V6H29V10Z" />
        </>
      ) : (
        <>
          <path fill="#364b2d" d="M6 5H18V18H9Z" />
          <path fill="#ac2621" d="M5 19H18V34L6 28Z" />
          <path fill="#374486" d="M18 19H31L30 28L18 34Z" />
          <path stroke="#d4ae55" d="M18 4V35M6 19H30M20 30l3-4 3 2 2-5" />
        </>
      )}
      <text
        x="18"
        y={age === 'Feudal' ? 23 : 26}
        textAnchor="middle"
        fill="#fffdf3"
        stroke="#130d11"
        strokeWidth="2.4"
        paintOrder="stroke"
        fontFamily="Georgia,serif"
        fontSize="19"
        fontWeight="bold"
      >
        {numerals[age]}
      </text>
    </svg>
  );
}
export function RecordIcon({ name }: { name: string }) {
  const mounted = /knight|caval|scout|paladin|hussar|cavalier/i.test(name);
  const ranged = /archer|bow|arbalest/i.test(name);
  const spear = /pike|spear|halber|skirm/i.test(name);
  const villager = name === 'villagerRequests';
  if (name === 'expansions') return <Miniature kind="tc" />;
  if (!mounted && !ranged && !spear && !villager && name !== 'farmsPlaced') return <Miniature kind="unit" />;
  return (
    <svg aria-hidden="true" viewBox="0 0 36 36" stroke={ink} strokeWidth="1.5" strokeLinejoin="round">
      {name === 'farmsPlaced' ? (
        <>
          <path fill="#a56b36" d="M1 24L12 8L34 12L26 33Z" />
          <path stroke="#ffcd55" strokeWidth="3" d="M6 24L14 12M12 25L19 13M18 27L24 14M24 28L29 15" />
          <path stroke="#8eb348" strokeWidth="2" d="M5 19L4 9M6 18L10 6M8 16L13 12" />
        </>
      ) : (
        <>
          <path fill={villager ? '#ca733d' : 'var(--deep)'} d="M3 34L6 22L15 17L22 18L30 23L34 34Z" />
          <path fill="#df9c64" d="M10 8L22 7L24 16L20 22L12 19Z" />
          <path fill={villager ? '#824329' : light} d="M8 17Q4 2 16 2Q23 2 26 11H14L14 17Z" />
          {!villager && <path fill={iron} d="M14 13H25L22 21L15 23Z" />}
          <path stroke={stone} strokeWidth="3" d="M8 22L22 34" />
          {mounted && (
            <>
              <path fill="#9d5931" d="M11 35L17 23L25 17L26 10L34 19L35 30L30 31L26 25L24 35" />
              <path stroke={light} d="M19 21L33 26" />
              <circle cx="29" cy="21" r="1" />
            </>
          )}
          {spear && <path fill={light} d="M15 35L29 10L27 9L35 1L34 13L32 12L18 36Z" />}
          {ranged && (
            <>
              <path stroke="#dfa353" strokeWidth="3" fill="none" d="M9 33Q35 31 32 6" />
              <path stroke={light} d="M9 33L32 6M12 11L33 32" />
            </>
          )}
          {villager && <path fill={light} d="M18 35L28 10L21 8Q28 3 35 15L31 12L21 35Z" />}
        </>
      )}
    </svg>
  );
}
