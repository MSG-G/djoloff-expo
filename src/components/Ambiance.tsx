export function Ambiance({ dim = false }: { dim?: boolean }) {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background"
    >
      <svg
        className={dim ? "size-full opacity-30" : "size-full"}
        viewBox="0 0 1440 950"
        preserveAspectRatio="none"
      >
        <path fill="var(--mist)" d="M0 0H400Q160 26 0 375Z" />
        <path fill="var(--primary)" d="M0 0H290Q105 36 0 260Z" />
        <path stroke="var(--sun)" strokeWidth="5" fill="none" d="M-10 300Q97 51 355 -9" />
        <path fill="var(--mist)" d="M1440 440Q1280 832 830 950H1440Z" />
        <path fill="var(--primary)" d="M1440 555Q1335 849 990 950H1440Z" />
        <path stroke="var(--sun)" strokeWidth="6" fill="none" d="M1450 490Q1330 858 930 960" />
      </svg>
    </div>
  );
}
