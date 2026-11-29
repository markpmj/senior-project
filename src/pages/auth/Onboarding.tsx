import { useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Briefcase, Check, Palette } from "lucide-react";
import { useCreateCompany, useCreateDesignerProfile, useMe } from "../../api/hooks.ts";
import type { Me } from "../../api/types.ts";
import { useAuth } from "../../auth/auth-context.ts";
import { FullPageError, FullPageLoading } from "../../auth/FullPageStatus.tsx";
import { DESIGNER_HOME, RECRUITER_HOME } from "../../auth/routing.ts";
import { FIELD_CODES, FIELDS } from "../../lib/fields.js";
import AuthShell, { FormError, FormField } from "./AuthShell.tsx";

type Choice = "designer" | "company";

const CODES = FIELD_CODES as Record<string, string>;

function initialChoice(params: URLSearchParams): Choice | null {
  const add = params.get("add");
  const as = params.get("as");
  if (add === "company" || as === "recruiter") return "company";
  if (add === "designer" || as === "designer") return "designer";
  return null;
}

export default function Onboarding() {
  const me = useMe();
  const auth = useAuth();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [choice, setChoice] = useState<Choice | null>(() => initialChoice(params));

  if (me.isPending) return <FullPageLoading label="Loading your account…" />;
  if (me.isError) return <FullPageError error={me.error} onRetry={() => me.refetch()} />;

  const account = me.data;
  const hasDesigner = Boolean(account.designer);
  const hasCompany = account.companies.length > 0;
  const firstName = account.profile.displayName.split(/\s+/)[0] || "there";

  const logOut =
    auth.mode === "supabase" ? (
      <button
        onClick={async () => {
          await auth.signOut();
          navigate("/");
        }}
        className="text-sm font-semibold text-muted transition hover:text-ink"
      >
        Log out
      </button>
    ) : undefined;

  return (
    <AuthShell
      wide
      aside={logOut}
      title={hasDesigner || hasCompany ? "Add another way to use Folio" : `Welcome, ${firstName}`}
      subtitle="Tell us how you'll use Folio. You can add the other one later."
    >
      {!choice && (
        <div className="grid gap-4 sm:grid-cols-2">
          <ChoiceCard
            icon={Palette}
            title="I'm a designer"
            body="Publish your work and get matched to briefs."
            done={hasDesigner}
            onClick={() => setChoice("designer")}
          />
          <ChoiceCard
            icon={Briefcase}
            title="I'm hiring"
            body="Create your company and screen portfolios."
            done={hasCompany}
            onClick={() => setChoice("company")}
          />
        </div>
      )}

      {choice === "designer" &&
        (hasDesigner ? (
          <AlreadyDone what="a designer profile" to={DESIGNER_HOME} label="Go to Discover" />
        ) : (
          <DesignerForm account={account} onDone={() => navigate(DESIGNER_HOME)} />
        ))}

      {choice === "company" &&
        (hasCompany ? (
          <AlreadyDone what="a company" to={RECRUITER_HOME} label="Go to Dashboard" />
        ) : (
          <CompanyForm account={account} onDone={() => navigate(RECRUITER_HOME)} />
        ))}

      {choice && (
        <button
          onClick={() => setChoice(null)}
          className="mt-4 text-sm font-semibold text-muted transition hover:text-ink"
        >
          ← Choose differently
        </button>
      )}
    </AuthShell>
  );
}

function ChoiceCard({
  icon: Icon,
  title,
  body,
  done,
  onClick,
}: {
  icon: typeof Palette;
  title: string;
  body: string;
  done: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="card flex flex-col items-start p-6 text-left transition hover:-translate-y-0.5 hover:shadow-pop"
    >
      <span className="grid h-11 w-11 place-items-center rounded-xl bg-teal-wash text-teal">
        <Icon size={20} />
      </span>
      <span className="mt-4 text-[18px] font-bold text-ink">{title}</span>
      <span className="mt-1 text-sm text-body">{body}</span>
      {done && (
        <span className="mt-3 inline-flex items-center gap-1 rounded-full bg-teal-wash px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide text-teal">
          <Check size={12} /> Already set up
        </span>
      )}
    </button>
  );
}

