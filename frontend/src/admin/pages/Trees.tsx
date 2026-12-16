import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import {
  Archive,
  Download,
  Eye,
  FileEdit,
  FileText,
  FolderGit2,
  GitBranch,
  Lock,
  Network,
  Plus,
  RefreshCcw,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Users,
  X,
  Upload,
  FileCode,
  CheckCircle2,
} from "lucide-react";

import { useThemeStore } from "../../store/theme";

import { api } from "../../api/client";
import {
  getApiErrorMessage,
  getGedcomLoadErrorMessage,
  normalizeTree,
  requestWithFallback,
  shouldFallbackRoute,
} from "../../api/helpers";

import { useLanguage } from "../../i18n";

import Toast from "../../components/Toast";
import ErrorBoundary from "../../components/ErrorBoundary";

import TreesBuilder, {
  buildGedcom,
  buildGedcom7,
  parseGedcom,
  parseGedcomX,
  buildGedcomXJson,
  buildGedcomXXml,
} from "../components/TreesBuilder";

import { useAuth } from "../components/AuthContext";

const MAX_GEDCOM_BYTES = 50 * 1024 * 1024;


export default function Trees() {
  const { theme } = useThemeStore();
  const { language: locale, t, dir } = useLanguage();
  const { user } = useAuth();
  const isRtl = dir === "rtl" || locale === "ar";

  const isDark = theme === "dark";
  const isAdmin = (() => {
    const r = Number(user?.role ?? (user as any)?.role_id ?? (user as any)?.roleId ?? 0);
    if (r === 1 || r === 3) return true;
    const s = String(user?.role ?? (user as any)?.roleName ?? "").toLowerCase();
    return s.includes("admin");
  })();

  const pageBg = isDark ? "bg-[#071827]" : "bg-[#f5f1e8]";
  const text = isDark ? "text-white" : "text-[#162238]";
  const card = isDark ? "bg-[#0f1f33]" : "bg-white";
  const border = isDark ? "border-[#1a3048]" : "border-[#e8e4dc]";
  const metaPanel = isDark
    ? "bg-[#1a3048]/50 border-[#1a3048]"
    : "bg-[#24766f]/5 border-[#e8e4dc]";

  const hoverRow = isDark ? "hover:bg-white/5" : "hover:bg-black/[0.02]";
  const inputBg = isDark ? "bg-[#0f1f33]" : "bg-white";
  const inputText = isDark ? "text-[#f8f5ef]" : "text-[#162238]";

  const loadVersion = useRef(0);
  const [tab, setTab] = useState("my"); // my | public
  const [q, setQ] = useState("");
  const [myTrees, setMyTrees] = useState<any[]>([]);
  const [publicTrees, setPublicTrees] = useState<any[]>([]);
  const listVersion = useRef(0);
  const [loadingTrees, setLoadingTrees] = useState(true);
  const [treesError, setTreesError] = useState("");
  const [selectedTree, setSelectedTree] = useState<any>(null);
  const [selectedScope, setSelectedScope] = useState<any>(null); // "my" | "public" | null
  const [loadingGedcom, setLoadingGedcom] = useState(false);
  const [gedcomError, setGedcomError] = useState("");
  const [people, setPeople] = useState<any[]>([]);

  // TWO INDEPENDENT RIGHT-SIDE SIDEBAR DRAWERS
  const [treesListDrawerOpen, setTreesListDrawerOpen] = useState(false);
  const [treeFormDrawerOpen, setTreeFormDrawerOpen] = useState(false);

  const [drawerMode, setDrawerMode] = useState<"form" | "code">("form");
  const [gedcomCodeDraft, setGedcomCodeDraft] = useState("");
  const [saveFormat, setSaveFormat] = useState("gedcom");
  const [uploadedGedcomFile, setUploadedGedcomFile] = useState<File | null>(null);
  const [uploadedGedcomText, setUploadedGedcomText] = useState<string>("");
  const [uploadedFileName, setUploadedFileName] = useState<string>("");
  const drawerFileInputRef = useRef<HTMLInputElement | null>(null);
  const [treeForm, setTreeForm] = useState({
    title: "",
    description: "",
    category: "",
    archiveSource: "",
    documentCode: "",
    isPublic: isAdmin,
    saveToDb: true,
  });

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");
  const [autoSaveNotice, setAutoSaveNotice] = useState("");
  const [autoSaving, setAutoSaving] = useState(false);
  const [deletingTree, setDeletingTree] = useState(false);

  const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoSavePeopleRef = useRef<any[] | null>(null);
  const autoSaveInFlightRef = useRef(false);
  const runAutoSaveRef = useRef<() => Promise<void>>(async () => {});
  const peopleDirtyRef = useRef(false);
  const activeTreeIdRef = useRef<number | string | null>(null);
  const saveInProgressRef = useRef(false);
  const deletedTreeIdsRef = useRef<Set<string>>(new Set());
  const autoFilledFieldsRef = useRef<{ title: boolean; description: boolean; archiveSource: boolean; documentCode: boolean }>({
    title: false,
    description: false,
    archiveSource: false,
    documentCode: false,
  });

  useEffect(() => {
    activeTreeIdRef.current = selectedTree?.id ?? null;
  }, [selectedTree?.id]);

  const refreshLists = useCallback(async ({ notify = false } = {}) => {
    const request = ++listVersion.current;
    setLoadingTrees(true);
    setTreesError("");
    if (notify) setSaveError("");

    const mergeById = (list: any[]) => {
      const map = new Map();
      list.forEach((t: any) => {
        if (!t) return;
        const idStr = String(t.id);
        if (deletedTreeIdsRef.current.has(idStr)) return;
        map.set(idStr, t);
      });
      return Array.from(map.values());
    };

    let refreshedMine: any[] = [];
    let refreshedPublic: any[] = [];
    let loadError = "";

    try {
      const ts = Date.now();
      const myRequest = isAdmin
        ? () => api.get(`/admin/trees?_t=${ts}`, { headers: { "Cache-Control": "no-cache, no-store" } })
        : () => api.get(`/my/trees?_t=${ts}`, { headers: { "Cache-Control": "no-cache, no-store" } });

      const [mineRes, pubRes] = await Promise.allSettled([
        myRequest(),
        api.get(`/trees?_t=${ts}`, { headers: { "Cache-Control": "no-cache, no-store" } }),
      ]);

      if (request !== listVersion.current) return;
      if (mineRes.status === "fulfilled") {
        const rawMine = mineRes.value?.data;
        const mineList = Array.isArray(rawMine) ? rawMine : Array.isArray(rawMine?.data) ? rawMine.data : [];
        const liveMine = mineList.map((t: any) =>
          normalizeTree(t, {
            isPublic: !!t?.is_public || !!t?.isPublic,
          }),
        );
        setMyTrees(mergeById(liveMine));
        if (notify) refreshedMine = liveMine;
      }

      if (pubRes.status === "fulfilled") {
        const rawPub = pubRes.value?.data;
        const pubList = Array.isArray(rawPub) ? rawPub : Array.isArray(rawPub?.data) ? rawPub.data : [];
        const livePublic = pubList.map((t: any) => normalizeTree(t, { isPublic: true }));
        setPublicTrees(mergeById(livePublic));
        if (notify) refreshedPublic = livePublic;
      }

      const err =
        mineRes.status === "rejected"
          ? mineRes.reason
          : pubRes.status === "rejected"
          ? pubRes.reason
          : null;

      if (err) {
        loadError = getApiErrorMessage(err, t("legacy.trees_load_failed", "Failed to load trees"));
        setTreesError(loadError);
        setSaveError(loadError);
      } else if (notify) {
        setSaveSuccess(t("legacy.trees_loaded", "Trees loaded."));
      }
      if (!err) return { mine: refreshedMine, public: refreshedPublic };
    } finally {
      if (request === listVersion.current) setLoadingTrees(false);
    }
  }, [isAdmin, t]);

  useEffect(() => {
    void refreshLists();
  }, [refreshLists]);

  useEffect(() => {
    if (!saveSuccess) return;
    const timer = setTimeout(() => setSaveSuccess(""), 3500);
    return () => clearTimeout(timer);
  }, [saveSuccess]);

  useEffect(() => {
    if (!saveError) return;
    const timer = setTimeout(() => setSaveError(""), 5000);
    return () => clearTimeout(timer);
  }, [saveError]);

  useEffect(() => {
    if (!autoSaveNotice) return;
    const timer = setTimeout(() => setAutoSaveNotice(""), 2500);
    return () => clearTimeout(timer);
  }, [autoSaveNotice]);

  useEffect(() => {
    return () => {
      if (autoSaveTimerRef.current) {
        clearTimeout(autoSaveTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!selectedTree) {
      setTreeForm({
        title: "",
        description: "",
        category: "",
        archiveSource: "",
        documentCode: "",
        isPublic: isAdmin,
        saveToDb: true,
      });
      setSelectedScope(null);
      return;
    }

    setTreeForm({
      title: selectedTree.title || "",
      description: selectedTree.description || "",
      category: selectedTree.category || "",
      archiveSource: selectedTree.archiveSource || "",
      documentCode: selectedTree.documentCode || "",
      isPublic: !!selectedTree.isPublic,
      saveToDb: true,
    });
  }, [selectedTree, isAdmin]);

  useEffect(() => {
    autoSavePeopleRef.current = null;
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    peopleDirtyRef.current = false;
  }, [selectedTree?.id]);

  const trees = tab === "public" ? publicTrees : myTrees;

  // STRICT TREE OWNERSHIP CHECK: A tree is updateable ONLY if the current user is the owner or an admin.
  const isOwner = useMemo(() => {
    if (!selectedTree || !user) return false;
    if (selectedScope === "my") return true;
    const treeOwnerId = selectedTree.owner_id || selectedTree.userId || selectedTree.user_id;
    if (treeOwnerId && user.id && String(treeOwnerId) === String(user.id)) return true;
    const treeOwnerEmail = typeof selectedTree.owner === "string" ? selectedTree.owner : selectedTree.owner?.email;
    if (treeOwnerEmail && user.email && treeOwnerEmail.toLowerCase() === user.email.toLowerCase()) return true;
    return false;
  }, [selectedTree, user, selectedScope]);

  const canUpdateSelected =
    selectedTree &&
    !String(selectedTree.id).startsWith("mock-") &&
    (isOwner || isAdmin);

  const builderReadOnly = !!selectedTree && !canUpdateSelected;

  const filteredTrees = useMemo(() => {
    const query = q.trim().toLowerCase();
    if (!query) return trees;

    return trees.filter((tree) => {
      const title = String(tree.title || "").toLowerCase();
      const ownerRaw = tree.owner ?? tree.owner_name ?? "";
      const ownerValue =
        ownerRaw && typeof ownerRaw === "object"
          ? ownerRaw.fullName || ownerRaw.email || ""
          : ownerRaw || "";
      const owner = String(ownerValue).toLowerCase();

      return title.includes(query) || owner.includes(query);
    });
  }, [trees, q]);

  const upsertTree = (list: any[], patch: any) => {
    const id = String(patch?.id);
    const existing = list.find((t: any) => String(t?.id) === id) || null;
    const merged = existing ? { ...existing, ...patch } : patch;
    return [merged, ...list.filter((t: any) => String(t?.id) !== id)];
  };

  const applyTreeUpdate = ({
    id,
    title,
    description,
    category,
    isPublic,
    hasGedcom,
    archiveSource,
    documentCode,
    data_format,
  }: any) => {
    const patch: any = {
      id,
      title,
      description: description ?? "",
      category: category ?? "",
      archiveSource: archiveSource ?? "",
      documentCode: documentCode ?? "",
      isPublic: !!isPublic,
      updatedAt: new Date().toISOString(),
    };
    if (hasGedcom !== undefined) patch.hasGedcom = !!hasGedcom;
    if (data_format !== undefined) patch.data_format = data_format;

    setMyTrees((prev: any[]) => upsertTree(prev, patch));

    setPublicTrees((prev: any[]) => {
      const without = prev.filter((t: any) => String(t.id) !== String(id));
      if (!isPublic) return without;
      const existing = prev.find((t: any) => String(t.id) === String(id)) || {};
      return upsertTree(without, { ...existing, ...patch });
    });

    setSelectedTree((prev: any) => {
      if (!prev) return prev;
      if (String(prev.id) !== String(id)) return prev;
      return { ...prev, ...patch };
    });
  };

  const openTree = async (tree: any, scope = tab) => {
    const version = ++loadVersion.current;
    setPeople([]);
    setSaveError("");
    setSelectedScope(scope);
    setSelectedTree(tree);
    peopleDirtyRef.current = false;
    setGedcomError("");
    setGedcomCodeDraft("");
    setUploadedGedcomFile(null);
    setUploadedGedcomText("");
    setUploadedFileName("");

    setDrawerMode("form");
    setSaveFormat(tree.data_format === "gedcomx" ? "gedcomx_xml" : tree.data_format || "gedcom");
    if (!tree.hasGedcom && !tree.hasGedcomBackup && !tree.people?.length && !tree.people_count && !String(tree.id).startsWith("mock-")) {
      setPeople([]);
      setSaveSuccess(t("legacy.tree_loaded", "Tree loaded."));
      setLoadingGedcom(false);
      return;
    }
    setLoadingGedcom(true);

    try {
      if (String(tree.id).startsWith("mock-")) {
        const familyName = tree.title.split(" ").pop() || "Ben Salah";
        const mockPeople = [
          {
            id: "m1",
            names: { en: `Mohamed ${familyName}`, ar: `محمد ${familyName}` },
            gender: "Male",
            birthYear: "1920",
            details: "The patriarch.",
            color: "#f8f5ef",
            children: ["m3", "m4"],
            spouse: "m2",
          },
          {
            id: "m2",
            names: { en: `Amina ${familyName}`, ar: `أمينة ${familyName}` },
            gender: "Female",
            birthYear: "1925",
            details: "Matriarch.",
            color: "#f8f5ef",
            children: ["m3", "m4"],
            spouse: "m1",
          },
          {
            id: "m3",
            names: { en: `Ahmed ${familyName}`, ar: `أحمد ${familyName}` },
            gender: "Male",
            birthYear: "1950",
            details: "Eldest son.",
            color: "#f8f5ef",
            father: "m1",
            mother: "m2",
            children: ["m5", "m6"],
            spouse: "s1",
          },
          {
            id: "m4",
            names: { en: `Fatima ${familyName}`, ar: `فاطمة ${familyName}` },
            gender: "Female",
            birthYear: "1955",
            details: "Daughter.",
            color: "#f8f5ef",
            father: "m1",
            mother: "m2",
            children: ["m7"],
            spouse: "s2",
          },
        ];

        setPeople(mockPeople);
        peopleDirtyRef.current = false;
        setSaveSuccess(t("legacy.tree_loaded", "Arbre chargé."));
        setLoadingGedcom(false);
        return;
      }

      const endpoint = isAdmin
        ? `/admin/trees/${tree.id}/gedcom`
        : scope === "public"
        ? `/trees/${tree.id}/gedcom`
        : `/my/trees/${tree.id}/gedcom`;

      const cacheBust = `?_t=${Date.now()}`;
      const noCacheHeaders = { headers: { "Cache-Control": "no-cache, no-store" } };
      let res: any;
      try {
        res = await api.get(`${endpoint}${cacheBust}`, { responseType: "text", ...noCacheHeaders });
      } catch {
        res = await api.get(`/trees/${tree.id}/gedcom${cacheBust}`, { responseType: "text", ...noCacheHeaders });
      }

      if (version !== loadVersion.current) return;
      const raw =
        typeof res?.data === "string"
          ? res.data
          : res?.data && (res.data as any).data != null
          ? String((res.data as any).data)
          : "";

      if (!raw || raw.trim() === "" || raw.trim() === "0 HEAD\n1 GEDC\n2 VERS 5.5.1\n0 TRLR") {
        setPeople([]);
      } else {
        const isGedcomX = tree.data_format === "gedcomx" || /^\s*({|<\?xml)/.test(raw);
        const parsed = isGedcomX ? parseGedcomX(raw) : parseGedcom(raw);
        const parsedPeople = Array.isArray(parsed) ? parsed : [];
        setPeople(parsedPeople);
      }

      peopleDirtyRef.current = false;
      setSaveSuccess(t("legacy.tree_loaded", "Arbre chargé."));
    } catch (err: any) {
      if (version !== loadVersion.current) return;
      setPeople([]);
      const gedcomMessage = getGedcomLoadErrorMessage(
        err?.response?.status,
        typeof err?.response?.data === "string"
          ? err.response.data
          : err?.response?.data?.message || err?.message,
        getApiErrorMessage(err, t("legacy.tree_file_load_failed", "Failed to load tree file")),
      );

      setGedcomError(gedcomMessage);
      peopleDirtyRef.current = false;
      setSaveError(gedcomMessage);
    } finally {
      if (version === loadVersion.current) setLoadingGedcom(false);
    }
  };

  const submitTree = async ({
    treeId,
    title,
    description,
    category,
    archiveSource,
    documentCode,
    isPublic,
    people = [],
    includeFile = true,
    preferPeople = false,
  }: any) => {
    const safeTitle = String(title || "").trim();
    if (!safeTitle) throw new Error(t("legacy.tree_title_required", "Title is required"));

    const fd = new FormData();
    fd.append("title", safeTitle);
    fd.append("description", String(description || ""));

    const categoryValue = String(category || "").trim();
    fd.append("category", categoryValue);

    const archiveValue = String(archiveSource || "").trim();
    if (archiveValue) fd.append("archiveSource", archiveValue);

    const documentValue = String(documentCode || "").trim();
    if (documentValue) fd.append("documentCode", documentValue);

    fd.append("isPublic", String(!!isPublic));
    fd.append("is_public", String(!!isPublic));

    if (includeFile) {
      if (!preferPeople && uploadedGedcomFile) {
        fd.append("file", uploadedGedcomFile);
      } else if (!preferPeople && uploadedGedcomText && uploadedGedcomText.trim().length > 10) {
        const ext = saveFormat === "gedcomx_json" ? "json" : saveFormat.startsWith("gedcomx") ? "xml" : "ged";
        const mime = ext === "json" ? "application/json" : ext === "xml" ? "application/xml" : "text/plain";
        const blob = new Blob([uploadedGedcomText], { type: mime });
        const file = new File([blob], `${safeTitle}.${ext}`, { type: mime });
        fd.append("file", file);
      } else if (!preferPeople && drawerMode === "code" && gedcomCodeDraft && gedcomCodeDraft.trim().length > 10) {
        const ext = saveFormat === "gedcomx_json" ? "json" : saveFormat.startsWith("gedcomx") ? "xml" : "ged";
        const mime = ext === "json" ? "application/json" : ext === "xml" ? "application/xml" : "text/plain";
        const blob = new Blob([gedcomCodeDraft], { type: mime });
        const file = new File([blob], `${safeTitle}.${ext}`, { type: mime });
        fd.append("file", file);
      } else {
        const safePeople = Array.isArray(people) ? people : [];
        let content = "";
        let mime = "text/plain";
        let ext = "ged";
        try {
          if (saveFormat === "gedcom") {
            content = buildGedcom(safePeople, locale, t);
            mime = "text/plain";
            ext = "ged";
          } else if (saveFormat === "gedcom7") {
            content = buildGedcom7(safePeople, locale, t);
            mime = "text/plain";
            ext = "ged";
          } else {
            if (saveFormat === "gedcomx_json") {
              content = buildGedcomXJson(safePeople, locale, t);
              mime = "application/json";
              ext = "json";
            } else {
              content = buildGedcomXXml(safePeople, locale, t);
              mime = saveFormat === "gedcomx_gedx" ? "application/xml" : "application/xml";
              ext = saveFormat === "gedcomx_gedx" ? "gedx" : "xml";
            }
          }
        } catch (err: any) {
          throw new Error(
            err?.message ||
              (saveFormat === "gedcom7"
                ? t("legacy.gedcom7_build_failed", "Failed to build GEDCOM 7.0")
                : saveFormat === "gedcom"
                  ? t("legacy.gedcom_build_failed", "Failed to build GEDCOM")
                  : t("legacy.gedcomx_build_failed", "Failed to build GEDCOM X"))
          );
        }
        const blob = new Blob([content], { type: mime });
        if (blob.size > MAX_GEDCOM_BYTES) {
          throw new Error(t("legacy.file_too_large", "File is too large (max 50MB)."));
        }
        const fileName = `${safeTitle}.${ext}`;
        if (typeof File === "function") {
          const file = new File([blob], fileName, { type: mime });
          fd.append("file", file);
        } else {
          fd.append("file", blob, fileName);
        }
      }
      if (saveFormat === "gedcom7") {
        fd.append("dataFormat", "gedcom7");
        fd.append("data_format", "gedcom7");
      } else if (saveFormat === "gedcom") {
        fd.append("dataFormat", "gedcom");
        fd.append("data_format", "gedcom");
      } else if (saveFormat.startsWith("gedcomx")) {
        fd.append("dataFormat", "gedcomx");
        fd.append("data_format", "gedcomx");
      }
    }

    const targetId = treeId || activeTreeIdRef.current;
    if (targetId && !String(targetId).startsWith("mock-")) {
      const res = isAdmin
        ? await api.put(`/admin/trees/${targetId}`, fd)
        : await api.put(`/my/trees/${targetId}`, fd);
      const payload = res?.data;
      return payload?.data?.id ?? payload?.id ?? targetId;
    }

    const idempotencyKey = `tree_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    fd.append("idempotencyKey", idempotencyKey);
    fd.append("idempotency_key", idempotencyKey);

    const endpoint = isAdmin
      ? `/admin/trees?idempotencyKey=${encodeURIComponent(idempotencyKey)}`
      : `/my/trees?idempotencyKey=${encodeURIComponent(idempotencyKey)}`;

    const res = await api.post(endpoint, fd);

    const payload = res?.data;
    const newId = payload?.data?.id ?? payload?.id ?? (res as any)?.id;
    if (newId) {
      activeTreeIdRef.current = newId;
    }
    if (!newId) throw new Error(t("legacy.save_failed", "Save failed"));
    return newId;
  };

  const downloadTreeFile = async (tree: any, scope?: string) => {
    if (!tree?.id) return;
    const endpoint =
      isAdmin
        ? `/admin/trees/${tree.id}/gedcom`
        : scope === "public"
        ? `/trees/${tree.id}/gedcom`
        : `/my/trees/${tree.id}/gedcom`;

    try {
      const res = await api.get(endpoint, { responseType: "blob" });
      const blob = new Blob([res.data], { type: "text/plain" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      let fileName = String(tree.title || "tree").trim() || "tree";
      fileName = fileName.replace(/[^\w.-]+/g, "_");
      const disp = res.headers?.["content-disposition"];
      if (disp && /filename[*]?=(?:UTF-8'')?"?([^";\n]+)"?/i.test(disp)) {
        const match = disp.match(/filename[*]?=(?:UTF-8'')?"?([^";\n]+)"?/i);
        if (match && match[1]) fileName = match[1].trim();
      } else {
        const ext = tree.data_format === "gedcomx" ? "gedx" : "ged";
        fileName = `${fileName}.${ext}`;
      }
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setSaveError(
        getApiErrorMessage(err, t("legacy.download_failed", "Download failed"))
      );
    }
  };

  const extractGedcomMetadata = (text: string) => {
    const cleanedText = String(text || "").replace(/^\uFEFF/, "").trim();
    if (!cleanedText) return { title: "", description: "", source: "", docCode: "" };

    // GEDCOM X JSON support
    if (cleanedText.startsWith("{")) {
      try {
        const data = JSON.parse(cleanedText);
        let title =
          data?.sourceDescriptions?.[0]?.titles?.[0]?.value ||
          data?.title ||
          "";
        if (!title && Array.isArray(data?.persons) && data.persons.length > 0) {
          const p0 = data.persons[0];
          const fullName =
            p0?.names?.[0]?.nameForms?.[0]?.fullText ||
            p0?.display?.name ||
            "";
          if (fullName && fullName.toLowerCase() !== "unknown") {
            title = `${t("legacy.family_tree_prefix", "Arbre Famille")} ${String(fullName).trim()}`;
          }
        }
        const description = String(
          data?.description ||
          data?.attribution?.changeMessage ||
          data?.sourceDescriptions?.[0]?.notes?.[0]?.text ||
          ""
        ).trim();
        const source = String(
          data?.sourceDescriptions?.[0]?.citations?.[0]?.value ||
          data?.attribution?.contributor?.resource ||
          ""
        ).trim();
        const docCode = String(data?.id || data?.sourceDescriptions?.[0]?.id || "").trim();
        return { title: String(title || "").trim(), description, source, docCode };
      } catch {
        // fall through to text/XML checks
      }
    }

    // GEDCOM X XML support
    if (cleanedText.startsWith("<")) {
      const titleTag = cleanedText.match(/<(?:[\w-]+:)?title[^>]*>([^<]+)<\//i)?.[1]?.trim() || "";
      const firstFullText = cleanedText.match(/<(?:[\w-]+:)?fullText[^>]*>([^<]+)<\//i)?.[1]?.trim() || "";
      const descTag = cleanedText.match(/<(?:[\w-]+:)?(?:description|changeMessage)[^>]*>([^<]+)<\//i)?.[1]?.trim() || "";
      const citationTag = cleanedText.match(/<(?:[\w-]+:)?value[^>]*>([^<]+)<\//i)?.[1]?.trim() || "";
      const title =
        titleTag ||
        (firstFullText && firstFullText.toLowerCase() !== "unknown"
          ? `${t("legacy.family_tree_prefix", "Arbre Famille")} ${firstFullText}`
          : "");
      return { title, description: descTag, source: citationTag, docCode: "" };
    }

    // Standard GEDCOM 5.5.1 / 7.0 support
    const header = cleanedText.split(/^0[ \t]+(?!HEAD\b)/im, 1)[0];
    let title = header.match(/^1[ \t]+TITL[ \t]+(.+)$/im)?.[1]?.trim() || "";
    let description = "";
    let source = "";
    let docCode = "";
    const lines = cleanedText.split(/\r?\n/);
    let individual = false;
    for (const l of lines) {
      const line = l.trim();
      if (!line) continue;
      if (line.startsWith("0 ")) individual = /^0\s+@\S+@\s+INDI\b/i.test(line);
      if (!individual && line.startsWith("1 SOUR ") && !source) {
        source = line.replace(/^1 SOUR\s+/, "").trim();
      }
      if (!individual && line.startsWith("1 NOTE ") && !description) {
        description = line.replace(/^1 NOTE\s+/, "").trim();
      }
      if (line.startsWith("1 REFN ") && !docCode) {
        docCode = line.replace(/^1 REFN\s+/, "").trim();
      }
      if (individual && (line.startsWith("1 NAME ") || line.startsWith("2 NAME ")) && !title) {
        const rawName = line.replace(/^[12] NAME\s+/, "").replace(/\//g, "").trim();
        if (rawName && rawName.toLowerCase() !== "unknown") {
          title = `${t("legacy.family_tree_prefix", "Arbre Famille")} ${rawName}`;
        }
      }
    }
    return { title, description, source, docCode };
  };

  const handleUploadedGedcomFile = async (file: File) => {
    if (!file) return;
    if (file.size > MAX_GEDCOM_BYTES) return setSaveError(t("legacy.file_too_large", "File is too large (max 50MB)."));
    try {
      const text = await file.text();
      const trimmed = text.trim();
      if (!trimmed) {
        setSaveError(t("legacy.gedcom_empty", "GEDCOM file is empty."));
        return;
      }
      const isX =
        file.name.endsWith(".json") ||
        file.name.endsWith(".xml") ||
        file.name.endsWith(".gedx") ||
        /^\s*({|<\?xml)/.test(trimmed);
      const parsed = isX ? parseGedcomX(trimmed) : parseGedcom(trimmed);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        setSaveError(
          t(
            "no_valid_gedcom_records",
            "No valid individual records found in the provided GEDCOM file."
          )
        );
        return;
      }

      setUploadedGedcomFile(file);
      setUploadedGedcomText(text);
      setUploadedFileName(file.name);
      setGedcomCodeDraft(text);
      setPeople(parsed);

      if (isX) {
        setSaveFormat(file.name.endsWith(".json") ? "gedcomx_json" : "gedcomx_xml");
      } else if (/VERS\s+7\.0/i.test(text)) {
        setSaveFormat("gedcom7");
      } else {
        setSaveFormat("gedcom");
      }

      setSaveSuccess(
        `${t("legacy.gedcom_imported", "GEDCOM importé avec succès")} : ${file.name} (${parsed.length} ${t("legacy.individuals_detected", "individus")})`
      );
      setSaveError("");
    } catch (err: any) {
      setSaveError(err?.message || t("legacy.import_gedcom_failed", "Failed to import GEDCOM"));
    }
  };

  const handleToolbarFileImported = (file: File, text: string, parsed: any[]) => {
    // Keep the file on the canvas. The add-tree form stays closed until the user opens it.
    loadVersion.current++;
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    autoSavePeopleRef.current = null;
    peopleDirtyRef.current = false;
    activeTreeIdRef.current = null;
    setSelectedTree(null);
    setSelectedScope(null);
    setUploadedGedcomFile(file);
    setUploadedGedcomText(text);
    setUploadedFileName(file.name);
    setGedcomCodeDraft(text);
    setSaveFormat(/\.json$/i.test(file.name) ? "gedcomx_json" :
      /\.(xml|gedx)$/i.test(file.name) ? "gedcomx_xml" : /VERS\s+7\.0/i.test(text) ? "gedcom7" : "gedcom");
    setTreeForm({
      title: "",
      description: "",
      category: "",
      archiveSource: "",
      documentCode: "",
      isPublic: isAdmin,
      saveToDb: true,
    });
    void parsed;
  };

  const runAutoSave = async () => {
    if (saveInProgressRef.current || saving || autoSaveInFlightRef.current) return;

    // STRICT GUARD: Auto-save ONLY applies to an already-existing, saved tree.
    // It must NEVER silently create a new database tree behind the user's back on an unsaved draft canvas!
    const targetTreeId = activeTreeIdRef.current || (canUpdateSelected ? selectedTree?.id : null);
    if (!targetTreeId || String(targetTreeId).startsWith("mock-")) {
      return;
    }

    const pending = autoSavePeopleRef.current || people;
    if (!Array.isArray(pending) || pending.length === 0) return;

    let targetTitle = String(treeForm.title || selectedTree?.title || "").trim();
    if (!targetTitle) {
      targetTitle = selectedTree?.title || "Arbre Généalogique";
    }

    const nextDescription =
      treeForm.description !== undefined && treeForm.description !== null
        ? String(treeForm.description)
        : String(selectedTree?.description || "");

    const nextIsPublic =
      treeForm.isPublic !== undefined && treeForm.isPublic !== null
        ? !!treeForm.isPublic
        : (selectedTree ? !!selectedTree.isPublic : !!isAdmin);

    autoSaveInFlightRef.current = true;
    setAutoSaving(true);
    setSaveError("");

    try {
      const nextDataFormat =
        saveFormat === "gedcom"
          ? "gedcom"
          : saveFormat === "gedcom7"
          ? "gedcom7"
          : "gedcomx";

      const treeId = await submitTree({
        treeId: targetTreeId,
        title: targetTitle,
        description: nextDescription,
        category: treeForm.category || "",
        archiveSource: treeForm.archiveSource || "",
        documentCode: treeForm.documentCode || "",
        isPublic: nextIsPublic,
        people: pending,
        includeFile: true,
        preferPeople: true,
      });

      if (treeId && String(activeTreeIdRef.current) === String(targetTreeId)) {
        activeTreeIdRef.current = treeId;
        const updatedTreeObj = {
          id: treeId,
          title: targetTitle,
          description: nextDescription,
          category: treeForm.category || "",
          archiveSource: treeForm.archiveSource || "",
          documentCode: treeForm.documentCode || "",
          isPublic: nextIsPublic,
          hasGedcom: true,
          data_format: nextDataFormat,
        };

        applyTreeUpdate(updatedTreeObj);
        if (autoSavePeopleRef.current === pending) {
          setAutoSaveNotice(t("legacy.auto_saved", "Auto-sauvegardé."));
          peopleDirtyRef.current = false;
          autoSavePeopleRef.current = null;
        }
      }
    } catch (err) {
      console.warn("Auto-save note:", err);
      setSaveError(getApiErrorMessage(err, t("legacy.save_failed", "Auto-save failed")));
    } finally {
      autoSaveInFlightRef.current = false;
      setAutoSaving(false);
      // An edit's debounce may expire while this request is running. Only
      // acknowledge the snapshot we sent, then drain newer edits for this tree.
      if (String(activeTreeIdRef.current) === String(targetTreeId) &&
          autoSavePeopleRef.current && autoSavePeopleRef.current !== pending) {
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = setTimeout(() => void runAutoSaveRef.current(), 600);
      }
    }
  };
  runAutoSaveRef.current = runAutoSave;

  const handleCanvasPeopleChange = useCallback((updater: any) => {
    setUploadedGedcomFile(null);
    setUploadedGedcomText("");
    setUploadedFileName("");
    setGedcomCodeDraft("");
    setPeople(updater);
  }, []);

  const scheduleAutoSave = (nextPeople: any[]) => {
    // Visual edits become the source of truth — clear any stale uploaded file / code draft
    setUploadedGedcomFile(null);
    setUploadedGedcomText("");
    setUploadedFileName("");
    setGedcomCodeDraft("");
    // Only schedule auto-save if editing an existing tree in the database
    const targetTreeId = activeTreeIdRef.current || selectedTree?.id;
    if (!targetTreeId || String(targetTreeId).startsWith("mock-")) {
      return;
    }
    peopleDirtyRef.current = true;
    autoSavePeopleRef.current = nextPeople;
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    autoSaveTimerRef.current = setTimeout(() => {
      void runAutoSaveRef.current();
    }, 600);
  };

  const clearCanvas = () => {
    loadVersion.current++;
    setLoadingGedcom(false);
    autoSavePeopleRef.current = null;
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    activeTreeIdRef.current = null;
    saveInProgressRef.current = false;
    autoSaveInFlightRef.current = false;
    setSelectedTree(null);
    setSelectedScope(null);
    setPeople([]);
    setGedcomError("");
    setGedcomCodeDraft("");
    setUploadedGedcomFile(null);
    setUploadedGedcomText("");
    setUploadedFileName("");
    autoFilledFieldsRef.current = { title: false, description: false, archiveSource: false, documentCode: false };
    peopleDirtyRef.current = false;
  };

  const detachUploadedGedcomFile = () => {
    setUploadedGedcomFile(null);
    setUploadedGedcomText("");
    setUploadedFileName("");
    setGedcomCodeDraft("");
    if (!selectedTree) {
      setPeople([]);
    }
    setSaveError("");
    setSaveSuccess(t("legacy.file_removed", "Fichier GEDCOM retiré."));
  };

  const openNewTreeForm = () => {
    // Starting a new tree must never copy the open tree's people or file.
    if (selectedTree) clearCanvas();
    setDrawerMode("form");
    setSaveError("");
    setSaveSuccess("");
    if (selectedTree || (!people.length && !uploadedGedcomFile)) {
      setTreeForm({ title: "", description: "", category: "", archiveSource: "",
        documentCode: "", isPublic: isAdmin, saveToDb: true });
      setSaveFormat("gedcom");
    } else {
      setTreeForm(prev => ({ ...prev, saveToDb: true }));
    }
    setTreeFormDrawerOpen(true);
    setTreesListDrawerOpen(false);
  };

  const saveCurrentAsTree = async () => {
    if (saveInProgressRef.current || saving || autoSaveInFlightRef.current) {
      console.warn("Save already in flight, ignoring duplicate click.");
      return;
    }

    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }

    saveInProgressRef.current = true;
    setSaving(true);
    setSaveError("");
    setSaveSuccess("");

    try {
      const currentTargetId = activeTreeIdRef.current || (canUpdateSelected ? selectedTree?.id : null);
      const isUpdateMode = Boolean(currentTargetId && !String(currentTargetId).startsWith("mock-"));
      const hasUploadedFile = !!uploadedGedcomFile || (!!uploadedGedcomText && uploadedGedcomText.trim().length > 10);
      const hasPeople = people.length > 0;

      let title = String(treeForm.title || "").trim();
      if (!title && isUpdateMode && selectedTree?.title) title = String(selectedTree.title).trim();
      if (!title) {
        setSaveError(t("legacy.tree_title_required", "Title is required"));
        return;
      }

      if (!treeForm.saveToDb) {
        setTreeForm((prev) => ({ ...prev, saveToDb: true }));
      }

      const description = String(treeForm.description || "");
      const isPublic = !!treeForm.isPublic;
      const includeFile = hasUploadedFile || (drawerMode === "code" && !!gedcomCodeDraft.trim())
        || (hasPeople && (!isUpdateMode || peopleDirtyRef.current));
      const nextHasGedcom = includeFile || !!selectedTree?.hasGedcom || !!selectedTree?.hasGedcomBackup;

      const treeId = await submitTree({
        treeId: currentTargetId,
        title,
        description,
        category: treeForm.category || "",
        archiveSource: treeForm.archiveSource || "",
        documentCode: treeForm.documentCode || "",
        isPublic,
        people,
        includeFile,
      });

      if (treeId) {
        activeTreeIdRef.current = treeId;
        const nextDataFormat = includeFile
          ? (saveFormat === "gedcom" ? "gedcom" : saveFormat === "gedcom7" ? "gedcom7" : "gedcomx")
          : selectedTree?.data_format;

        const updatedTreeData = {
          id: treeId,
          title,
          description,
          category: treeForm.category || "",
          archiveSource: treeForm.archiveSource || "",
          documentCode: treeForm.documentCode || "",
          isPublic,
          hasGedcom: nextHasGedcom,
          data_format: nextDataFormat,
        };

        applyTreeUpdate(updatedTreeData);

        setTab("my");
        setSaveSuccess(
          t(
            isUpdateMode ? "tree_updated" : "tree_saved",
            isUpdateMode ? "Tree updated." : "Tree saved."
          )
        );

        setSelectedTree(updatedTreeData);
        setSelectedScope("my");
        peopleDirtyRef.current = false;
        setUploadedGedcomFile(null);
        setUploadedGedcomText("");
        setUploadedFileName("");
        setGedcomCodeDraft("");
        setTreeFormDrawerOpen(false);
      }
      await refreshLists();
    } catch (err) {
      setSaveError(getApiErrorMessage(err, "Save failed"));
    } finally {
      saveInProgressRef.current = false;
      setSaving(false);
    }
  };

  const deleteTreeDirect = async (tree: any, e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (!tree?.id) return;

    const shouldDelete = window.confirm(
      t(
        "legacy.confirm_delete_tree_full",
        "Supprimer définitivement cet arbre généalogique ? Il sera effacé de vos arbres, des arbres publics et de la base de données."
      )
    );
    if (!shouldDelete) return;

    const deletedId = String(tree.id);
    deletedTreeIdsRef.current.add(deletedId);

    // Immediate optimistic removal from both states
    setMyTrees((prev) => prev.filter((t) => String(t.id) !== deletedId));
    setPublicTrees((prev) => prev.filter((t) => String(t.id) !== deletedId));

    if (String(selectedTree?.id) === deletedId || String(activeTreeIdRef.current) === deletedId) {
      clearCanvas();
      setTreeFormDrawerOpen(false);
    }

    try {
      if (isAdmin) {
        await api.delete(`/admin/trees/${deletedId}`);
      } else {
        await api.delete(`/my/trees/${deletedId}`);
      }
      setSaveSuccess(t("legacy.tree_deleted", "Arbre généalogique supprimé avec succès."));
    } catch (err: any) {
      if (err?.response?.status !== 404) {
        deletedTreeIdsRef.current.delete(deletedId);
        setSaveError(getApiErrorMessage(err, t("legacy.delete_failed", "Échec de la suppression")));
      }
    } finally {
      await refreshLists();
    }
  };

  const deleteTree = async () => {
    if (!canUpdateSelected || !selectedTree) {
      setSaveError(t("legacy.cannot_delete_others_tree", "You cannot delete a tree that is not yours."));
      return;
    }

    const shouldDelete = window.confirm(
      t(
        "legacy.confirm_delete_tree_full",
        "Supprimer définitivement cet arbre généalogique ? Il sera effacé de vos arbres, des arbres publics et de la base de données."
      )
    );
    if (!shouldDelete) return;

    const deletedId = String(selectedTree.id);
    deletedTreeIdsRef.current.add(deletedId);
    setDeletingTree(true);
    setSaveError("");
    setSaveSuccess("");

    // Immediate optimistic removal from both lists and canvas
    setMyTrees((prev) => prev.filter((t) => String(t.id) !== deletedId));
    setPublicTrees((prev) => prev.filter((t) => String(t.id) !== deletedId));
    clearCanvas();
    setTreeFormDrawerOpen(false);

    try {
      if (isAdmin) {
        await api.delete(`/admin/trees/${deletedId}`);
      } else {
        await api.delete(`/my/trees/${deletedId}`);
      }
      setSaveSuccess(t("legacy.tree_deleted", "Arbre généalogique supprimé avec succès."));
    } catch (err: any) {
      if (err?.response?.status !== 404) {
        deletedTreeIdsRef.current.delete(deletedId);
        setSaveError(getApiErrorMessage(err, t("legacy.delete_failed", "Échec de la suppression")));
      }
    } finally {
      setDeletingTree(false);
      await refreshLists();
    }
  };

  useEffect(() => {
    const protectChanges = (event: Event) => {
      if (treeFormDrawerOpen || peopleDirtyRef.current || saving || autoSaving || (!selectedTree && people.length)) event.preventDefault();
    };
    window.addEventListener("roots:before-update", protectChanges);
    return () => window.removeEventListener("roots:before-update", protectChanges);
  }, [treeFormDrawerOpen, saving, autoSaving, selectedTree, people]);

  const saveToast = saveError || saveSuccess;
  const saveToastTone = saveError ? "error" : "success";

  return (
    <div dir={isRtl ? "rtl" : "ltr"} className={`p-4 min-h-screen ${pageBg} ${text} heritage-page-root relative text-start`}>
      <Toast
        message={saveToast}
        tone={saveToastTone}
        onClose={() => {
          setSaveError("");
          setSaveSuccess("");
        }}
      />

      {/* TOP HEADER / ACTION BAR */}
      <div
        className={`rounded-xl p-5 mb-5 border ${border} bg-gradient-to-r from-[var(--primary)]/10 to-[var(--gold)]/15 heritage-panel heritage-panel--accent shadow-md`}
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-[var(--gold)]/15 border border-[var(--gold)]/30">
              <Network className="w-6 h-6 text-[var(--gold)]" />
            </div>
            <div>
              <h3 className="text-2xl font-bold font-cinzel text-[var(--primary)] dark:text-[var(--gold)]">
                {t("legacy.trees_builder", "Family Tree Builder")}
              </h3>
              <p className="opacity-75 text-xs sm:text-sm">
                {t("legacy.trees_builder_desc",
                  "Public trees are visible to everyone; private trees are only for you.",
                )}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* LIVE AUTO-SAVE BADGE */}
            {autoSaving ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-teal-500/40 bg-teal-500/10 text-teal-600 dark:text-teal-400 text-xs font-bold animate-pulse">
                <RefreshCcw className="w-3.5 h-3.5 animate-spin" />
                <span>{t("legacy.auto_saving", "Sauvegarde automatique...")}</span>
              </div>
            ) : autoSaveNotice ? (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-ping" />
                <span>{autoSaveNotice}</span>
              </div>
            ) : null}

            {/* BUTTON 1: SEE MY TREES (Opens Trees List Sidebar Drawer) */}
            <button
              type="button"
              onClick={() => {
                setTreesListDrawerOpen((o) => !o);
                setTreeFormDrawerOpen(false);
              }}
              className="interactive-btn btn-neu btn-neu--primary px-4 py-2.5 text-xs font-bold inline-flex items-center gap-2 shadow-lg hover:scale-105 transition-all"
              title={t("legacy.see_my_trees", "See My Trees")}
            >
              <Eye className="w-4 h-4 text-white" />
              <span>{t("legacy.see_my_trees", "See My Trees")}</span>
              <span className="ms-1 px-2 py-0.5 rounded-full text-[10px] bg-white/20 text-white font-extrabold">
                {myTrees.length}
              </span>
            </button>

            {/* BUTTON 2: PERMANENT "+ ADD TREE" BUTTON (Opens Tree Form Sidebar Drawer for New Tree) */}
            <button
              type="button"
              onClick={openNewTreeForm}
              className="interactive-btn btn-neu px-4 py-2.5 text-xs font-bold inline-flex items-center gap-2 border border-[var(--gold)]/50 bg-[var(--gold)]/10 text-[var(--primary)] dark:text-[var(--gold)] hover:bg-[var(--gold)]/20 transition-all shadow-sm"
              title={t("legacy.add_tree", "Add Tree")}
            >
              <Plus className="w-4 h-4 text-[var(--primary)] dark:text-[var(--gold)]" />
              <span>{t("legacy.add_tree", "Add Tree")}</span>
            </button>

            {/* BUTTON 3: "EDIT TREE" BUTTON (Visible ONLY when a tree is loaded AND user is owner / can update) */}
            {canUpdateSelected && (
              <button
                type="button"
                onClick={() => {
                  setTreeFormDrawerOpen(true);
                  setTreesListDrawerOpen(false);
                }}
                className="interactive-btn btn-neu px-4 py-2.5 text-xs font-bold inline-flex items-center gap-2 border border-[#d9a441]/50 bg-[#d9a441]/10 text-[#d9a441] hover:bg-[#d9a441]/20 transition-all shadow-sm"
                title={t("legacy.edit_tree", "Edit Tree")}
              >
                <FileEdit className="w-4 h-4 text-[#d9a441]" />
                <span>{t("legacy.edit_tree", "Edit Tree")}</span>
              </button>
            )}

            {/* READ-ONLY BADGE IF TREE BELONGS TO ANOTHER USER */}
            {selectedTree && !canUpdateSelected && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-bold shadow-xs">
                <Lock className="w-3.5 h-3.5" />
                <span>{t("legacy.read_only_tree", "Read-Only (Public Tree)")}</span>
              </div>
            )}

            <button
              type="button"
              className={`px-4 py-2.5 rounded-lg border ${border} hover:bg-stone-500/10 inline-flex items-center gap-2 text-xs font-semibold transition`}
              onClick={() => {
                if (peopleDirtyRef.current || (people.length && !selectedTree)) {
                  setSaveError(locale === "fr" ? "Enregistrez vos modifications avant de recharger." : locale === "ar" ? "\u0627\u062d\u0641\u0638 \u0627\u0644\u062a\u063a\u064a\u064a\u0631\u0627\u062a" : "Save your changes before refreshing.");
                  return;
                }
                void refreshLists({ notify: true }).then(lists => {
                  if (!lists || !selectedTree || peopleDirtyRef.current ||
                      String(activeTreeIdRef.current) !== String(selectedTree.id)) return;
                  const rows = selectedScope === "public" ? lists.public : lists.mine;
                  const fresh = rows.find(row => String(row.id) === String(selectedTree.id));
                  if (fresh) void openTree(fresh, selectedScope);
                  else clearCanvas();
                });
              }}
              disabled={loadingTrees || saving || autoSaving || loadingGedcom}
            >
              <RefreshCcw className={`w-4 h-4 text-[var(--gold)] ${loadingTrees || loadingGedcom ? "animate-spin" : ""}`} />
              {t("legacy.refresh", "Refresh")}
            </button>
          </div>
        </div>

        {treesError || gedcomError ? (
          <div className={`mt-4 rounded-lg border ${border} ${card} p-4 heritage-panel`}>
            {treesError ? (
              <div className="text-red-500 font-semibold">{treesError}</div>
            ) : null}
            {gedcomError ? (
              <div className="text-red-500 font-semibold">{gedcomError}</div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* FULL WIDTH TREE BUILDER CANVAS */}
      <div className={`rounded-2xl border ${border} ${card} p-5 shadow-xl heritage-panel relative w-full`}>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[var(--gold)]/25 pb-3">
          <div>
            <div className={`text-xl font-bold font-cinzel flex items-center gap-2 ${isDark ? "text-[var(--gold)]" : "text-[#0c4a6e]"}`}>
              <span>{selectedTree ? selectedTree.title : t("legacy.canvas", "Family Tree Canvas")}</span>
              {selectedTree && (
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  canUpdateSelected ? "border-[var(--gold)]/30 bg-[var(--gold)]/10 text-[var(--gold)]" : "border-amber-500/30 bg-amber-500/10 text-amber-500"
                }`}>
                  {canUpdateSelected ? t("legacy.my_tree_badge", "Your Tree") : t("legacy.read_only_badge", "Read-Only Public Tree")}
                </span>
              )}
            </div>
            <div className={`text-xs opacity-70 mt-0.5 ${inputText}`}>
              {selectedTree
                ? (selectedTree.description || t("legacy.active_tree", "Currently active tree.")) + (canUpdateSelected ? "" : ` (${t("read_only_mode_notice", "You are viewing another user's public tree - read-only mode")})`)
                : t("legacy.canvas_hint", "Click 'See My Trees' to load a tree or '+ Add Tree' to create one.")}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearCanvas}
              className="interactive-btn btn-neu px-3.5 py-1.5 text-xs inline-flex items-center gap-1.5 border border-stone-400/40 bg-stone-500/10 text-stone-600 dark:text-stone-300 hover:bg-stone-500/20 font-bold transition rounded-lg shadow-xs"
              title={t("legacy.clear_canvas_hint", "Vider le canevas sans toucher à la base de données")}
            >
              <RotateCcw className="w-3.5 h-3.5 text-stone-400" />
              <span>{t("legacy.clear_canvas", "Vider le canevas")}</span>
            </button>
          </div>
        </div>

        <ErrorBoundary
          fallback={
            <div className={`rounded-lg border ${border} ${metaPanel} p-4`}>
              <div className="font-semibold text-red-500">
                {t("legacy.tree_builder_error", "Tree builder failed to load.")}
              </div>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className={`mt-3 inline-flex items-center rounded-md border ${border} px-3 py-1 text-xs font-semibold uppercase tracking-wide`}
              >
                {t("legacy.retry", "Retry")}
              </button>
            </div>
          }
        >
          <TreesBuilder
            people={people}
            setPeople={handleCanvasPeopleChange}
            onFileImported={handleToolbarFileImported}
            dataFormat={
              selectedTree?.data_format === "gedcomx"
                ? "gedcomx"
                : selectedTree?.data_format === "gedcom7"
                  ? "gedcom7"
                  : "gedcom"
            }
            onAutoSave={scheduleAutoSave}
            readOnly={builderReadOnly || loadingGedcom || saving}
          />
        </ErrorBoundary>
      </div>

      {/* DRAWER 1: TREES LIST SIDEBAR (Triggered by "See My Trees") */}
      {treesListDrawerOpen ? createPortal(
        <div
          dir={isRtl ? "rtl" : "ltr"}
          className="fixed inset-0 z-[2200] flex justify-end bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 text-start"
          onClick={() => setTreesListDrawerOpen(false)}
        >
          <div
            className={`w-full sm:w-[460px] h-full max-h-screen flex flex-col ${card} ${inputText} border-s ${border} shadow-2xl animate-in slide-in-from-right duration-300 overflow-hidden`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* HEADER */}
            <div className={`flex shrink-0 items-center justify-between border-b ${border} px-6 py-4 ${isDark ? "bg-[#071827]" : "bg-[#f8f5ef]"}`}>
              <div className="flex items-center gap-2">
                <FolderGit2 className="w-5 h-5 text-[var(--gold)]" />
                <h3 className="font-cinzel font-bold text-lg text-[var(--primary)] dark:text-[var(--gold)]">
                  {t("legacy.see_my_trees", "See My Trees")}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setTreesListDrawerOpen(false)}
                title={t("common.close", "Fermer")}
                aria-label={t("common.close", "Fermer")}
                className="p-1.5 rounded-lg text-stone-400 hover:bg-stone-500/10 hover:text-red-500 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* BODY */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
              {/* TABS: MY TREES vs PUBLIC TREES */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  className={`py-2.5 px-3 rounded-lg border text-xs font-bold transition ${
                    tab === "my"
                      ? "bg-[var(--primary)] text-white border-[var(--gold)] shadow-md"
                      : `${border} ${hoverRow} opacity-80`
                  }`}
                  onClick={() => setTab("my")}
                >
                  {t("legacy.my_trees", "My Trees")} ({myTrees.length})
                </button>

                <button
                  type="button"
                  className={`py-2.5 px-3 rounded-lg border text-xs font-bold transition ${
                    tab === "public"
                      ? "bg-[var(--primary)] text-white border-[var(--gold)] shadow-md"
                      : `${border} ${hoverRow} opacity-80`
                  }`}
                  onClick={() => setTab("public")}
                >
                  {t("legacy.public_trees", "Public Trees")} ({publicTrees.length})
                </button>
              </div>

              {/* SEARCH FILTER */}
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute ltr:left-3 rtl:right-3 top-1/2 -translate-y-1/2 opacity-50" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  className={`w-full ltr:pl-8 rtl:pr-8 px-3 py-2 text-xs rounded-lg border ${border} ${inputBg} ${inputText}`}
                  placeholder={t("legacy.search_trees", "Search trees...")}
                />
              </div>

              {/* TREES LIST */}
              {loadingTrees ? (
                <div className="py-8 text-center text-xs opacity-70">
                  {t("legacy.loading", "Loading trees...")}
                </div>
              ) : filteredTrees.length === 0 ? (
                <div className="py-8 text-center text-xs opacity-70">
                  {t("legacy.no_trees_found", "No trees found.")}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredTrees.map((tree) => {
                    const active = selectedTree?.id === tree.id;
                    const canDownload = Number.isFinite(Number(tree.id)) && tree.hasGedcom;

                    const isTreeOwned = tab === "my" || isAdmin || (user?.id && (String(tree.owner_id || tree.userId || tree.user_id) === String(user.id)));

                    return (
                      <div
                        key={tree.id}
                        onClick={() => {
                          void openTree(tree);
                          setTreesListDrawerOpen(false);
                        }}
                        className={`p-4 rounded-xl border ${border} ${card} shadow-sm hover:border-[var(--gold)]/50 transition-all cursor-pointer ${
                          active ? "ring-2 ring-[#0d9488] bg-[var(--gold)]/10" : hoverRow
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div className="min-w-0">
                            <h4 className="font-bold text-sm truncate text-[var(--primary)] dark:text-[var(--gold)]">
                              {tree.title}
                            </h4>
                            <p className="text-[11px] opacity-70">
                              {tree.owner || t("legacy.unknown", "Unknown")}
                            </p>
                          </div>
                          <div className="flex flex-col items-end gap-1">
                            <span className="text-[9px] font-bold px-2 py-0.5 rounded-full border border-[var(--gold)]/30 bg-[var(--gold)]/10 text-[var(--gold)]">
                              {tree.isPublic ? t("legacy.public", "Public") : t("legacy.private", "Private")}
                            </span>
                            {!isTreeOwned && (
                              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-500 border border-amber-500/20">
                                {t("read_only", "Read-Only")}
                              </span>
                            )}
                          </div>
                        </div>

                        {tree.description && (
                          <p className="text-xs opacity-75 line-clamp-2 mb-2">
                            {tree.description}
                          </p>
                        )}

                        <div className="flex items-center justify-between pt-2.5 border-t border-[var(--gold)]/15 text-[11px]">
                          <span className="opacity-70">
                            {tree.hasGedcom ? t("legacy.has_file", "GEDCOM Available") : t("legacy.no_file", "No File")}
                          </span>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void openTree(tree);
                                setTreesListDrawerOpen(false);
                              }}
                              className="px-3 py-1 rounded bg-[#0d9488]/15 hover:bg-[#0d9488]/25 text-[var(--gold)] font-bold text-[11px] transition inline-flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              {t("legacy.view_tree", "Select & View")}
                            </button>

                            {canDownload && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void downloadTreeFile(tree, tab);
                                }}
                                className="px-2 py-1 rounded bg-stone-500/15 hover:bg-stone-500/25 text-stone-300 font-semibold transition"
                                title={t("legacy.download", "Download")}
                                aria-label={t("legacy.download", "Download")}
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}

                            {isTreeOwned && (
                              <button
                                type="button"
                                onClick={(e) => void deleteTreeDirect(tree, e)}
                                className="px-2.5 py-1 rounded bg-red-500/15 hover:bg-red-500/25 text-red-500 font-bold text-[11px] transition inline-flex items-center gap-1 border border-red-500/20"
                                title={t("legacy.delete_tree_permanently", "Supprimer définitivement cet arbre")}
                              >
                                <Trash2 className="w-3.5 h-3.5 text-red-500" />
                                <span>{t("legacy.delete", "Supprimer")}</span>
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>,
        document.body
      ) : null}

      {/* DRAWER 2: TREE FORM SIDEBAR (Triggered by "+ Add Tree" or "Edit Tree") */}
      {treeFormDrawerOpen ? createPortal(
        <div
          dir={isRtl ? "rtl" : "ltr"}
          className="fixed inset-0 z-[2200] flex justify-end bg-black/60 backdrop-blur-xs animate-in fade-in duration-200 text-start"
          onClick={() => setTreeFormDrawerOpen(false)}
        >
          <div
            className={`w-full sm:w-[460px] h-full max-h-screen flex flex-col ${card} ${inputText} border-s ${border} shadow-2xl animate-in slide-in-from-right duration-300 overflow-hidden`}
            onClick={(e) => e.stopPropagation()}
          >
            {/* DRAWER HEADER WITH MODE SWITCHER */}
            <div className={`p-5 border-b ${border} flex flex-col gap-3 bg-[var(--gold)]/10`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-[var(--primary)] dark:text-[var(--gold)] font-bold">
                  {selectedTree ? <FileEdit className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                  <span className="text-sm">
                    {canUpdateSelected && selectedTree
                      ? `${t("legacy.edit_tree", "Edit Tree")}: ${selectedTree.title || "#" + selectedTree.id}`
                      : t("legacy.create_tree", "Create New Family Tree")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setTreeFormDrawerOpen(false)}
                  title={t("common.close", "Fermer")}
                  aria-label={t("common.close", "Fermer")}
                  className="p-1.5 rounded-lg text-stone-400 hover:bg-stone-500/10 hover:text-red-500 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* TABS: FORMULAIRE vs CODE GEDCOM DIRECT */}
              <div className="flex items-center p-1 rounded-lg bg-black/10 dark:bg-white/5 border border-[var(--gold)]/25 text-xs">
                <button
                  type="button"
                  onClick={() => setDrawerMode("form")}
                  className={`flex-1 py-1.5 px-3 rounded-md font-bold transition-all text-center ${
                    drawerMode === "form"
                      ? "bg-[var(--primary)] text-white shadow-sm"
                      : "text-stone-500 hover:text-[var(--gold)]"
                  }`}
                >
                  {t("legacy.form_mode", "1. Formulaire")}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setDrawerMode("code");
                    if (people.length > 0) {
                      setGedcomCodeDraft(buildGedcom(people, locale, t));
                    }
                  }}
                  className={`flex-1 py-1.5 px-3 rounded-md font-bold transition-all text-center ${
                    drawerMode === "code"
                      ? "bg-[var(--primary)] text-white shadow-sm"
                      : "text-stone-500 hover:text-[var(--gold)]"
                  }`}
                >
                  {t("legacy.code_mode", "2. Code GEDCOM Direct")}
                </button>
              </div>
            </div>

            {/* BODY */}
            <div className="flex-1 overflow-y-auto p-6 space-y-5 custom-scrollbar">
              {/* IF SELECTED TREE IS NOT OWNED, SHOW READ ONLY WARNING */}
              {selectedTree && !canUpdateSelected ? (
                <div className="p-4 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 text-xs font-semibold space-y-2">
                  <div className="flex items-center gap-2 font-bold text-sm">
                    <Lock className="w-4 h-4" />
                    <span>{t("legacy.cannot_edit_others_title", "Read-Only Public Tree")}</span>
                  </div>
                  <p>
                    {t("legacy.cannot_edit_others_desc", "This tree belongs to another user. You can view its family connections on the canvas, but you cannot edit or save changes to it.")}
                  </p>
                  <button
                    type="button"
                    onClick={openNewTreeForm}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-[var(--primary)] text-white text-xs font-bold hover:bg-[var(--primary)]/90 transition"
                  >
                    + {t("legacy.create_your_own_tree", "Create Your Own Tree")}
                  </button>
                </div>
              ) : drawerMode === "code" ? (
                /* DIRECT GEDCOM CODE EDITOR TAB */
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold text-[var(--primary)] dark:text-[var(--gold)]">
                      {t("legacy.gedcom_code_editor", "Éditeur de Code GEDCOM (5.5.1 / 7.0 / GEDCOM X)")}
                    </span>
                    <span className="text-[11px] opacity-75">
                      {people.length} {t("legacy.individuals_count", "individus synchronisés")}
                    </span>
                  </div>
                  <textarea
                    value={gedcomCodeDraft}
                    onChange={(e) => {
                      const code = e.target.value;
                      setGedcomCodeDraft(code);
                      if (code.trim().length > 10) {
                        try {
                          const isX = code.trim().startsWith("{") || code.trim().startsWith("<?xml") || code.includes("<gedcomx");
                          const parsed = isX ? parseGedcomX(code) : parseGedcom(code);
                          if (Array.isArray(parsed) && parsed.length > 0) {
                            setPeople(parsed);
                            if (isX && saveFormat === "gedcom") setSaveFormat("gedcomx_json");
                            scheduleAutoSave(parsed);
                          }
                        } catch (err) {}
                      }
                    }}
                    placeholder={`0 HEAD\n1 SOUR RootsTunisia\n1 GEDC\n2 VERS 5.5.1\n0 @I1@ INDI\n1 NAME Prénom /Nom/\n1 SEX M\n1 BIRT\n2 DATE 1950\n0 TRLR\n\n// OU FORMAT GEDCOM X (JSON / XML):\n{\n  "persons": [{ "id": "p1", "names": [{ "nameForms": [{ "fullText": "Ali Ben Salah" }] }] }]\n}`}
                    rows={16}
                    dir="ltr"
                    className={`w-full p-4 font-mono text-[11px] leading-relaxed rounded-xl border ${border} ${inputBg} ${inputText} focus:ring-2 focus:ring-[var(--gold)]/40 resize-none shadow-inner text-left`}
                  />

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        try {
                          const isX = gedcomCodeDraft.trim().startsWith("{") || gedcomCodeDraft.trim().startsWith("<?xml") || gedcomCodeDraft.includes("<gedcomx");
                          const parsed = isX ? parseGedcomX(gedcomCodeDraft) : parseGedcom(gedcomCodeDraft);
                          if (Array.isArray(parsed) && parsed.length > 0) {
                            setPeople(parsed);
                            if (isX && saveFormat === "gedcom") setSaveFormat("gedcomx_json");

                            // Only auto-save if an existing database tree is being edited; NEVER auto-create a phantom tree
                            if (activeTreeIdRef.current || (canUpdateSelected && selectedTree?.id)) {
                              void saveCurrentAsTree();
                            }
                            setSaveSuccess(t("legacy.gedcom_synced", "GEDCOM / GEDCOM X code parsed and synchronized with canvas!"));
                          } else {
                            setSaveError(t("no_valid_gedcom_records", "No valid individual records found in the provided GEDCOM text."));
                          }
                        } catch (err) {
                          setSaveError(t("invalid_gedcom_syntax", "Invalid GEDCOM / GEDCOM X syntax."));
                        }
                      }}
                      className="interactive-btn btn-neu btn-neu--primary px-4 py-2.5 text-xs font-bold flex-1 inline-flex items-center justify-center gap-2 shadow-md cursor-pointer"
                    >
                      <Save className="w-4 h-4" />
                      <span>{t("legacy.apply_and_sync", "Appliquer au canevas & Enregistrer")}</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* FORM MODE TAB */
                <>
                  {/* GEDCOM FILE IMPORT ZONE */}
                  <div className="p-3.5 rounded-xl border border-dashed border-[var(--gold)]/40 bg-[var(--gold)]/5 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[var(--primary)] dark:text-[var(--gold)] flex items-center gap-1.5">
                        <FileCode className="w-4 h-4 text-[var(--gold)]" />
                        {t("legacy.gedcom_file_upload_label", "Fichier GEDCOM (.ged, .gedcom, .gedx, .json)")}
                      </span>
                      {people.length > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[var(--gold)]/20 text-[var(--primary)] dark:text-[var(--gold)]">
                          {people.length} {t("legacy.individuals_detected", "individus")}
                        </span>
                      )}
                    </div>

                    <p className="text-xs opacity-80">
                      {locale === "fr"
                        ? "Fichier facultatif. Saisissez vous-même le titre de l'arbre ; vous pouvez joindre un fichier GEDCOM maintenant ou l'ajouter plus tard."
                        : locale === "ar"
                        ? "\u0645\u0644\u0641 GEDCOM \u0627\u062e\u062a\u064a\u0627\u0631\u064a. \u0623\u062f\u062e\u0644 \u0639\u0646\u0648\u0627\u0646 \u0627\u0644\u0634\u062c\u0631\u0629 \u0628\u0646\u0641\u0633\u0643\u060c \u0648\u064a\u0645\u0643\u0646\u0643 \u0631\u0641\u0639 \u0627\u0644\u0645\u0644\u0641 \u0627\u0644\u0622\u0646 \u0623\u0648 \u0625\u0636\u0627\u0641\u062a\u0647 \u0644\u0627\u062d\u0642\u0627\u064b."
                        : locale === "it"
                        ? "File facoltativo. Inserisci manualmente il titolo dell'albero; puoi caricare un file ora o aggiungerlo in seguito."
                        : locale === "es"
                        ? "Archivo opcional. Ingrese manualmente el título del árbol; puede subir un archivo ahora o adjuntarlo más tarde."
                        : locale === "he"
                        ? "\u05e7\u05d5\u05d1\u05e5 GEDCOM \u05d0\u05d5\u05e4\u05e6\u05d9\u05d5\u05e0\u05dc\u05d9. \u05d4\u05d6\u05df \u05d0\u05ea \u05e9\u05dd \u05d4\u05e2\u06e5 \u05d1\u05e2\u05e6\u05de\u05da; \u05e0\u05d9\u05ea\u05df \u05dc\u05e6\u05e8\u05e3 \u05e7\u05d5\u05d1\u05e5 \u05db\u05e2\u05ea \u05d0\u05d5 \u05de\u05d0\u05d5\u05d7\u05e8 \u05d9\u05d5\u05ea\u05e8."
                        : "Optional file. Enter the tree title manually; you can upload a GEDCOM file now or attach one later."}
                    </p>
                    <input
                      ref={drawerFileInputRef}
                      type="file"
                      accept=".ged,.gedcom,.gedx,.xml,.json"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleUploadedGedcomFile(f);
                        e.target.value = "";
                      }}
                    />

                    {uploadedFileName ? (
                      <div className="flex items-center justify-between p-2.5 rounded-lg bg-white/80 dark:bg-stone-900/80 border border-[var(--gold)]/40 shadow-sm">
                        <div className="flex items-center gap-2 truncate">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
                          <span className="text-xs font-semibold truncate text-stone-800 dark:text-stone-200">
                            {uploadedFileName}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 ms-2">
                          <button
                            type="button"
                            onClick={() => drawerFileInputRef.current?.click()}
                            className="text-[11px] font-bold text-[var(--primary)] dark:text-[var(--gold)] hover:underline cursor-pointer"
                          >
                            {t("legacy.change_file", "Changer")}
                          </button>
                          <button
                            type="button"
                            onClick={detachUploadedGedcomFile}
                            className="text-[11px] font-bold text-red-500 hover:underline cursor-pointer"
                            title={t("legacy.remove_file", "Retirer")}
                          >
                            {t("legacy.remove_file", "Retirer")}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        onClick={() => drawerFileInputRef.current?.click()}
                        onDragOver={(e) => { e.preventDefault(); e.stopPropagation(); }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const f = e.dataTransfer.files?.[0];
                          if (f) void handleUploadedGedcomFile(f);
                        }}
                        className="cursor-pointer flex flex-col items-center justify-center p-3.5 border border-dashed border-stone-300 dark:border-stone-700 hover:border-[var(--gold)] rounded-lg transition-all text-center hover:bg-[var(--gold)]/10"
                      >
                        <Upload className="w-5 h-5 text-[var(--gold)] mb-1 opacity-80" />
                        <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                          {t("legacy.click_or_drag_gedcom", "Cliquez ou glissez-déposez votre fichier GEDCOM ici")}
                        </span>
                        <span className="text-[10px] text-stone-400 mt-0.5">
                          {t("legacy.gedcom_upload_formats_hint", ".ged (5.5.1 / 7.0), .gedx, .xml, .json (max 50 Mo)")}
                        </span>
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--primary)] dark:text-[var(--gold)] mb-1">
                      {t("legacy.tree_title", "Tree title")} <span className="text-red-500">*</span>
                    </label>
                    <input
                      value={treeForm.title}
                      onChange={(e) => {
                        autoFilledFieldsRef.current.title = false;
                        setTreeForm((s) => ({ ...s, title: e.target.value }));
                      }}
                      placeholder={t("legacy.tree_title_placeholder", "e.g. Famille Ben Mohamed")}
                      className={`w-full px-4 py-2.5 text-xs rounded-lg border ${border} ${inputBg} ${inputText} focus:ring-2 focus:ring-[var(--gold)]/40`}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--primary)] dark:text-[var(--gold)] mb-1">
                        {t("legacy.custom_category", "Category")}
                      </label>
                      <input
                        value={treeForm.category}
                        onChange={(e) => setTreeForm((s) => ({ ...s, category: e.target.value }))}
                        placeholder={t("placeholder_tree_category", "e.g. Royal / Family")}
                        className={`w-full px-3.5 py-2.5 text-xs rounded-lg border ${border} ${inputBg} ${inputText}`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--primary)] dark:text-[var(--gold)] mb-1">
                        {t("legacy.save_file_as", "Save Format")}
                      </label>
                      <select
                        value={saveFormat}
                        onChange={(e) => setSaveFormat(e.target.value)}
                        className={`w-full px-3.5 py-2.5 text-xs rounded-lg border ${border} ${inputBg} ${inputText}`}
                      >
                        <option value="gedcom">{t("legacy.gedcom_format_551", "GEDCOM 5.5.1")}</option>
                        <option value="gedcom7">{t("legacy.format_gedcom7", "GEDCOM 7.0")}</option>
                        <option value="gedcomx_json">{t("legacy.gedcomx_format_json", "GEDCOM X (JSON)")}</option>
                        <option value="gedcomx_xml">{t("legacy.gedcomx_format_xml", "GEDCOM X (XML)")}</option>
                        <option value="gedcomx_gedx">{t("legacy.gedcomx_format_gedx", "GEDCOM X (.gedx)")}</option>
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[var(--primary)] dark:text-[var(--gold)] mb-1">
                      {t("legacy.description", "Description")}
                    </label>
                    <textarea
                      value={treeForm.description}
                      onChange={(e) => setTreeForm((s) => ({ ...s, description: e.target.value }))}
                      placeholder={t("legacy.tree_description_placeholder", "Description (optional)")}
                      rows={3}
                      className={`w-full px-4 py-2.5 text-xs rounded-lg border ${border} ${inputBg} ${inputText} resize-none`}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[var(--primary)] dark:text-[var(--gold)] mb-1">
                        {t("legacy.archive_source", "Archive Source")}
                      </label>
                      <input
                        value={treeForm.archiveSource}
                        onChange={(e) => setTreeForm((s) => ({ ...s, archiveSource: e.target.value }))}
                        placeholder={t("archive_source", "Archives...")}
                        className={`w-full px-3.5 py-2.5 text-xs rounded-lg border ${border} ${inputBg} ${inputText} rtl:text-end`}
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[var(--primary)] dark:text-[var(--gold)] mb-1">
                        {t("legacy.document_code", "Document Code")}
                      </label>
                      <input
                        value={treeForm.documentCode}
                        onChange={(e) => setTreeForm((s) => ({ ...s, documentCode: e.target.value }))}
                        placeholder={t("placeholder_doc_code", "DOC-12345")}
                        className={`w-full px-3.5 py-2.5 text-xs rounded-lg border ${border} ${inputBg} ${inputText} rtl:text-end`}
                      />
                    </div>
                  </div>

                  <label className="flex items-center gap-3 p-3 rounded-lg border border-[var(--gold)]/30 bg-[var(--gold)]/5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={treeForm.isPublic}
                      onChange={(e) => setTreeForm((s) => ({ ...s, isPublic: e.target.checked }))}
                      className="h-4 w-4 rounded accent-[var(--primary)]"
                    />
                    <span className="text-xs font-bold">
                      {treeForm.isPublic ? t("legacy.public", "Public Tree") : t("legacy.private", "Private Tree")}
                    </span>
                  </label>

                  <label className="flex items-start gap-3 p-3.5 rounded-lg border border-[var(--gold)]/40 bg-[var(--gold)]/10 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={treeForm.saveToDb}
                      onChange={(e) => setTreeForm((s) => ({ ...s, saveToDb: e.target.checked }))}
                      className="mt-0.5 h-4 w-4 rounded accent-[var(--primary)]"
                    />
                    <div className="text-xs">
                      <span className="font-bold">{t("legacy.save_to_db_label", "Save this tree to the database")} *</span>
                      <span className="block opacity-75 mt-0.5">
                        {t("legacy.save_to_db_hint", "Stores the tree structure and data safely in the database.")}
                      </span>
                    </div>
                  </label>

                  {/* FOOTER ACTIONS */}
                  <div className="flex flex-wrap items-center gap-2 pt-4 border-t border-[var(--gold)]/25">
                    <button
                      type="button"
                      onClick={() => void saveCurrentAsTree()}
                      disabled={saving || autoSaving || saveInProgressRef.current || loadingGedcom || deletingTree || !treeForm.saveToDb}
                      className="interactive-btn btn-neu btn-neu--primary px-5 py-2.5 text-xs font-bold flex-1 inline-flex items-center justify-center gap-2 shadow-md"
                    >
                      <Save className="w-4 h-4" />
                      {saving
                        ? t("legacy.saving", "Saving...")
                        : canUpdateSelected
                          ? t("legacy.update_tree", "Update Tree")
                          : t("legacy.save_tree", "Save Tree")}
                    </button>

                    <button
                      type="button"
                      onClick={clearCanvas}
                      disabled={saving || loadingGedcom}
                      className="interactive-btn btn-neu px-3.5 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 opacity-80 hover:opacity-100"
                      title={t("legacy.reset_form_hint", "Réinitialiser le formulaire sans supprimer l'arbre de la base de données")}
                    >
                      <RotateCcw className="w-4 h-4 text-stone-400" />
                      {t("legacy.reset", "Réinitialiser")}
                    </button>

                    {canUpdateSelected && selectedTree ? (
                      <button
                        type="button"
                        onClick={() => void deleteTree()}
                        disabled={saving || deletingTree}
                        className="interactive-btn btn-neu px-4 py-2.5 text-xs font-bold text-red-500 border border-red-500/40 hover:bg-red-500/10 inline-flex items-center gap-1.5"
                        title={t("legacy.delete_tree_permanently", "Supprimer définitivement cet arbre de la base de données")}
                      >
                        <Trash2 className="w-4 h-4 text-red-500" />
                        {deletingTree ? t("legacy.deleting", "Suppression...") : t("legacy.delete_tree_permanently", "Supprimer l'arbre")}
                      </button>
                    ) : null}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>,
        document.body
      ) : null}

    </div>
  );
}
