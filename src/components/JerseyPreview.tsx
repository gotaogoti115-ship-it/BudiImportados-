import React from 'react';
import type { Product } from '../types';
import { isSafeMediaUrl } from '../utils/format';

interface JerseyPreviewProps {
  product: Product;
  imageIndex?: number;
  className?: string;
  showPhotoNotice?: boolean;
}

/**
 * Renders the admin-uploaded product photograph when available.
 * When no real photograph has been uploaded yet, renders a clean, club-authentic
 * athletic jersey graphic instead of a misleading random stock photo.
 */
export const JerseyPreview: React.FC<JerseyPreviewProps> = ({
  product,
  imageIndex = 0,
  className = '',
  showPhotoNotice = true,
}) => {
  const rawImg = product.images[imageIndex];
  const validImg = isSafeMediaUrl(rawImg) ? rawImg : null;
  const [imgFailed, setImgFailed] = React.useState(false);

  React.useEffect(() => {
    setImgFailed(false);
  }, [rawImg]);

  if (validImg && !imgFailed) {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-[#F2F2EE] ${className}`}>
        <img
          src={validImg}
          alt={`${product.name} — ${product.season}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  const spec = product.visualSpec;
  const clipId = `jersey-clip-${product.id.replace(/[^a-zA-Z0-9]/g, '')}`;
  const isLightPrimary =
    spec.primaryColor.toLowerCase() === '#ffffff' ||
    spec.primaryColor.toLowerCase() === '#fafafa' ||
    spec.primaryColor.toLowerCase() === '#f4f4f2' ||
    spec.primaryColor.toLowerCase() === '#f5f5f4';
  const subtleStroke = isLightPrimary ? '#D4D4CE' : 'rgba(255,255,255,0.12)';
  const monogramTextColor =
    spec.accentColor.toLowerCase() === spec.primaryColor.toLowerCase()
      ? isLightPrimary
        ? '#09090B'
        : '#FFFFFF'
      : spec.accentColor;

  return (
    <div
      className={`relative w-full h-full flex flex-col items-center justify-center overflow-hidden bg-[#F2F2EE] ${className}`}
    >
      {/* Subtle architectural plinth backdrop */}
      <div
        className="w-[74%] max-w-[270px] aspect-[4/4.2] flex items-center justify-center transition-transform duration-500 ease-out group-hover:-translate-y-1"
      >
        <svg
          viewBox="0 0 260 280"
          className="w-full h-full drop-shadow-[0_18px_28px_rgba(9,9,11,0.12)]"
          role="img"
          aria-label={`Representação visual — ${product.name}`}
        >
          <defs>
            <clipPath id={clipId}>
              <path d="M84,26 L176,26 L246,72 L218,128 L192,110 L192,258 L68,258 L68,110 L42,128 L14,72 Z" />
            </clipPath>
            <linearGradient id={`${clipId}-shade`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="rgba(255,255,255,0.16)" />
              <stop offset="50%" stopColor="rgba(255,255,255,0)" />
              <stop offset="100%" stopColor="rgba(0,0,0,0.18)" />
            </linearGradient>
          </defs>

          {/* Base Jersey Silhouette */}
          <path
            d="M84,26 L176,26 L246,72 L218,128 L192,110 L192,258 L68,258 L68,110 L42,128 L14,72 Z"
            fill={spec.primaryColor}
            stroke={subtleStroke}
            strokeWidth="1.5"
          />

          {/* Authentic Club Colorway Patterns */}
          <g clipPath={`url(#${clipId})`}>
            {spec.pattern === 'stripes-vertical' && (
              <>
                <rect x="68" y="20" width="20" height="250" fill={spec.secondaryColor} />
                <rect x="104" y="20" width="20" height="250" fill={spec.secondaryColor} />
                <rect x="140" y="20" width="20" height="250" fill={spec.secondaryColor} />
                <rect x="176" y="20" width="20" height="250" fill={spec.secondaryColor} />
              </>
            )}
            {spec.pattern === 'stripes-horizontal' && (
              <>
                <rect x="10" y="88" width="240" height="24" fill={spec.secondaryColor} />
                <rect x="10" y="138" width="240" height="24" fill={spec.secondaryColor} />
                <rect x="10" y="188" width="240" height="24" fill={spec.secondaryColor} />
              </>
            )}
            {spec.pattern === 'half' && (
              <rect x="130" y="16" width="130" height="260" fill={spec.secondaryColor} />
            )}
            {spec.pattern === 'sash' && (
              <polygon points="180,18 214,18 82,262 46,262" fill={spec.secondaryColor} />
            )}
            {spec.pattern === 'chevron' && (
              <>
                <polygon points="56,96 130,136 204,96 204,114 130,154 56,114" fill={spec.secondaryColor} />
                <polygon points="56,126 130,166 204,126 204,142 130,182 56,142" fill={spec.accentColor} />
              </>
            )}

            {/* Sleeve Cuffs */}
            <path d="M14,72 L42,128 L52,121 L24,65 Z" fill={spec.accentColor} opacity="0.92" />
            <path d="M246,72 L218,128 L208,121 L236,65 Z" fill={spec.accentColor} opacity="0.92" />

            {/* Subtle lighting contour */}
            <rect x="0" y="0" width="260" height="280" fill={`url(#${clipId}-shade)`} />

            {/* Tailoring Side Seam Hints */}
            <line x1="76" y1="112" x2="76" y2="258" stroke="rgba(0,0,0,0.08)" strokeWidth="1" />
            <line x1="184" y1="112" x2="184" y2="258" stroke="rgba(0,0,0,0.08)" strokeWidth="1" />
            <rect x="68" y="250" width="124" height="8" fill={spec.accentColor} opacity="0.35" />
          </g>

          {/* Collar Styles */}
          {spec.collarStyle === 'v' ? (
            <path
              d="M94,26 L130,58 L166,26 L156,24 L130,48 L104,24 Z"
              fill={spec.accentColor}
            />
          ) : spec.collarStyle === 'polo' ? (
            <g>
              <path d="M90,26 L130,52 L170,26 L160,22 L130,36 L100,22 Z" fill={spec.secondaryColor} />
              <path d="M90,26 L112,54 L130,40 Z" fill={spec.accentColor} />
              <path d="M170,26 L148,54 L130,40 Z" fill={spec.accentColor} />
              <line x1="130" y1="40" x2="130" y2="72" stroke={spec.accentColor} strokeWidth="2.5" />
            </g>
          ) : (
            <path
              d="M92,26 Q130,50 168,26 L158,22 Q130,39 102,22 Z"
              fill={spec.accentColor}
            />
          )}

          {/* Minimal Club Monogram Crest */}
          <g transform="translate(154, 86)">
            <path
              d="M0,0 L26,0 L26,20 C26,30 13,37 13,37 C13,37 0,30 0,20 Z"
              fill={isLightPrimary ? '#09090B' : 'rgba(9,9,11,0.55)'}
              stroke={spec.accentColor}
              strokeWidth="1.5"
            />
            <text
              x="13"
              y="22"
              textAnchor="middle"
              fill={monogramTextColor === '#09090B' ? '#FFFFFF' : spec.accentColor}
              fontSize="10"
              fontWeight="700"
              fontFamily="Barlow Condensed, sans-serif"
              letterSpacing="0.5"
            >
              {spec.monogram.slice(0, 3).toUpperCase()}
            </text>
          </g>

          {/* Subtle Authenticity Hem Tag */}
          <rect x="78" y="232" width="22" height="10" rx="1" fill="#C5A059" opacity="0.88" />
          <text
            x="89"
            y="239.5"
            textAnchor="middle"
            fill="#09090B"
            fontSize="5.2"
            fontWeight="700"
            fontFamily="Plus Jakarta Sans, sans-serif"
          >
            DB
          </text>
        </svg>
      </div>

      {showPhotoNotice && (
        <span className="absolute bottom-3 left-3 right-3 text-center text-[10px] tracking-wide text-[#52525B]/80 font-medium truncate">
          Imagem ilustrativa · Foto oficial via Admin
        </span>
      )}
    </div>
  );
};
