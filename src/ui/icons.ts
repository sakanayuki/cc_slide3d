// 24x24 のアウトラインアイコン (currentColor)
const svg = (body: string) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;

export const icons = {
  shell: svg('<path d="M12 3c-.6 2.4-2.6 3.6-4.4 5.8C6 10.6 4 12 3.6 15c-.5 3 2 5 8.4 5s9-2 8-5.4c-.7-2.4-3.2-3.6-5.4-5.2C12.6 8 12 6 12 3z"/><path d="M6.5 16.5c3 1 7.6 1 11-.4M8 12.6c2.4.8 5.6.8 8-.4"/>'),
  tree: svg('<path d="M12 21v-7"/><path d="M12 14l-3-3M12 15l3.5-3.5"/><path d="M12 3a5 5 0 0 0-4.8 6.4A4 4 0 0 0 8 17h8a4 4 0 0 0 .8-7.6A5 5 0 0 0 12 3z"/>'),
  jelly: svg('<path d="M4 12a8 8 0 0 1 16 0c-1.3.9-2.7.9-4 0-1.3.9-2.7.9-4 0-1.3.9-2.7.9-4 0-1.3.9-2.7.9-4 0z"/><path d="M8 14c-1 2 1 3 0 6M12 14c-1 2 1 3 0 7M16 14c-1 2 1 3 0 6"/>'),
  planet: svg('<circle cx="12" cy="12" r="5.5"/><path d="M5.2 9.4C2.4 11 1.4 12.7 2.1 13.8c1.3 2 8 .6 13.6-2.6s9-7.3 7.7-9.3c-.6-1-2.5-1-5 0"/>'),
  spiral: svg('<path d="M12 12a1.5 1.5 0 1 1 1.5 1.5A3 3 0 1 1 16.5 10.5 4.5 4.5 0 1 1 12 6a6 6 0 1 1-6 6"/>'),
  height: svg('<path d="M12 3v18M8 7l4-4 4 4M8 17l4 4 4-4"/>'),
  branch: svg('<path d="M12 21V12M12 12L6 5M12 12l6-7M12 15l-4-3M12 16l4-3"/>'),
  season: svg('<path d="M5 19C5 10 10 5 20 4c-1 10-6 15-15 15z"/><path d="M5 19l8-8"/>'),
  bell: svg('<path d="M4 15a8 8 0 0 1 16 0z"/><path d="M4 15c1.3 1.5 2.7 1.5 4 0 1.3 1.5 2.7 1.5 4 0 1.3 1.5 2.7 1.5 4 0 1.3 1.5 2.7 1.5 4 0"/>'),
  tentacle: svg('<path d="M6 3c-2 3 2 5 0 9s2 6 0 9M12 3c-2 3 2 5 0 9s2 6 0 9M18 3c-2 3 2 5 0 9s2 6 0 9"/>'),
  ring: svg('<ellipse cx="12" cy="12" rx="10" ry="4"/><ellipse cx="12" cy="12" rx="6" ry="2"/>'),
  mountain: svg('<path d="M2 20l6.5-11 4 6 3-4.5L22 20z"/><path d="M2 20h20"/>'),
} as const;

export type IconName = keyof typeof icons;
