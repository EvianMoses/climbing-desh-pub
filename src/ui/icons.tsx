const PATHS = {
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  leave: 'M10 4H5v16h5M14 8l-4 4 4 4M10 12h10',
  coaches: 'M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7zM3 20c0-3.5 2.5-5.5 6-5.5s6 2 6 5.5M16 4.5a3.5 3.5 0 010 6.5M18 15c2 .8 3 2.500 3 5',
  note: 'M5 4h14v11l-5 5H5zM14 20v-5h5M8.500 8.500h7M8.500 12h4',
  back: 'M9 5l7 7-7 7', // points right: "back" in a right-to-left page
  onward: 'M15 5l-7 7 7 7', // points left: "next" in a right-to-left page
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  trainees: 'M12 12a4 4 0 100-8 4 4 0 000 8zM5 20c0-4 3-6 7-6s7 2 7 6',
  statistics: 'M5 20v-7M12 20V4M19 20v-11',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  templates: 'M6 3h12v18H6zM9.5 8h5M9.5 12h5M9.5 16h3',
};

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg
      width="22"
      height="22"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
