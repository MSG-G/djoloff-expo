import { useRef, useState, type FormEvent, type ReactNode } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Loader2,
  UserRound,
  BriefcaseBusiness,
  Phone,
  Eye,
  Sofa,
  Wallet,
} from "lucide-react";
import { addVisitor } from "@/lib/visitors-store";
import {
  INDICATIFS,
  FREE_VISIT,
  visitorInputSchema,
  type Canal,
  type Visitor,
} from "@/lib/visitors";
import { cn } from "@/lib/utils";

type FieldName = "nom" | "prenom" | "indicatif" | "telephone" | "fonction" | "besoin" | "budget";
type Errors = Partial<Record<FieldName | "form", string>>;

const STEPS: Array<{ titre: string; aide: string; fields: FieldName[] }> = [
  {
    titre: "Faisons connaissance",
    aide: "Renseignez votre nom et votre activité.",
    fields: ["prenom", "nom", "fonction"],
  },
  {
    titre: "Restons en contact",
    aide: "Vérifiez votre indicatif avant de continuer.",
    fields: ["indicatif", "telephone"],
  },
  {
    titre: "Votre visite",
    aide: "Qu’est-ce qui vous amène aujourd’hui ?",
    fields: ["besoin", "budget"],
  },
];

const EMPTY = {
  nom: "",
  prenom: "",
  indicatif: "+221",
  indicatifAutre: "",
  telephone: "",
  fonction: "",
  besoin: "",
  budget: "",
  aDefinir: false,
  accordWhatsapp: false,
};

