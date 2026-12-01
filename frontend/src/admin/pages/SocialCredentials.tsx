import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  Instagram,
  LayoutDashboard,
  Loader2,
  Lock,
  Save,
  Share2,
} from "lucide-react";
import { api } from "../../api/client";
import { useTranslation } from "../../context/TranslationContext";
import { useAuth } from "../components/AuthContext";

type AccountCreds = {
  username: string;
  password: string;
  pageUrl: string;
  notes: string;
  updatedAt?: string | null;
};

type Vault = {
  facebook: AccountCreds;
  instagram: AccountCreds;
};

const emptyVault: Vault = {
  facebook: { username: "", password: "", pageUrl: "", notes: "", updatedAt: null },
  instagram: { username: "", password: "", pageUrl: "", notes: "", updatedAt: null },
};

function FacebookGlyph({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M22 12.07C22 6.48 17.52 2 11.93 2S1.86 6.48 1.86 12.07c0 5.02 3.66 9.18 8.44 9.93v-7.03H7.9v-2.9h2.4V9.41c0-2.37 1.4-3.68 3.55-3.68 1.03 0 2.1.18 2.1.18v2.32h-1.18c-1.17 0-1.53.73-1.53 1.48v1.78h2.61l-.42 2.9h-2.19V22c4.78-.75 8.44-4.91 8.44-9.93z" />
    </svg>
  );
}

