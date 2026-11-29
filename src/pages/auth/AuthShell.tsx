import type { InputHTMLAttributes, ReactNode } from "react";
import { Link } from "react-router-dom";

// Frame for the signed-out / onboarding screens: logo bar + centred column.
export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
  aside,
  wide = false,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  /** Shown at the right of the top bar (e.g. a "Log out" button). */
  aside?: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="min-h-screen bg-cloud text-ink">
      <header className="mx-auto flex max-w-app items-center justify-between px-6 py-5">
        <Link to="/" className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-teal text-sm font-bold text-white">
            F
          </span>
          <span className="text-[20px] font-extrabold tracking-tight">Folio</span>
        </Link>
        {aside}
      </header>
      <main className={`mx-auto px-6 pb-16 pt-4 ${wide ? "max-w-2xl" : "max-w-md"}`}>
        <h1 className="text-[32px] font-extrabold leading-tight tracking-tight">{title}</h1>
        {subtitle && <p className="mt-2 text-[15px] text-body">{subtitle}</p>}
        <div className="mt-6">{children}</div>
        {footer && <p className="mt-5 text-center text-sm text-muted">{footer}</p>}
      </main>
    </div>
  );
}

export function FormField({
  label,
  hint,
  id,
  ...input
}: { label: string; hint?: string; id: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={id} className="block text-sm font-semibold text-ink">
        {label}
      </label>
      <input id={id} className="input mt-2" {...input} />
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-xl border border-clay/30 bg-clay/10 px-4 py-3 text-sm text-clay">
      {message}
    </p>
  );
}
