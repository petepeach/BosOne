"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";
import { MENU, readyItems, type MenuItem } from "@/lib/menu";
import { Brand } from "./brand";
import { Icon } from "./icons";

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

/** The home page has a floating bar on top. On a phone its links open from a button. */
function TopBar({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  return (
    <header
      className="topbar glass"
      data-open={open}
      onKeyDown={(event) => event.key === "Escape" && setOpen(false)}
    >
      <Brand />
      <button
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
        {items.map((item) => (
          <Link key={item.href} href={item.href}>
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

/** The menu around every page: left on a computer, at the bottom on a phone, on top of the home page. */
export function SiteShell({ children, items = MENU }: { children: ReactNode; items?: MenuItem[] }) {
  const pathname = usePathname();
  const ready = readyItems(items);

  if (pathname === "/") {
    return (
      <>
        <TopBar items={ready} />
        <main>{children}</main>
      </>
    );
  }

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
