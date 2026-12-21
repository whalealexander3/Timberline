import React from 'react';
import { WeaponId } from '../game/types';

interface ScopeOverlayProps {
  weapon: WeaponId;
  rangeMeters: number | null;
  hoveredSpecies: string | null;
  windSpeedMps: number;
  breathMeter: number;
  isHoldingBreath: boolean;
}

export const ScopeOverlay: React.FC<ScopeOverlayProps> = ({
  weapon,
  rangeMeters,
  hoveredSpecies,
  windSpeedMps,
  breathMeter,
  isHoldingBreath,
}) => {
  if (weapon === 'blowgun') {
    return null;
  }

  const isCrossbow = weapon === 'crossbow';

  return (
    <div
      className="fixed inset-0 z-10 pointer-events-none flex items-center justify-center"
      aria-hidden="true"
    >
      {/* Optical Vignette Mask */}
      <div
        className="absolute inset-0"
        style={{
          background: isCrossbow
            ? 'radial-gradient(circle at center, transparent 32%, rgba(8, 10, 9, 0.56) 38%, rgba(6, 8, 7, 0.9) 52%)'
            : 'radial-gradient(circle at center, transparent 29%, rgba(8, 10, 9, 0.72) 34%, rgba(6, 8, 7, 0.97) 45%)',
        }}
      />

      {/* Precision Scope Tube Ring & Reticle */}
      <div className="relative w-[min(68vh,68vw)] h-[min(68vh,68vw)] rounded-full border-2 border-[#2a312c] shadow-[inset_0_0_50px_rgba(0,0,0,0.85)] flex items-center justify-center">
        {isCrossbow ? (
          <svg
            viewBox="0 0 200 200"
            className="w-full h-full overflow-visible"
          >
            {/* Crossbow 3-pin ballistic drop ladder */}
            <line x1="100" y1="68" x2="100" y2="152" stroke="#0d0f0e" strokeWidth="0.8" />
            <line x1="60" y1="100" x2="140" y2="100" stroke="#0d0f0e" strokeWidth="0.7" />
            <line x1="74" y1="114" x2="126" y2="114" stroke="#0d0f0e" strokeWidth="0.7" />
            <line x1="82" y1="128" x2="118" y2="128" stroke="#0d0f0e" strokeWidth="0.7" />

            {/* Illuminated fiber-optic range pins */}
            <circle cx="100" cy="100" r="1.7" fill="#f59e0b" />
            <circle cx="100" cy="114" r="1.4" fill="#34d399" />
            <circle cx="100" cy="128" r="1.4" fill="#f87171" />

            <text x="145" y="102" fill="#c5c9c2" fontSize="5" fontFamily="monospace">20m</text>
            <text x="131" y="116" fill="#c5c9c2" fontSize="5" fontFamily="monospace">40m</text>
            <text x="123" y="130" fill="#c5c9c2" fontSize="5" fontFamily="monospace">60m</text>
          </svg>
        ) : (
          <>
            {/* Horizontal Crosshair */}
            <div className="absolute inset-x-4 h-px bg-[#141715]/85" />
            {/* Vertical Crosshair */}
            <div className="absolute inset-y-4 w-px bg-[#141715]/85" />

            {/* Illuminated Center Precision Dot & Mildot Ticks */}
            <svg
              viewBox="0 0 200 200"
              className="w-full h-full overflow-visible"
            >
              {/* Fine center hairs */}
              <line x1="25" y1="100" x2="94" y2="100" stroke="#0d0f0e" strokeWidth="0.6" />
              <line x1="106" y1="100" x2="175" y2="100" stroke="#0d0f0e" strokeWidth="0.6" />
              <line x1="100" y1="25" x2="100" y2="94" stroke="#0d0f0e" strokeWidth="0.6" />
              <line x1="100" y1="106" x2="100" y2="175" stroke="#0d0f0e" strokeWidth="0.6" />

              {/* Heavy outer stadia posts */}
              <line x1="6" y1="100" x2="46" y2="100" stroke="#0d0f0e" strokeWidth="2.1" />
              <line x1="154" y1="100" x2="194" y2="100" stroke="#0d0f0e" strokeWidth="2.1" />
              <line x1="100" y1="154" x2="100" y2="194" stroke="#0d0f0e" strokeWidth="2.1" />

              {/* Mil-dots */}
              {[58, 72, 86, 114, 128, 142].map((pos) => (
                <React.Fragment key={pos}>
                  <circle cx={pos} cy="100" r="1.1" fill="#0d0f0e" />
                  <circle cx="100" cy={pos} r="1.1" fill="#0d0f0e" />
                </React.Fragment>
              ))}

              {/* Amber center dot */}
              <circle cx="100" cy="100" r="1.5" fill="#f59e0b" />
            </svg>
          </>
        )}

        {/* Rangefinder Readout (Bottom inside lens) */}
        <div className="absolute bottom-[13%] flex flex-col items-center gap-1 text-center">
          {hoveredSpecies && (
            <div className="text-xs font-medium tracking-wide text-[#f59e0b] bg-[#0e120f]/85 px-2.5 py-0.5 border border-[#f59e0b]/35">
              {hoveredSpecies}
            </div>
          )}
          <div className="font-mono tabular-nums text-xs text-[#e5e2da] bg-[#0e120f]/80 px-2.5 py-1 border border-white/15 flex items-center gap-2.5">
            <span>{rangeMeters !== null ? `${rangeMeters} m` : '--- m'}</span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span>Wind {windSpeedMps.toFixed(1)} m/s</span>
          </div>
          {/* Steady Breath Meter */}
          <div className="flex items-center gap-2 mt-0.5">
            <span className="text-[11px] font-medium text-[#c5c9c2]">
              {isHoldingBreath ? 'Holding Breath' : 'Space: Steady'}
            </span>
            <div className="w-20 h-1.5 bg-[#1a201c] overflow-hidden border border-white/10">
              <div
                className={`h-full transition-all duration-75 ${
                  isHoldingBreath ? 'bg-[#f59e0b]' : 'bg-[#94a39b]'
                }`}
                style={{ width: `${Math.round(breathMeter * 100)}%` }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
