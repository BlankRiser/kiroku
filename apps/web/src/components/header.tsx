import { Link } from "@tanstack/react-router";

import { ModeToggle } from "./mode-toggle";
import UserMenu from "./user-menu";

export default function Header() {
  const links = [
    { to: "/", label: "Home" },
    { to: "/dashboard", label: "Dashboard" },
    { to: "/appearance", label: "Appearance" },
  ] as const;

  return (
    <header className="border-border border-b bg-background/80 backdrop-blur-xs">
      <div className="flex flex-row items-center justify-between px-4 py-2">
        <nav className="flex items-center gap-4 font-medium text-sm">
          {links.map(({ to, label }) => (
            <Link
              className="text-muted-foreground transition-colors hover:text-foreground [&.active]:text-foreground"
              key={to}
              to={to}
            >
              {label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ModeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  );
}
