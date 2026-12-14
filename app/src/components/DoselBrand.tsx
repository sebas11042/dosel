interface DoselBrandProps {
  tone?: "dark" | "light";
  compact?: boolean;
}

/**
 * Símbolo original de DOSEL: dos copas/bordes de bosque separados por un corredor
 * en espacio negativo y unidos por un puente arbóreo en ámbar.
 * Reconocible en 16×16 (favicon), encabezado oscuro y diálogos claros.
 */
export function DoselMark({ tone = "dark", size = 30 }: { tone?: "dark" | "light"; size?: number }) {
  const bg = tone === "dark" ? "#153249" : "#0d2233";
  const canopy = tone === "dark" ? "#45a078" : "#3b8d6a";
  const arch = "#f59e0b";
  const guide = "#fcd34d";
  const anchor = "#f6f8f7";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="dosel-mark"
    >
      <rect width="36" height="36" rx="8" fill={bg} />
      <path
        d="M5 24.5C5 17.6 8.4 13 13 13C14.9 13 16 14.3 16 16.2V26.2C16 27.2 15.2 28 14.2 28H7.4C6 28 5 26.6 5 24.5Z"
        fill={canopy}
      />
      <path
        d="M20 15.2C20 12.1 22.1 10 25 10C28.8 10 31 14.1 31 23.4C31 26.4 29.7 28 27.6 28H21.8C20.8 28 20 27.2 20 26.2V15.2Z"
        fill={canopy}
      />
      <path d="M11.6 17.4Q18 11.4 24.6 15.6" stroke={arch} strokeWidth="2.6" strokeLinecap="round" />
      <path d="M12.6 20.1Q18 16.2 23.6 18.8" stroke={guide} strokeWidth="1.3" strokeLinecap="round" strokeOpacity="0.88" />
      <circle cx="11.6" cy="17.4" r="1.9" fill={anchor} />
      <circle cx="24.6" cy="15.6" r="1.9" fill={anchor} />
    </svg>
  );
}

export function DoselBrand({ tone = "dark", compact = false }: DoselBrandProps) {
  return (
    <span className={`brand brand-${tone}`}>
      <DoselMark tone={tone} size={compact ? 28 : 30} />
      <span className="brand-wordmark">DOSEL</span>
    </span>
  );
}
