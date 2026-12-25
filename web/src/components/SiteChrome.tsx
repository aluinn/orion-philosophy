import { OrionMark } from "./OrionMark";
import { BASE_PATH } from "@/lib/philosophers";

const REPO = "https://github.com/aluinn/orion-philosophy";
const ORION = "https://www.orioncognition.co.uk";

function NavLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="group inline-flex items-center gap-1.5 text-muted transition-colors hover:text-paper"
    >
      {children}
      <span aria-hidden="true" className="text-accent transition-transform group-hover:translate-x-0.5">
        ↗
      </span>
    </a>
  );
}

export function Header() {
  return (
    <header className="fixed inset-x-0 top-0 z-40 border-b border-line bg-ink">
      <nav className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <a href={`${BASE_PATH}/`} className="flex items-center gap-2.5 font-medium tracking-tight">
          <OrionMark className="h-6 w-[17px] shrink-0 text-paper" />
          <span>Orion Philosophy</span>
        </a>
        <ul className="flex items-center gap-5 text-sm sm:gap-8">
          <li className="hidden sm:block">
            <NavLink href={REPO}>GitHub</NavLink>
          </li>
          <li>
            <NavLink href={ORION}>Orion Cognition</NavLink>
          </li>
        </ul>
      </nav>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="relative z-10 mt-24 border-t border-line">
      <div className="mx-auto flex max-w-7xl flex-col gap-6 px-5 py-10 text-sm text-muted sm:px-8 md:flex-row md:items-center md:justify-between">
        <p>
          Orion Philosophy · a project by{" "}
          <a href={ORION} className="text-paper transition-colors hover:text-accent">
            Orion Cognition
          </a>
        </p>
        <ul className="flex flex-wrap gap-x-6 gap-y-2">
          <li>
            <a href={`${BASE_PATH}/check/`} className="text-muted transition-colors hover:text-paper">
              Model check
            </a>
          </li>
          <li>
            <NavLink href={REPO}>Code and notebook on GitHub</NavLink>
          </li>
          <li>
            <NavLink href={ORION}>orioncognition.co.uk</NavLink>
          </li>
        </ul>
      </div>
    </footer>
  );
}