export default function SocialCredentials() {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [vault, setVault] = useState<Vault>(emptyVault);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showFbPass, setShowFbPass] = useState(false);
  const [showIgPass, setShowIgPass] = useState(false);

  const role =
    user?.role ?? (user as any)?.role_id ?? (user as any)?.roleId ?? (user as any)?.roleName;
  const isSuper =
    Number(role) === 3 ||
    String(role || "").toLowerCase().includes("super");

  useEffect(() => {
    if (!isSuper) {
      setLoading(false);
      return;
    }
    (async () => {
      try {
        const { data } = await api.get("/admin/settings/social-credentials");
        const payload = data?.data || data || {};
        setVault({
          facebook: {
            username: payload.facebook?.username || "",
            password: payload.facebook?.password || "",
            pageUrl: payload.facebook?.pageUrl || "",
            notes: payload.facebook?.notes || "",
            updatedAt: payload.facebook?.updatedAt || null,
          },
          instagram: {
            username: payload.instagram?.username || "",
            password: payload.instagram?.password || "",
            pageUrl: payload.instagram?.pageUrl || "",
            notes: payload.instagram?.notes || "",
            updatedAt: payload.instagram?.updatedAt || null,
          },
        });
      } catch {
        toast.error(t("social_credentials_load_error", "Could not load credentials."));
      } finally {
        setLoading(false);
      }
    })();
  }, [isSuper, t]);

  const copyText = async (value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t("copied", "Copied"));
    } catch {
      toast.error(t("copy_failed", "Copy failed"));
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const { data } = await api.put("/admin/settings/social-credentials", {
        facebook: {
          username: vault.facebook.username,
          password: vault.facebook.password,
          pageUrl: vault.facebook.pageUrl,
          notes: vault.facebook.notes,
        },
        instagram: {
          username: vault.instagram.username,
          password: vault.instagram.password,
          pageUrl: vault.instagram.pageUrl,
          notes: vault.instagram.notes,
        },
      });
      const payload = data?.data || data || {};
      setVault({
        facebook: {
          username: payload.facebook?.username || vault.facebook.username,
          password: payload.facebook?.password || vault.facebook.password,
          pageUrl: payload.facebook?.pageUrl || vault.facebook.pageUrl,
          notes: payload.facebook?.notes || vault.facebook.notes,
          updatedAt: payload.facebook?.updatedAt || null,
        },
        instagram: {
          username: payload.instagram?.username || vault.instagram.username,
          password: payload.instagram?.password || vault.instagram.password,
          pageUrl: payload.instagram?.pageUrl || vault.instagram.pageUrl,
          notes: payload.instagram?.notes || vault.instagram.notes,
          updatedAt: payload.instagram?.updatedAt || null,
        },
      });
      toast.success(t("social_credentials_saved", "Credentials saved successfully."));
    } catch {
      toast.error(t("social_credentials_save_error", "Could not save credentials."));
    } finally {
      setSaving(false);
    }
  };

  if (!isSuper) {
    return (
      <div className="p-6">
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm">
          {t("super_admin_only", "This page is reserved for Super Admins.")}
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-8 flex items-center justify-center gap-2 text-sm text-[var(--muted-foreground)]">
        <Loader2 className="h-4 w-4 animate-spin" />
        {t("loading", "Loading...")}
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-5xl mx-auto">
      <div className="rounded-2xl border border-[var(--gold)]/30 bg-gradient-to-br from-[var(--gold)]/10 via-[var(--background)] to-[var(--background)] p-5 sm:p-6 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold flex items-center gap-2">
              <Lock className="h-6 w-6 text-[var(--gold)]" />
              {t("social_credentials_title", "Facebook & Instagram Vault")}
            </h1>
            <p className="text-sm text-[var(--muted-foreground)] max-w-2xl">
              {t(
                "social_credentials_desc",
                "Save login credentials and public page URLs. Members see the pages on their social dashboard.",
              )}
            </p>
          </div>
          <Link
            to="/admin/social-hub"
            className="btn-base btn-outline-ink inline-flex items-center gap-2 text-xs font-bold"
          >
            <LayoutDashboard className="h-3.5 w-3.5" />
            {t("social_hub_open", "Open member social hub")}
          </Link>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {(
          [
            {
              key: "facebook" as const,
              title: "Facebook",
              Icon: FacebookGlyph,
              show: showFbPass,
              setShow: setShowFbPass,
              accent: "from-[#1877F2]/15 to-transparent border-[#1877F2]/35",
              iconColor: "text-[#1877F2]",
            },
            {
              key: "instagram" as const,
              title: "Instagram",
              Icon: Instagram,
              show: showIgPass,
              setShow: setShowIgPass,
              accent: "from-[#E1306C]/15 to-transparent border-[#E1306C]/35",
              iconColor: "text-[#E1306C]",
            },
          ] as const
        ).map(({ key, title, Icon, show, setShow, accent, iconColor }) => (
          <section
            key={key}
            className={`rounded-2xl border bg-gradient-to-b ${accent} bg-[var(--background)]/80 p-4 sm:p-5 space-y-3 shadow-sm`}
          >
            <div className={`flex items-center gap-2 text-sm font-bold ${iconColor}`}>
              <Icon className="h-5 w-5" />
              {title}
            </div>

            {key === "facebook" && (
              <div className="rounded-xl border border-[#1877F2]/30 bg-[#1877F2]/10 p-3 text-xs text-[var(--foreground)] space-y-1.5">
                <p className="font-semibold">
                  {t(
                    "social_credentials_fb_shared_admin",
                    "Ce compte Facebook unique est administrateur des deux pages officielles : Roots Tunisia et Roots Egypt.",
                  )}
                </p>
                <div className="flex flex-wrap gap-3 text-[11px]">
                  <a
                    href="https://www.facebook.com/rootstunisie/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#1877F2] hover:underline"
                  >
                    Roots Tunisia <ExternalLink className="h-3 w-3" />
                  </a>
                  <a
                    href="https://www.facebook.com/rootsegyptorg/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-[#1877F2] hover:underline"
                  >
                    Roots Egypt <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            )}

            <label className="block space-y-1 text-xs">
              <span>{t("social_credentials_page_url", "Public page URL")}</span>
              <div className="flex gap-2">
                <input
                  className="input-base flex-1"
                  value={vault[key].pageUrl}
                  placeholder={
                    key === "facebook"
                      ? "https://www.facebook.com/your-page"
                      : "https://www.instagram.com/your-account"
                  }
                  onChange={(e) =>
                    setVault((prev) => ({
                      ...prev,
                      [key]: { ...prev[key], pageUrl: e.target.value },
                    }))
                  }
                  autoComplete="off"
                />
                {vault[key].pageUrl ? (
                  <a
                    href={vault[key].pageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-base btn-outline-ink px-2"
                    title={t("social_hub_visit", "Visit page")}
                  >
                    <ExternalLink className="h-4 w-4" />
                  </a>
                ) : null}
              </div>
            </label>

            <label className="block space-y-1 text-xs">
              <span>{t("social_credentials_username", "Username / email")}</span>
              <div className="flex gap-2">
                <input
                  className="input-base flex-1"
                  value={vault[key].username}
                  onChange={(e) =>
                    setVault((prev) => ({
                      ...prev,
                      [key]: { ...prev[key], username: e.target.value },
                    }))
                  }
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="btn-base btn-outline-ink px-2"
                  onClick={() => copyText(vault[key].username)}
                  title={t("social_credentials_copy", "Copy")}
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </label>

            <label className="block space-y-1 text-xs">
              <span>{t("social_credentials_password", "Password")}</span>
              <div className="flex gap-2">
                <input
                  className="input-base flex-1"
                  type={show ? "text" : "password"}
                  value={vault[key].password}
                  onChange={(e) =>
                    setVault((prev) => ({
                      ...prev,
                      [key]: { ...prev[key], password: e.target.value },
                    }))
                  }
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="btn-base btn-outline-ink px-2"
                  onClick={() => setShow((v) => !v)}
                  title={
                    show
                      ? t("social_credentials_hide", "Hide")
                      : t("social_credentials_show", "Show")
                  }
                >
                  {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  className="btn-base btn-outline-ink px-2"
                  onClick={() => copyText(vault[key].password)}
                  title={t("social_credentials_copy", "Copy")}
                >
                  <Copy className="h-4 w-4" />
                </button>
              </div>
            </label>

            <label className="block space-y-1 text-xs">
              <span>{t("social_credentials_notes", "Notes (optional)")}</span>
              <textarea
                className="input-base min-h-[80px]"
                value={vault[key].notes}
                onChange={(e) =>
                  setVault((prev) => ({
                    ...prev,
                    [key]: { ...prev[key], notes: e.target.value },
                  }))
                }
              />
            </label>

            {vault[key].updatedAt ? (
              <p className="text-[10px] text-[var(--muted-foreground)]">
                {new Date(vault[key].updatedAt!).toLocaleString()}
              </p>
            ) : null}
          </section>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn-base btn-gold inline-flex items-center gap-2"
          onClick={save}
          disabled={saving}
        >
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {t("social_credentials_save", "Save credentials")}
        </button>
        <p className="text-xs text-[var(--muted-foreground)] inline-flex items-center gap-1.5">
          <Share2 className="h-3.5 w-3.5" />
          {t(
            "social_credentials_sync_hint",
            "Page URLs appear on the member Social Hub and dashboard.",
          )}
        </p>
      </div>
    </div>
  );
}
