import React from 'react';

export type OllieMood = 'wave' | 'cheer' | 'celebrate' | 'encourage' | 'think';

interface OllieOwlProps {
  mood?: OllieMood;
  size?: number;
  className?: string;
}

export const OllieOwl: React.FC<OllieOwlProps> = ({
  mood = 'wave',
  size = 88,
  className = '',
}) => {
  const isHappy = mood === 'celebrate' || mood === 'cheer';
  const isThink = mood === 'think';

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 120 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label={`Ollie the Olympiad Owl (${mood})`}
    >
      {/* Graduation / celebration crown or sparkles */}
      {mood === 'celebrate' && (
        <g>
          <path d="M40 20 L48 8 L60 16 L72 8 L80 20 Z" fill="#FBBF24" stroke="#D97706" strokeWidth="2.5" strokeLinejoin="round" />
          <circle cx="48" cy="8" r="2.8" fill="#FEF3C7" />
          <circle cx="72" cy="8" r="2.8" fill="#FEF3C7" />
          <circle cx="18" cy="24" r="3" fill="#F472B6" />
          <circle cx="102" cy="22" r="3.5" fill="#34D399" />
          <circle cx="96" cy="40" r="2.2" fill="#FBBF24" />
        </g>
      )}
      {mood === 'think' && (
        <g>
          <circle cx="98" cy="24" r="5" fill="#C7D2FE" />
          <circle cx="90" cy="34" r="3" fill="#C7D2FE" />
          <text x="95" y="27" fontSize="8" fontWeight="bold" fill="#4338CA">?</text>
        </g>
      )}

      {/* Ear tufts */}
      <path d="M28 36 L20 16 L44 26 Z" fill="#6366F1" />
      <path d="M92 36 L100 16 L76 26 Z" fill="#6366F1" />
      <path d="M29 33 L24 21 L40 28 Z" fill="#A5B4FC" />
      <path d="M91 33 L96 21 L80 28 Z" fill="#A5B4FC" />

      {/* Body */}
      <ellipse cx="60" cy="68" rx="38" ry="40" fill="#6366F1" />
      {/* Belly */}
      <ellipse cx="60" cy="80" rx="25" ry="24" fill="#EEF2FF" />
      {/* Belly feather scallops */}
      <path d="M47 76 Q52 81 57 76 M63 76 Q68 81 73 76 M52 86 Q57 91 62 86 M60 86 Q65 91 70 86" stroke="#C7D2FE" strokeWidth="2.5" strokeLinecap="round" fill="none" />

      {/* Wings */}
      {mood === 'wave' || mood === 'cheer' || mood === 'celebrate' ? (
        <>
          <path d="M24 62 Q10 46 18 36 Q28 42 30 62 Z" fill="#4F46E5" />
          <path d="M96 62 Q110 46 102 36 Q92 42 90 62 Z" fill="#4F46E5" />
        </>
      ) : (
        <>
          <path d="M24 58 Q14 72 26 86 Q34 74 30 58 Z" fill="#4F46E5" />
          <path d="M96 58 Q106 72 94 86 Q86 74 90 58 Z" fill="#4F46E5" />
        </>
      )}

      {/* Eyes outer rings */}
      <circle cx="44" cy="52" r="15" fill="#FFFFFF" stroke="#E0E7FF" strokeWidth="2" />
      <circle cx="76" cy="52" r="15" fill="#FFFFFF" stroke="#E0E7FF" strokeWidth="2" />

      {/* Pupils / expressions */}
      {isHappy ? (
        <>
          <path d="M36 53 Q44 43 52 53" stroke="#1E1B4B" strokeWidth="3.5" strokeLinecap="round" fill="none" />
          <path d="M68 53 Q76 43 84 53" stroke="#1E1B4B" strokeWidth="3.5" strokeLinecap="round" fill="none" />
        </>
      ) : (
        <>
          <circle cx={isThink ? 47 : 45} cy={isThink ? 49 : 52} r="6.8" fill="#1E1B4B" />
          <circle cx={isThink ? 79 : 75} cy={isThink ? 49 : 52} r="6.8" fill="#1E1B4B" />
          <circle cx={isThink ? 49 : 47} cy={isThink ? 47 : 49.5} r="2.2" fill="#FFFFFF" />
          <circle cx={isThink ? 81 : 77} cy={isThink ? 47 : 49.5} r="2.2" fill="#FFFFFF" />
        </>
      )}

      {/* Rosy cheeks */}
      <ellipse cx="32" cy="64" rx="5" ry="3" fill="#FDA4AF" opacity="0.7" />
      <ellipse cx="88" cy="64" rx="5" ry="3" fill="#FDA4AF" opacity="0.7" />

      {/* Beak */}
      <path d="M54 58 L66 58 L60 69 Z" fill="#FBBF24" stroke="#D97706" strokeWidth="1.5" strokeLinejoin="round" />

      {/* Little feet */}
      <path d="M44 106 L40 113 M47 106 L47 114 M50 106 L53 113" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />
      <path d="M70 106 L67 113 M73 106 L73 114 M76 106 L80 113" stroke="#F59E0B" strokeWidth="3" strokeLinecap="round" />

      {/* Encouraging heart */}
      {mood === 'encourage' && (
        <path
          d="M97 30 C97 26.5 92 26.5 92 30 C92 33.5 97 36.5 97 38 C97 36.5 102 33.5 102 30 C102 26.5 97 26.5 97 30 Z"
          fill="#FB7185"
        />
      )}
    </svg>
  );
};

