const paths = {
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  bookmark: "M6 4h12v17l-6-4-6 4V4Z",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9 M10 21h4",
  settings: "M4 7h16 M4 17h16 M8 4v6 M16 14v6",
  mail: "M3 5h18v14H3Z M3 6l9 7 9-7",
  lock: "M5 10h14v11H5Z M8 10V7a4 4 0 0 1 8 0v3 M12 14v3",
  eye: "M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  eyeOff: "m3 3 18 18 M10 6.2c.7-.1 1.3-.2 2-.2 6 0 10 6 10 6a18 18 0 0 1-3.1 3.3 M6.4 7.6C3.6 9.4 2 12 2 12s4 6 10 6c1.4 0 2.7-.3 3.8-.8",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z",
  globe: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z M2 12h20 M12 2c-5 5-5 15 0 20 5-5 5-15 0-20Z",
  palette: "M12 3a9 9 0 1 0 0 18h1a2 2 0 0 0 1-3.7c-1-.7-.5-2.3.8-2.3H17a4 4 0 0 0 4-4c0-4.5-4-8-9-8Z M7 11h.01 M10 7h.01 M15 7h.01 M17 11h.01",
  help: "M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z M9 9a3 3 0 1 1 4 2.8c-.7.3-1 1-1 2.2 M12 17h.01",
  document: "M5 3h10l4 4v14H5Z M14 3v5h5 M8 12h8 M8 16h8",
  book: "M12 6C9 4 6 4 3 5v14c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1Zm0 0v14",
  switch: "M3 7h17l-4-4 M21 17H4l4 4 M20 7l-4 4 M4 17l4-4",
  logout: "M10 4H4v16h6 M9 12h12l-4-4 m4 4-4 4",
  down: "m6 9 6 6 6-6",
  shield: "M12 22s7-3 7-10V5l-7-3-7 3v7c0 7 7 10 7 10Z M9 12l2 2 4-4",
  left: "m15 18-6-6 6-6",
  right: "m9 18 6-6-6-6",
  arrow: "M4 12h15 m-6-6 6 6-6 6",
  dice: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Z M8 8h.01 M16 8h.01 M12 12h.01 M8 16h.01 M16 16h.01",
  utensils: "M4 3v5a3 3 0 0 0 6 0V3 M7 3v18 M18 21V3a6 6 0 0 0-4 6v3h4",
  check: "m5 12 4 4L19 6",
  plus: "M12 5v14 M5 12h14",
  close: "m6 6 12 12 M18 6 6 18",
  more: "M5 12h.01 M12 12h.01 M19 12h.01",
  edit: "M13 6l5 5 M4 20l5-1 11-11a2.1 2.1 0 0 0 0-3l-1-1a2.1 2.1 0 0 0-3 0L5 15l-1 5Z",
  list: "M9 6h11 M9 12h11 M9 18h11 M4 6h.01 M4 12h.01 M4 18h.01",
  facebook: "M14 21v-8h3l.5-4H14V7c0-1 .5-2 2-2h2V2h-3a5 5 0 0 0-5 5v2H7v4h3v8",
  instagram: "M7 3h10a4 4 0 0 1 4 4v10a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V7a4 4 0 0 1 4-4Z M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z M17.5 6.5h.01",
  youtube: "M3 7c0-1 1-2 2-2h14c1 0 2 1 2 2v10c0 1-1 2-2 2H5c-1 0-2-1-2-2Z M10 9l5 3-5 3Z",
};

export function SiteIcon({ name }: { name: keyof typeof paths }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>;
}
