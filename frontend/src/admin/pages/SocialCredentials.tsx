import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Copy, Eye, EyeOff, Instagram, Loader2, Lock, Save } from "lucide-react";
import { api } from "../../api/client";
import { useTranslation } from "../../context/TranslationContext";
import { useAuth } from "../components/AuthContext";

type AccountCreds = {
  username: string;
  password: string;
  notes: string;
  updatedAt?: string | null;
};

type Vault = {
  facebook: AccountCreds;
  instagram: AccountCreds;
};

const emptyVault: Vault = {
  facebook: { username: "", password: "", notes: "", updatedAt: null },
  instagram: { username: "", password: "", notes: "", updatedAt: null },
};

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
            notes: payload.facebook?.notes || "",
            updatedAt: payload.facebook?.updatedAt || null,
          },
          instagram: {
            username: payload.instagram?.username || "",
            password: payload.instagram?.password || "",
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
          notes: vault.facebook.notes,
        },
        instagram: {
          username: vault.instagram.username,
          password: vault.instagram.password,
          notes: vault.instagram.notes,
        },
      });
      const payload = data?.data || data || {};
      setVault({
        facebook: {
          username: payload.facebook?.username || vault.facebook.username,
          password: payload.facebook?.password || vault.facebook.password,
          notes: payload.facebook?.notes || vault.facebook.notes,
          updatedAt: payload.facebook?.updatedAt || null,
        },
        instagram: {
          username: payload.instagram?.username || vault.instagram.username,
          password: payload.instagram?.password || vault.instagram.password,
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
    <div className="p-4 sm:p-6 space-y-6 max-w-4xl">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-bold flex items-center gap-2">
          <Lock className="h-6 w-6 text-[var(--gold)]" />
          {t("social_credentials_title", "Facebook & Instagram Vault")}
        </h1>
        <p className="text-sm text-[var(--muted-foreground)]">
          {t(
            "social_credentials_desc",
            "Save and view Facebook and Instagram account credentials (Super Admin only).",
          )}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {(
          [
            {
              key: "facebook" as const,
              title: "Facebook",
              Icon: Lock,
              show: showFbPass,
              setShow: setShowFbPass,
            },
            {
              key: "instagram" as const,
              title: "Instagram",
              Icon: Instagram,
              show: showIgPass,
              setShow: setShowIgPass,
            },
          ] as const
        ).map(({ key, title, Icon, show, setShow }) => (
          <section
            key={key}
            className="rounded-xl border border-[var(--gold)]/25 bg-[var(--background)]/70 p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-sm font-bold text-[var(--gold)]">
              <Icon className="h-4 w-4" />
              {title}
            </div>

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

      <button
        type="button"
        className="btn-base btn-gold inline-flex items-center gap-2"
        onClick={save}
        disabled={saving}
      >
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
        {t("social_credentials_save", "Save credentials")}
      </button>
    </div>
  );
}