const fieldIcons = {
  prenom: UserRound,
  nom: UserRound,
  fonction: BriefcaseBusiness,
  telephone: Phone,
  besoin: Sofa,
  budget: Wallet,
};
function Field({
  id,
  label,
  error,
  children,
}: {
  id: keyof typeof fieldIcons;
  label: string;
  error?: string | undefined;
  children: ReactNode;
}) {
  const Icon = fieldIcons[id];
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-muted-foreground">
        <Icon aria-hidden className="visitor-icon hidden" size={16} /> {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-erreur`} className="mt-1.5 text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

export function VisitorForm({
  canal,
  stepped = false,
  submitLabel = "Envoyer",
  consentLabel,
  onSaved,
}: {
  canal: Canal;
  stepped?: boolean;
  submitLabel?: string;
  consentLabel: string;
  onSaved: (visitor: Visitor) => void;
}) {
  const [visitOnly, setVisitOnly] = useState(false);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Errors>({});
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  // Un identifiant par fiche : un double clic ou une nouvelle tentative réutilise le même.
  const draftId = useRef<string | null>(null);
  const locked = useRef(false);

  const set = <K extends keyof typeof EMPTY>(key: K, value: (typeof EMPTY)[K]) =>
    setValues((v) => ({ ...v, [key]: value }));

  const validate = () => {
    const found: Errors = {};
    const digits = values.budget.replace(/\D/g, "");
    if (!visitOnly && !values.aDefinir && digits === "") {
      found.budget = "Indiquez un budget ou cochez « À définir »";
    }
    const parsed = visitorInputSchema.safeParse({
      nom: values.nom,
      prenom: values.prenom,
      indicatif: values.indicatif === "autre" ? values.indicatifAutre : values.indicatif,
      telephone: values.telephone,
      fonction: values.fonction,
      besoin: visitOnly ? FREE_VISIT : values.besoin,
      ...(visitOnly ? { visitOnly: true } : {}),
      budget: visitOnly || values.aDefinir || digits === "" ? null : Number(digits),
      accordWhatsapp: values.accordWhatsapp,
    });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as FieldName;
        found[key] ??= issue.message;
      }
    }
    return { found, data: parsed.success && !found.budget ? parsed.data : null };
  };

  const next = () => {
    const { found } = validate();
    const current = STEPS[step]?.fields ?? [];
    const here: Errors = {};
    for (const f of current) if (found[f]) here[f] = found[f];
    setErrors(here);
    if (Object.keys(here).length === 0) setStep((s) => Math.min(s + 1, STEPS.length - 1));
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (stepped && step < STEPS.length - 1) return next();
    if (locked.current) return;
    const { found, data } = validate();
    setErrors(found);
    if (!data) {
      if (stepped) {
        const first = STEPS.findIndex((s) => s.fields.some((f) => found[f]));
        if (first >= 0) setStep(first);
      }
      return;
    }
    locked.current = true;
    setBusy(true);

    try {
      draftId.current ??= visitorId();
      const visitor = await addVisitor({ ...data, id: draftId.current, canal });
      draftId.current = null;
      setValues(EMPTY);
      setStep(0);
      onSaved(visitor);
    } catch {
      setErrors({
        form: "L’enregistrement a échoué. Réessayez : la fiche ne sera pas créée en double.",
      });
    } finally {
      locked.current = false;
      setBusy(false);
    }
  };

  const show = (i: number) => !stepped || step === i;
  const invalid = (f: FieldName) =>
    errors[f] ? { "aria-invalid": true, "aria-describedby": `${f}-erreur` } : {};
  const budgetShown = values.budget.replace(/\D/g, "").replace(/\B(?=(\d{3})+(?!\d))/g, " ");

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      {stepped && (
        <div>
          <div className="flex items-center gap-2" aria-hidden>
            {STEPS.map((_, i) => (
              <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-foreground/10">
                <span
                  className={cn(
                    "block h-full origin-left rounded-full bg-[var(--sun)] transition-transform duration-700",
                    i <= step ? "scale-x-100" : "scale-x-0",
                  )}
                />
              </span>
            ))}
          </div>
          <div key={step} className="animate-step mt-5">
            <p className="text-xs uppercase tracking-[0.3em] text-primary">
              Étape {step + 1} sur {STEPS.length}
            </p>
            <h2 className="mt-1 font-display text-3xl font-semibold">{STEPS[step]?.titre}</h2>
            <p className="text-sm text-muted-foreground">{STEPS[step]?.aide}</p>
          </div>
        </div>
      )}

      {show(0) && (
        <div key="s0" className={cn("grid gap-4 sm:grid-cols-2", stepped && "animate-step")}>
          <Field id="prenom" label="Prénom" error={errors.prenom}>
            <input
              id="prenom"
              className="field"
              autoComplete="given-name"
              placeholder={stepped ? "Ex. Aïssatou" : undefined}
              maxLength={80}
              value={values.prenom}
              onChange={(e) => set("prenom", e.target.value)}
              {...invalid("prenom")}
            />
          </Field>
          <Field id="nom" label="Nom" error={errors.nom}>
            <input
              id="nom"
              className="field"
              autoComplete="family-name"
              placeholder={stepped ? "Ex. Diop" : undefined}
              maxLength={80}
              value={values.nom}
              onChange={(e) => set("nom", e.target.value)}
              {...invalid("nom")}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field id="fonction" label="Fonction ou profession" error={errors.fonction}>
              <input
                id="fonction"
                className="field"
                autoComplete="organization-title"
                maxLength={120}
                placeholder="Ex. Architecte, gérant d’hôtel…"
                value={values.fonction}
                onChange={(e) => set("fonction", e.target.value)}
                {...invalid("fonction")}
              />
            </Field>
          </div>
        </div>
      )}

      {show(1) && (
        <div key="s1" className={cn("space-y-4", stepped && "animate-step")}>
          <Field
            id="telephone"
            label="Numéro WhatsApp"
            error={errors.telephone ?? errors.indicatif}
          >
            <div className="phone-fields grid grid-cols-[auto_minmax(0,1fr)] gap-2">
              <select
                aria-label="Indicatif"
                className="field w-auto pr-2"
                value={values.indicatif}
                onChange={(e) => set("indicatif", e.target.value)}
              >
                {INDICATIFS.map((i) => (
                  <option key={i.code} value={i.code}>
                    {i.code} · {i.pays}
                  </option>
                ))}
                <option value="autre">Autre indicatif…</option>
              </select>
              <input
                id="telephone"
                className="field"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                maxLength={20}
                placeholder="77 000 00 00"
                value={values.telephone}
                onChange={(e) => set("telephone", e.target.value)}
                {...invalid("telephone")}
              />
            </div>
            {values.indicatif === "autre" && (
              <input
                aria-label="Autre indicatif"
                className="field mt-2"
                inputMode="tel"
                maxLength={5}
                placeholder="+44"
                value={values.indicatifAutre}
                onChange={(e) => set("indicatifAutre", e.target.value)}
              />
            )}
          </Field>
          <label className="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)] items-start gap-3 rounded-xl border border-border bg-foreground/5 p-4 transition-colors hover:border-primary/50">
            <input
              type="checkbox"
              className="mt-0.5 size-5 accent-primary"
              checked={values.accordWhatsapp}
              onChange={(e) => set("accordWhatsapp", e.target.checked)}
            />
            <span className="text-sm leading-relaxed">
              {consentLabel}
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Facultatif — l’inscription reste possible sans cet accord.
              </span>
            </span>
          </label>
        </div>
      )}

      {show(2) && (
        <div key="s2" className={cn("space-y-4", stepped && "animate-step")}>
          {canal === "qr" && (
            <fieldset className="grid gap-2.5">
              <legend className="sr-only">Motif de la visite</legend>
              {[
                { only: true, label: "Je viens juste visiter", icon: Eye },
                { only: false, label: "J’ai un projet d’ameublement", icon: Sofa },
              ].map(({ only, label, icon: Icon }) => (
                <label
                  key={label}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-2xl border px-3 py-3.5 text-sm font-semibold text-primary transition-colors focus-within:ring-2 focus-within:ring-brass",
                    visitOnly === only
                      ? "border-primary bg-primary/5"
                      : "border-border bg-white hover:border-primary/60",
                  )}
                >
                  <Icon aria-hidden size={21} className="shrink-0" />
                  <span className="grow">{label}</span>
                  <input
                    className="size-5 shrink-0 accent-primary"
                    type="radio"
                    name="motif"
                    checked={visitOnly === only}
                    onChange={() => {
                      setVisitOnly(only);
                      setErrors({});
                    }}
                  />
                </label>
              ))}
            </fieldset>
          )}
          {visitOnly ? (
            <p role="status" className="text-sm text-muted-foreground">
              Bienvenue chez Djoloff Relax ! Vous pouvez terminer votre inscription sans préciser de
              projet ni de budget.
            </p>
          ) : (
            <>
              <Field id="besoin" label="Besoin ou projet d’ameublement" error={errors.besoin}>
                <textarea
                  id="besoin"
                  className="field min-h-28 resize-y"
                  maxLength={1000}
                  placeholder="Salon, chambre, bureau, aménagement complet…"
                  value={values.besoin}
                  onChange={(e) => set("besoin", e.target.value)}
                  {...invalid("besoin")}
                />
              </Field>
              <Field id="budget" label="Budget prévisionnel (FCFA)" error={errors.budget}>
                <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <input
                    id="budget"
                    className="field"
                    inputMode="numeric"
                    maxLength={17}
                    placeholder="Ex. 1 500 000"
                    disabled={values.aDefinir}
                    value={values.aDefinir ? "" : budgetShown}
                    onChange={(e) => set("budget", e.target.value)}
                    {...invalid("budget")}
                  />
                  <label className="flex min-h-12 cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      className="size-5 accent-primary"
                      checked={values.aDefinir}
                      onChange={(e) => set("aDefinir", e.target.checked)}
                    />
                    À définir
                  </label>
                </div>
              </Field>
            </>
          )}
        </div>
      )}

      {errors.form && (
        <p
          role="alert"
          className="rounded-xl border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
        >
          {errors.form}
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
        {stepped && step > 0 ? (
          <button type="button" className="btn-ghost" onClick={() => setStep((s) => s - 1)}>
            <ArrowLeft className="size-4" aria-hidden /> Retour
          </button>
        ) : (
          <span />
        )}
        <button type="submit" className="btn-brass grow sm:grow-0" disabled={busy}>
          {stepped && step < STEPS.length - 1 ? (
            <>
              Continuer <ArrowRight className="size-4" aria-hidden />
            </>
          ) : (
            <>
              {busy ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Check className="size-4" aria-hidden />
              )}
              {submitLabel}
            </>
          )}
        </button>
      </div>
    </form>
  );
}

// HTTP sur le réseau local ne fournit pas toujours crypto.randomUUID.
function visitorId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 15) | 64;
  bytes[8] = (bytes[8]! & 63) | 128;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    hex.slice(12, 16),
    hex.slice(16, 20),
    hex.slice(20),
  ].join("-");
}
