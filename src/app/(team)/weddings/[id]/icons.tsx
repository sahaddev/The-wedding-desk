import type { ReactNode } from "react";

/** Simple line icons, drawn on a 24 by 24 grid. */
const shapes = {
  dashboard: (
    <>
      <rect x="4" y="4" width="7" height="9" rx="1" />
      <rect x="13" y="4" width="7" height="5" rx="1" />
      <rect x="4" y="15" width="7" height="5" rx="1" />
      <rect x="13" y="11" width="7" height="9" rx="1" />
    </>
  ),
  events: (
    <>
      <rect x="4" y="5" width="16" height="15" rx="2" />
      <path d="M4 10h16M8 3v4M16 3v4M13 14h3v3h-3z" />
    </>
  ),
  tasks: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="m8.5 12.2 2.5 2.5 4.8-5" />
    </>
  ),
  invitations: (
    <>
      <rect x="3.5" y="5.5" width="17" height="13" rx="2" />
      <path d="m4 7 8 6 8-6" />
    </>
  ),
  send: <path d="M4.5 5 20 12 4.5 19l2.2-7zM6.7 12H13" />,
  photos: (
    <>
      <rect x="7" y="3.5" width="13.5" height="13.5" rx="2" />
      <path d="M3.5 7.5V18a2.5 2.5 0 0 0 2.5 2.5h10.5M8 15l3.5-4 2.5 2.7 1.8-1.7 3.7 3.5" />
    </>
  ),
  vendors: (
    <path d="M5 11v8.5h14V11M4.8 4.5h14.4L21 9.5a2.4 2.4 0 0 1-4.5.8 2.6 2.6 0 0 1-4.5 0 2.6 2.6 0 0 1-4.5 0A2.4 2.4 0 0 1 3 9.5zM9.5 19.5v-5h5v5" />
  ),
  expenses: (
    <>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <circle cx="12" cy="12" r="2.6" />
      <path d="M6.3 12h.01M17.7 12h.01" />
    </>
  ),
  website: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17" />
    </>
  ),
  liveStream: (
    <>
      <rect x="3" y="5" width="18" height="12.5" rx="2" />
      <path d="M8.5 20.5h7M10.3 8.6v5.3l4.4-2.65z" />
    </>
  ),
  team: (
    <>
      <circle cx="9" cy="8.5" r="3.2" />
      <path d="M3 19c0-3.4 2.6-5.2 6-5.2s6 1.8 6 5.2zM15 5.5a3.2 3.2 0 0 1 0 6M17.2 14.2c2.3.6 3.8 2.2 3.8 4.8h-2.5" />
    </>
  ),
  switch: <path d="m8 9.5 4-4 4 4M8 14.5l4 4 4-4" />,
  menu: <path d="M4 7h16M4 12h16M4 17h16" />,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  add: <path d="M12 5v14M5 12h14" />,
  down: <path d="m6 9 6 6 6-6" />,
  next: <path d="m9.5 6 6 6-6 6" />,
  back: <path d="M19 12H5M11 6l-6 6 6 6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </>
  ),
  place: (
    <>
      <path d="M12 20.5c-4-4-6.5-7-6.5-10.2a6.5 6.5 0 0 1 13 0c0 3.2-2.5 6.2-6.5 10.2Z" />
      <circle cx="12" cy="10.2" r="2.2" />
    </>
  ),
  notes: <path d="M5 7h14M5 12h14M5 17h8" />,
  open: (
    <path d="M13.5 5H19v5.5M19 5l-8 8M10 6H6.5A1.5 1.5 0 0 0 5 7.5v10A1.5 1.5 0 0 0 6.5 19h10a1.5 1.5 0 0 0 1.5-1.5V14" />
  ),
  addPerson: (
    <>
      <circle cx="9.5" cy="8.5" r="3.2" />
      <path d="M3.5 19c0-3.4 2.6-5.2 6-5.2s6 1.8 6 5.2zM18.5 7v6M15.5 10h6" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 11v5M12 8v.01" />
    </>
  ),
  phone: (
    <path d="M7.5 4H5.6A1.6 1.6 0 0 0 4 5.7C4.5 13.5 10.5 19.5 18.3 20a1.6 1.6 0 0 0 1.7-1.6v-2.4l-4.2-1.6-1.7 2a12.5 12.5 0 0 1-6.5-6.5l2-1.7z" />
  ),
  edit: <path d="M5 19l1-4L16.5 4.5l3 3L9 18z" />,
  search: (
    <>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m16 16 4 4" />
    </>
  ),
  copy: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M15 9V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h3" />
    </>
  ),
  chat: <path d="M4 20l1.2-4.2A8 8 0 1 1 8.3 19zM9 10.5h6M9 13.5h4" />,
  lock: (
    <>
      <rect x="5.5" y="10.5" width="13" height="9" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  link: (
    <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
  ),
  upload: (
    <path d="M12 15V4.5M7.5 9 12 4.5 16.5 9M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15" />
  ),
  download: (
    <path d="M12 4.5V15M7.5 10.5 12 15l4.5-4.5M5 15v3.5A1.5 1.5 0 0 0 6.5 20h11a1.5 1.5 0 0 0 1.5-1.5V15" />
  ),
  addPhoto: (
    <>
      <path d="M13 5H5.5A1.5 1.5 0 0 0 4 6.5v12A1.5 1.5 0 0 0 5.5 20h12a1.5 1.5 0 0 0 1.5-1.5V11M18.5 3v6M15.5 6h6" />
      <path d="m7 16.5 3-3.7 2 2.3 1.5-1.6 2.5 3z" />
    </>
  ),
  qrCode: (
    <>
      <path d="M4.5 4.5h5.5V10H4.5zM14 4.5h5.5V10H14zM4.5 14H10v5.5H4.5z" />
      <path d="M14 14h2v2M19.5 14v2.5M14 19.5h2.5M19.5 19.5h.01" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7H8l1.5-2.5h5L16 7h2.5A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z" />
      <circle cx="12" cy="12.8" r="3.2" />
    </>
  ),
  trash: (
    <path d="M5 7h14M9.5 7V4.5h5V7M7 7l.8 12.5h8.4L17 7M10.3 10.5v5.5M13.7 10.5v5.5" />
  ),
  again: <path d="M19 12a7 7 0 1 1-2-4.9L19 9M19 4.5V9h-4.5" />,
  warning: <path d="M12 4.5 20.5 19h-17zM12 10v4M12 16.5v.01" />,
  previous: <path d="m14.5 6-6 6 6 6" />,
  minus: <path d="M5 12h14" />,
  check: <path d="m5.5 12.5 4.5 4.5 9-10" />,
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof shapes;

export function Icon({
  name,
  className = "size-5",
}: {
  name: IconName;
  className?: string;
}) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      {shapes[name]}
    </svg>
  );
}
