const face = (fam, w, f) => `@font-face{font-family:"${fam}";font-weight:${w};font-display:swap;src:url(/public/fonts/${f}) format("woff2")}`;
export const FONT_CSS = face('Barlow Condensed', 600, 'barlow-condensed-latin-600-normal.woff2') + face('Barlow Condensed', 700, 'barlow-condensed-latin-700-normal.woff2')
  + face('Inter', 400, 'inter-latin-400-normal.woff2') + face('Inter', 600, 'inter-latin-600-normal.woff2');
