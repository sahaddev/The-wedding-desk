// Apart from the buttons, because pages that are drawn on the server use it for links.
const looks = {
  primary: "bg-main text-card hover:bg-heading py-3.5",
  outline:
    "border-main/40 text-heading hover:border-heading hover:bg-section border py-3.5",
  row: "border-main/40 text-heading hover:border-heading hover:bg-section border py-2.5",
};

export type ButtonLook = keyof typeof looks;

export const buttonClass = (look: ButtonLook) =>
  `focus-visible:outline-main relative z-1 flex items-center justify-center gap-2 rounded-lg px-4 text-[15px] leading-5 font-semibold whitespace-nowrap transition focus-visible:outline-2 focus-visible:outline-offset-2 ${looks[look]}`;
