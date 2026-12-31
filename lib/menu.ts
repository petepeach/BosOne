export type MenuIcon = "pin" | "people" | "calendar" | "person";

export type MenuItem = {
  label: string;
  href: string;
  icon: MenuIcon;
  /** Set to true in the ticket that finishes the page. Until then the button is hidden. */
  ready: boolean;
};

export const MENU: MenuItem[] = [
  { label: "สนาม", href: "/courts", icon: "pin", ready: true },
  { label: "ก๊วน", href: "/groups", icon: "people", ready: false },
  { label: "ก๊วนของฉัน", href: "/my-groups", icon: "calendar", ready: false },
  { label: "บัญชี", href: "/account", icon: "person", ready: false },
];

export const readyItems = (items: MenuItem[] = MENU) => items.filter((item) => item.ready);
