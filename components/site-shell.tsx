"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";
import { MENU, readyItems, type MenuItem } from "@/lib/menu";
import { Brand } from "./brand";
import { Icon } from "./icons";
import { useEarlyPress } from "./use-early-press";

type MenuProps = { items: MenuItem[]; pathname: string };

const ORGANIZER_PAGE = /^\/groups\/[^/]+\/manage$/;

/** A court's page belongs to the court list. Login and "forgot password" stand in for the account page, and the Admin pages open from it. */
const belongsTo = (href: string, path: string) => {
  const pathname = ORGANIZER_PAGE.test(path) ? "/my-groups" : path;
  return pathname === href || pathname.startsWith(`${href}/`) || (href === "/account" && /^\/(login|forgot|admin)(\/|$)/.test(pathname));
};

function MenuLinks({ items, pathname }: MenuProps) {
  return items.map((item) => (
    <Link
      key={item.href}
      href={item.href}
      className="tab"
      aria-current={belongsTo(item.href, pathname) ? "page" : undefined}
    >
      <Icon name={item.icon} />
      <span>{item.label}</span>
    </Link>
  ));
}

/**
 * The home page has a floating bar on top. On a phone its links open from a button.
 * `account` is the word on the last link, because only this menu tells guests to log in.
 */
export function TopBar({ items = MENU, account }: { items?: MenuItem[]; account: ReactNode }) {
  const [open, setOpen] = useState(false);
  const early = useEarlyPress();
  return (
    <header
      className="topbar glass"
      data-open={open}
      onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
    >
      <Brand />
      <button
        {...early}
        type="button"
        className="burger"
        aria-expanded={open}
        aria-controls="home-menu"
        aria-label={open ? "ปิดเมนู" : "เปิดเมนู"}
        onClick={() => setOpen(!open)}
      >
        <Icon name={open ? "close" : "menu"} />
      </button>
      <nav id="home-menu" aria-label="เมนูหลัก">
        {readyItems(items).map((item) => (
          <Link key={item.href} href={item.href}>
            {item.href === "/account" ? account : item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

/** The menu around every page but the home page: left on a computer, at the bottom on a phone. */
export function SiteShell({ children, items = MENU }: { children: ReactNode; items?: MenuItem[] }) {
  const pathname = usePathname();
  const ready = readyItems(items);

  if (pathname === "/") return children; // it brings its own, see app/(home)/layout.tsx

  return (
    <>
      <nav className="rail glass" aria-label="เมนูหลัก">
        <Brand />
        <MenuLinks items={ready} pathname={pathname} />
      </nav>
      <main className="with-menu">{children}</main>
      <nav
        className="bottom-menu glass"
        aria-label="เมนูหลัก"
        style={{ "--count": ready.length } as CSSProperties}
      >
        <MenuLinks items={ready} pathname={pathname} />
      </nav>
    </>
  );
}
