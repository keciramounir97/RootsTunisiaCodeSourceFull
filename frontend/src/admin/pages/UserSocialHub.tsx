import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ExternalLink,
  Instagram,
  Loader2,
  Lock,
  Share2,
  Sparkles,
} from "lucide-react";
import { api } from "../../api/client";
import { useTranslation } from "../../context/TranslationContext";
import { useAuth } from "../components/AuthContext";

type SocialPages = {
  facebook: { pageUrl: string; label: string };
  instagram: { pageUrl: string; label: string };
};

function FacebookGlyph({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M22 12.07C22 6.48 17.52 2 11.93 2S1.86 6.48 1.86 12.07c0 5.02 3.66 9.18 8.44 9.93v-7.03H7.9v-2.9h2.4V9.41c0-2.37 1.4-3.68 3.55-3.68 1.03 0 2.1.18 2.1.18v2.32h-1.18c-1.17 0-1.53.73-1.53 1.48v1.78h2.61l-.42 2.9h-2.19V22c4.78-.75 8.44-4.91 8.44-9.93z" />
    </svg>
  );
}

export default function UserSocialHub() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [pages, setPages] = useState<SocialPages | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const role =
    user?.role ?? (user as any)?.role_id ?? (user as any)?.roleId ?? (user as any)?.roleName;
  const isSuper =
    Number(role) === 3 ||
    String(role || "").toLowerCase().includes("super");

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/social-pages");
        const payload = data?.data || data || {};
        setPages({
          facebook: {
            pageUrl: payload.facebook?.pageUrl || "https://www.facebook.com/rootstunisie/",
            label: payload.facebook?.label || "Facebook",
          },
          instagram: {
            pageUrl: payload.instagram?.pageUrl || "https://www.instagram.com/rootstunisia/",
            label: payload.instagram?.label || "Instagram",
          },
        });
      } catch {
        setError(t("social_hub_load_error", "Could not load social pages."));
      } finally {
        setLoading(false);
      }
    })();
  }, [t]);

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center gap-2 text-sm text-[var(--muted-foreground)]">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t("loading", "Loading...")}
      </div>
    );
  }

  const cards = [
    {
      key: "facebook",
      title: t("social_hub_facebook_title", "Facebook page"),
      desc: t(
        "social_hub_facebook_desc",
        "Follow Roots updates, archival announcements and community posts.",
      ),
      url: pages?.facebook.pageUrl || "",
      Icon: FacebookGlyph,
      tone: "border-[#1877F2]/35 bg-gradient-to-br from-[#1877F2]/15 via-[var(--background)] to-[var(--background)]",
      iconTone: "bg-[#1877F2]/15 text-[#1877F2]",
      btn: "bg-[#1877F2] hover:bg-[#166FE5] text-white",
    },
    {
      key: "instagram",
      title: t("social_hub_instagram_title", "Instagram page"),
      desc: t(
        "social_hub_instagram_desc",
        "Browse visual archives, heritage stories and behind-the-scenes research.",
      ),
      url: pages?.instagram.pageUrl || "",
      Icon: Instagram,
      tone: "border-[#E1306C]/35 bg-gradient-to-br from-[#E1306C]/15 via-[var(--background)] to-[var(--background)]",
      iconTone: "bg-[#E1306C]/15 text-[#E1306C]",
      btn: "bg-gradient-to-r from-[#F58529] via-[#E1306C] to-[#833AB4] text-white",
    },
  ] as const;

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-5xl mx-auto">
      <section className="rounded-2xl border border-[var(--gold)]/30 bg-gradient-to-br from-[var(--gold)]/12 via-[var(--background)] to-[var(--background)] p-5 sm:p-7 space-y-3">
        <div className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[var(--gold)]">
          <Sparkles className="h-3.5 w-3.5" />
          {t("social_hub_eyebrow", "Community & Archives")}
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2">
          <Share2 className="h-7 w-7 text-[var(--gold)]" />
          {t("social_hub_title", "Your Social Hub")}
        </h1>
        <p className="text-sm text-[var(--muted-foreground)] max-w-2xl leading-relaxed">
          {t(
            "social_hub_desc",
            "Open the official Facebook and Instagram pages in a new window to follow Roots announcements and archival highlights.",
          )}
        </p>
        {isSuper ? (
          <Link
            to="/admin/social-credentials"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--gold)] hover:underline"
          >
            <Lock className="h-3.5 w-3.5" />
            {t("social_hub_manage_credentials", "Manage credentials (Super Admin)")}
          </Link>
        ) : null}
      </section>

      {error ? (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((card) => {
          const Icon = card.Icon;
          const hasUrl = Boolean(card.url);
          return (
            <article
              key={card.key}
              className={`rounded-2xl border p-5 sm:p-6 space-y-4 shadow-sm ${card.tone}`}
            >
              <div className="flex items-start gap-3">
                <div className={`rounded-xl p-3 ${card.iconTone}`}>
                  <Icon className="h-7 w-7" />
                </div>
                <div className="min-w-0 space-y-1">
                  <h2 className="font-display text-lg font-bold">{card.title}</h2>
                  <p className="text-xs text-[var(--muted-foreground)] leading-relaxed">
                    {card.desc}
                  </p>
                </div>
              </div>

              {hasUrl ? (
                <p className="text-[11px] font-mono text-[var(--muted-foreground)] truncate">
                  {card.url}
                </p>
              ) : (
                <p className="text-xs text-[var(--muted-foreground)]">
                  {t(
                    "social_hub_not_configured",
                    "This page link has not been configured yet by the Super Admin.",
                  )}
                </p>
              )}

              {hasUrl ? (
                <a
                  href={card.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-opacity hover:opacity-95 ${card.btn}`}
                >
                  <ExternalLink className="h-4 w-4" />
                  {t("social_hub_visit", "Visit page")}
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold opacity-50 border border-[var(--border-color)]"
                >
                  <ExternalLink className="h-4 w-4" />
                  {t("social_hub_unavailable", "Unavailable")}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