function AlreadyDone({ what, to, label }: { what: string; to: string; label: string }) {
  return (
    <div className="card p-6">
      <p className="text-[15px] text-body">You already have {what}.</p>
      <Link to={to} className="btn-teal mt-4">
        {label}
      </Link>
    </div>
  );
}

function DesignerForm({ account, onDone }: { account: Me; onDone: () => void }) {
  const create = useCreateDesignerProfile();
  const [displayName, setDisplayName] = useState(account.profile.displayName);
  const [headline, setHeadline] = useState("");
  const [primaryField, setPrimaryField] = useState(CODES[FIELDS[0]]);
  const [location, setLocation] = useState(account.profile.location ?? "");
  const [rate, setRate] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate(
      {
        displayName: displayName.trim() || undefined,
        location: location.trim() || undefined,
        headline: headline.trim(),
        primaryField,
        ratePerDay: rate ? Number(rate) : undefined,
      },
      { onSuccess: onDone },
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-6">
      <h2 className="text-[19px] font-bold text-ink">Your designer profile</h2>
      <FormField
        id="displayName"
        label="Name shown on your profile"
        required
        maxLength={80}
        value={displayName}
        onChange={(e) => setDisplayName(e.target.value)}
      />
      <FormField
        id="headline"
        label="Headline"
        required
        maxLength={120}
        placeholder="Packaging & brand designer"
        value={headline}
        onChange={(e) => setHeadline(e.target.value)}
      />
      <div>
        <label htmlFor="primaryField" className="block text-sm font-semibold text-ink">
          Main creative field
        </label>
        <select
          id="primaryField"
          className="input mt-2"
          value={primaryField}
          onChange={(e) => setPrimaryField(e.target.value)}
        >
          {FIELDS.map((label) => (
            <option key={label} value={CODES[label]}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="location"
          label="Location"
          maxLength={80}
          placeholder="Bangkok"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        />
        <FormField
          id="rate"
          label="Day rate (฿, optional)"
          type="number"
          min={0}
          step={100}
          inputMode="numeric"
          placeholder="3200"
          value={rate}
          onChange={(e) => setRate(e.target.value)}
        />
      </div>
      <FormError message={create.error?.message} />
      <button type="submit" disabled={create.isPending} className="btn-teal w-full disabled:opacity-60">
        {create.isPending ? "Creating your profile…" : "Create designer profile"}
      </button>
    </form>
  );
}

function CompanyForm({ account, onDone }: { account: Me; onDone: () => void }) {
  const create = useCreateCompany();
  const [name, setName] = useState("");
  const [location, setLocation] = useState(account.profile.location ?? "");
  const [website, setWebsite] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate(
      {
        name: name.trim(),
        location: location.trim() || undefined,
        website: website.trim() || undefined,
      },
      { onSuccess: onDone },
    );
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-6">
      <h2 className="text-[19px] font-bold text-ink">Your company</h2>
      <FormField
        id="companyName"
        label="Company name"
        required
        maxLength={120}
        placeholder="Siam Kitchen Co."
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField
          id="companyLocation"
          label="Location"
          maxLength={80}
          placeholder="Bangkok"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
        />
        <FormField
          id="website"
          label="Website (optional)"
          type="url"
          placeholder="https://"
          value={website}
          onChange={(e) => setWebsite(e.target.value)}
        />
      </div>
      <FormError message={create.error?.message} />
      <button type="submit" disabled={create.isPending} className="btn-teal w-full disabled:opacity-60">
        {create.isPending ? "Creating your company…" : "Create company"}
      </button>
    </form>
  );
}
