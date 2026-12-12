import React, { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  FileArchive,
  FolderPlus,
  Layers,
  PackageX,
  Plus,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { ImageUploadField } from '../../components/ImageUploadField';
import { SafeImage } from '../../components/SafeImage';
import { useToast } from '../../components/Toast';
import { formatCmsSaveError, saveAdminCmsState } from '../../services/cmsService';
import type {
  AllowedFileExtension,
  Category,
  ManagedFile,
  ServiceCategoryCard,
  Tool,
} from '../../types';
import { isValidHttpUrl, slugify } from '../../utils/validation';

interface ToolFormState {
  id?: string;
  name: string;
  slug: string;
  shortDescription: string;
  description: string;
  featuresText: string;
  installInstructions: string;
  categoryId: string;
  version: string;
  releaseDate: string;
  fileSize: string;
  fileFormat: string;
  thumbnailUrl: string;
  downloadFileId: string;
  downloadUrl: string;
  downloadLink: string;
  videoLink: string;
  sourceCodeUrl: string;
  detailsLink: string;
  buttonText: string;
  badgeText: string;
  sortOrder: number;
  isPublished: boolean;
  inStock: boolean;
}

const EMPTY_TOOL: ToolFormState = {
  name: '',
  slug: '',
  shortDescription: '',
  description: '',
  featuresText: '',
  installInstructions: '',
  categoryId: '',
  version: '',
  releaseDate: '',
  fileSize: '',
  fileFormat: '',
  thumbnailUrl: '',
  downloadFileId: '',
  downloadUrl: '',
  downloadLink: '',
  videoLink: '',
  sourceCodeUrl: '',
  detailsLink: '',
  buttonText: '',
  badgeText: '',
  sortOrder: 1,
  isPublished: true,
  inStock: true,
};

interface ServiceCatFormState {
  id?: string;
  title: string;
  slug: string;
  subtitle: string;
  categoryLabel: string;
  fromPriceText: string;
  badgeText: string;
  imageUrl: string;
  buttonText: string;
  detailsLink: string;
  kind: 'topup' | 'glory' | 'custom';
  accent: 'green' | 'blue';
  sortOrder: number;
  isPublished: boolean;
  inStock: boolean;
}

const EMPTY_SVC_CAT: ServiceCatFormState = {
  title: '',
  slug: '',
  subtitle: '',
  categoryLabel: 'Service',
  fromPriceText: '',
  badgeText: '',
  imageUrl: '',
  buttonText: 'View Packages',
  detailsLink: '',
  kind: 'custom',
  accent: 'green',
  sortOrder: 1,
  isPublished: true,
  inStock: true,
};

export function CardsAndToolsModule({
  tools,
  categories,
  files,
  serviceCategories,
  onRefresh,
}: {
  tools: Tool[];
  categories: Category[];
  files: ManagedFile[];
  serviceCategories: ServiceCategoryCard[];
  onRefresh: () => Promise<void>;
}) {
  const { notify } = useToast();
  const [subTab, setSubTab] = useState<'tools' | 'serviceCats' | 'catFiles'>('tools');

  // Tool filters & modals
  const [search, setSearch] = useState('');
  const [toolFilter, setToolFilter] = useState<'ALL' | 'PUBLISHED' | 'DRAFT' | 'OUT_OF_STOCK'>('ALL');
  const [toolModalOpen, setToolModalOpen] = useState(false);
  const [toolForm, setToolForm] = useState<ToolFormState>(EMPTY_TOOL);
  const [downloadLinkError, setDownloadLinkError] = useState<string | null>(null);
  const [videoLinkError, setVideoLinkError] = useState<string | null>(null);
  const [inlineNewCat, setInlineNewCat] = useState('');
  const [deleteToolTarget, setDeleteToolTarget] = useState<Tool | null>(null);

  // Service category modals
  const [svcModalOpen, setSvcModalOpen] = useState(false);
  const [svcForm, setSvcForm] = useState<ServiceCatFormState>(EMPTY_SVC_CAT);
  const [deleteSvcTarget, setDeleteSvcTarget] = useState<ServiceCategoryCard | null>(null);

  // Category & File forms
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [deleteCatTarget, setDeleteCatTarget] = useState<Category | null>(null);

  const [fileName, setFileName] = useState('');
  const [fileExt, setFileExt] = useState<AllowedFileExtension>('py');
  const [fileVersion, setFileVersion] = useState('');
  const [fileMode, setFileMode] = useState<'inline_text' | 'external_url'>('inline_text');
  const [fileUrl, setFileUrl] = useState('');
  const [fileContent, setFileContent] = useState('');
  const [deleteFileTarget, setDeleteFileTarget] = useState<ManagedFile | null>(null);

  const [saving, setSaving] = useState(false);

  const sortedTools = useMemo(
    () => [...tools].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [tools]
  );

  const filteredTools = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedTools.filter((t) => {
      const published = t.status === 'PUBLIC' && t.isPublished;
      if (toolFilter === 'PUBLISHED' && !published) return false;
      if (toolFilter === 'DRAFT' && published) return false;
      if (toolFilter === 'OUT_OF_STOCK' && t.inStock !== false) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.categoryName.toLowerCase().includes(q) ||
        t.shortDescription.toLowerCase().includes(q)
      );
    });
  }, [sortedTools, search, toolFilter]);

  const sortedSvcCats = useMemo(
    () => [...serviceCategories].sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [serviceCategories]
  );

  function openCreateTool() {
    setInlineNewCat('');
    setDownloadLinkError(null);
    setVideoLinkError(null);
    setToolForm({
      ...EMPTY_TOOL,
      sortOrder: sortedTools.length + 1,
    });
    setToolModalOpen(true);
  }

  function openEditTool(tool: Tool) {
    setInlineNewCat('');
    setDownloadLinkError(null);
    setVideoLinkError(null);
    setToolForm({
      id: tool.id,
      name: tool.name,
      slug: tool.slug,
      shortDescription: tool.shortDescription || '',
      description: tool.description || '',
      featuresText: (tool.features || []).join('\n'),
      installInstructions: tool.installInstructions || '',
      categoryId: tool.categoryId || '',
      version: tool.version || '',
      releaseDate: tool.releaseDate || '',
      fileSize: tool.fileSize || '',
      fileFormat: tool.fileFormat || '',
      thumbnailUrl: tool.thumbnailUrl || '',
      downloadFileId: tool.downloadFileId || '',
      downloadUrl: tool.downloadUrl || '',
      downloadLink: tool.downloadLink || '',
      videoLink: tool.videoLink || '',
      sourceCodeUrl: tool.sourceCodeUrl || '',
      detailsLink: tool.detailsLink || '',
      buttonText: tool.buttonText || '',
      badgeText: tool.badgeText || '',
      sortOrder: tool.sortOrder ?? 1,
      isPublished: tool.status === 'PUBLIC' && tool.isPublished,
      inStock: tool.inStock !== false,
    });
    setToolModalOpen(true);
  }

  async function handleSaveTool(e: React.FormEvent) {
    e.preventDefault();
    if (!toolForm.name.trim()) {
      notify('Title required', 'error', 'Please enter a card title.');
      return;
    }

    const trimmedDownloadLink = toolForm.downloadLink.trim();
    if (trimmedDownloadLink && !isValidHttpUrl(trimmedDownloadLink)) {
      const msg = 'সঠিক URL দিন — লিঙ্ক অবশ্যই http:// বা https:// দিয়ে শুরু হতে হবে।';
      setDownloadLinkError(msg);
      notify('Invalid Download Link', 'error', 'Download Link must start with http:// or https://');
      return;
    }
    setDownloadLinkError(null);

    const trimmedVideoLink = toolForm.videoLink.trim();
    if (trimmedVideoLink && !isValidHttpUrl(trimmedVideoLink)) {
      const msg = 'সঠিক URL দিন — ভিডিও লিঙ্ক অবশ্যই http:// বা https:// দিয়ে শুরু হতে হবে।';
      setVideoLinkError(msg);
      notify('Invalid Video Link', 'error', 'Video Link must start with http:// or https://');
      return;
    }
    setVideoLinkError(null);
    setSaving(true);
    try {
      let nextCategories = [...categories];
      let catId = toolForm.categoryId;
      let catNameResolved = catId ? categories.find((c) => c.id === catId)?.name || '' : '';

      if (inlineNewCat.trim()) {
        const cleanName = inlineNewCat.trim();
        const newCat: Category = {
          id: `cat-${slugify(cleanName)}-${Date.now().toString().slice(-4)}`,
          name: cleanName,
          slug: slugify(cleanName),
          sortOrder: nextCategories.length + 1,
        };
        nextCategories = [...nextCategories, newCat];
        catId = newCat.id;
        catNameResolved = newCat.name;
      }

      const baseId = `tool-${slugify(toolForm.name)}`;
      const uniqueNewId = sortedTools.some((t) => t.id === baseId)
        ? `${baseId}-${Date.now().toString().slice(-4)}`
        : baseId;
      const id = toolForm.id || uniqueNewId;
      const existing = sortedTools.find((t) => t.id === id);
      const record: Tool = {
        id,
        name: toolForm.name.trim(),
        slug: slugify(toolForm.slug || toolForm.name) || id,
        shortDescription: toolForm.shortDescription.trim(),
        description: toolForm.description.trim(),
        features: toolForm.featuresText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        installInstructions: toolForm.installInstructions.trim(),
        categoryId: catId,
        categoryName: catNameResolved,
        version: toolForm.version.trim(),
        releaseDate: toolForm.releaseDate.trim(),
        fileSize: toolForm.fileSize.trim(),
        fileFormat: toolForm.fileFormat.trim(),
        thumbnailUrl: toolForm.thumbnailUrl.trim(),
        downloadFileId: toolForm.downloadFileId || undefined,
        downloadUrl: toolForm.downloadUrl.trim() || undefined,
        downloadLink: trimmedDownloadLink || undefined,
        videoLink: trimmedVideoLink || undefined,
        sourceCodeUrl: toolForm.sourceCodeUrl.trim() || undefined,
        detailsLink: toolForm.detailsLink.trim() || undefined,
        buttonText: toolForm.buttonText.trim() || undefined,
        badgeText: toolForm.badgeText.trim() || undefined,
        sortOrder: Number(toolForm.sortOrder) || 1,
        status: toolForm.isPublished ? 'PUBLIC' : 'DRAFT',
        isPublished: toolForm.isPublished,
        inStock: toolForm.inStock,
        downloadCount: existing?.downloadCount ?? 0,
      };

      const nextTools = toolForm.id
        ? sortedTools.map((t) => (t.id === toolForm.id ? record : t))
        : [...sortedTools, record];

      await saveAdminCmsState({
        categories: nextCategories,
        tools: nextTools,
        activityAction: toolForm.id ? 'Updated tool card' : 'Created tool card',
        activityTarget: record.name,
      });
      await onRefresh();
      setToolModalOpen(false);
      notify(toolForm.id ? 'Tool updated' : 'Tool created', 'success', record.name);
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleDuplicateTool(tool: Tool) {
    try {
      const copy: Tool = {
        ...tool,
        id: `tool-${Date.now()}`,
        name: `${tool.name} (Copy)`,
        slug: `${tool.slug}-copy-${Date.now().toString().slice(-4)}`,
        sortOrder: sortedTools.length + 1,
        status: 'DRAFT',
        isPublished: false,
        downloadCount: 0,
      };
      await saveAdminCmsState({
        tools: [...sortedTools, copy],
        activityAction: 'Duplicated tool card',
        activityTarget: copy.name,
      });
      await onRefresh();
      notify('Tool duplicated as Draft', 'success', copy.name);
    } catch (err) {
      notify('Duplicate failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleToggleToolPublish(tool: Tool) {
    try {
      const nextPublished = !(tool.status === 'PUBLIC' && tool.isPublished);
      const next = sortedTools.map((t) =>
        t.id === tool.id
          ? { ...t, isPublished: nextPublished, status: nextPublished ? ('PUBLIC' as const) : ('DRAFT' as const) }
          : t
      );
      await saveAdminCmsState({
        tools: next,
        activityAction: nextPublished ? 'Published tool' : 'Moved tool to draft',
        activityTarget: tool.name,
      });
      await onRefresh();
      notify(nextPublished ? 'Tool published' : 'Moved to Draft', 'success');
    } catch (err) {
      notify('Update failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleToggleToolStock(tool: Tool) {
    try {
      const nextStock = tool.inStock === false;
      const next = sortedTools.map((t) => (t.id === tool.id ? { ...t, inStock: nextStock } : t));
      await saveAdminCmsState({
        tools: next,
        activityAction: nextStock ? 'Marked tool In Stock' : 'Marked tool Out of Stock',
        activityTarget: tool.name,
      });
      await onRefresh();
      notify(nextStock ? 'Marked Available' : 'Marked Out of Stock', 'success');
    } catch (err) {
      notify('Update failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleMoveTool(index: number, dir: -1 | 1) {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= filteredTools.length) return;
    try {
      const a = filteredTools[index];
      const b = filteredTools[swapIdx];
      const next = sortedTools.map((t) => {
        if (t.id === a.id) return { ...t, sortOrder: b.sortOrder ?? swapIdx + 1 };
        if (t.id === b.id) return { ...t, sortOrder: a.sortOrder ?? index + 1 };
        return t;
      });
      await saveAdminCmsState({ tools: next, activityAction: 'Reordered tools', activityTarget: a.name });
      await onRefresh();
    } catch (err) {
      notify('Reorder failed', 'error', formatCmsSaveError(err));
    }
  }

  async function confirmDeleteTool() {
    if (!deleteToolTarget) return;
    setSaving(true);
    try {
      const next = sortedTools.filter((t) => t.id !== deleteToolTarget.id);
      await saveAdminCmsState({
        tools: next,
        activityAction: 'Deleted tool card',
        activityTarget: deleteToolTarget.name,
      });
      await onRefresh();
      setDeleteToolTarget(null);
      notify('Tool deleted', 'success');
    } catch (err) {
      notify('Delete failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  // Service Category Card handlers
  function openCreateSvcCat() {
    setSvcForm({
      ...EMPTY_SVC_CAT,
      sortOrder: sortedSvcCats.length + 1,
    });
    setSvcModalOpen(true);
  }

  function openEditSvcCat(item: ServiceCategoryCard) {
    setSvcForm({
      id: item.id,
      title: item.title,
      slug: item.slug,
      subtitle: item.subtitle,
      categoryLabel: item.categoryLabel,
      fromPriceText: item.fromPriceText || '',
      badgeText: item.badgeText || '',
      imageUrl: item.imageUrl,
      buttonText: item.buttonText || 'View Packages',
      detailsLink: item.detailsLink || '',
      kind: item.kind,
      accent: item.accent || 'green',
      sortOrder: item.sortOrder ?? 1,
      isPublished: item.isPublished,
      inStock: item.inStock !== false,
    });
    setSvcModalOpen(true);
  }

  async function handleSaveSvcCat(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const slugVal = slugify(svcForm.slug || svcForm.title) || `svc-${Date.now()}`;
      const id = svcForm.id || `svc-${slugVal}`;
      const record: ServiceCategoryCard = {
        id,
        slug: slugVal,
        title: svcForm.title.trim(),
        subtitle: svcForm.subtitle.trim(),
        categoryLabel: svcForm.categoryLabel.trim() || 'Service',
        fromPriceText: svcForm.fromPriceText.trim() || undefined,
        badgeText: svcForm.badgeText.trim() || undefined,
        imageUrl: svcForm.imageUrl.trim(),
        buttonText: svcForm.buttonText.trim() || 'View Packages',
        detailsLink: svcForm.detailsLink.trim() || undefined,
        kind: svcForm.kind,
        accent: svcForm.accent,
        sortOrder: Number(svcForm.sortOrder) || 1,
        isPublished: svcForm.isPublished,
        inStock: svcForm.inStock,
      };
      const next = svcForm.id
        ? sortedSvcCats.map((s) => (s.id === svcForm.id ? record : s))
        : [...sortedSvcCats, record];

      await saveAdminCmsState({
        serviceCategories: next,
        activityAction: svcForm.id ? 'Updated service category' : 'Added service category',
        activityTarget: record.title,
      });
      await onRefresh();
      setSvcModalOpen(false);
      notify(svcForm.id ? 'Service card updated' : 'Service card added', 'success');
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleSvcPublish(item: ServiceCategoryCard) {
    try {
      const next = sortedSvcCats.map((s) =>
        s.id === item.id ? { ...s, isPublished: !s.isPublished } : s
      );
      await saveAdminCmsState({
        serviceCategories: next,
        activityAction: item.isPublished ? 'Set service card Draft' : 'Published service card',
        activityTarget: item.title,
      });
      await onRefresh();
    } catch (err) {
      notify('Update failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleToggleSvcStock(item: ServiceCategoryCard) {
    try {
      const next = sortedSvcCats.map((s) =>
        s.id === item.id ? { ...s, inStock: s.inStock === false } : s
      );
      await saveAdminCmsState({
        serviceCategories: next,
        activityAction: item.inStock === false ? 'Marked service In Stock' : 'Marked service Out of Stock',
        activityTarget: item.title,
      });
      await onRefresh();
    } catch (err) {
      notify('Update failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleDuplicateSvc(item: ServiceCategoryCard) {
    try {
      const copy: ServiceCategoryCard = {
        ...item,
        id: `svc-${Date.now()}`,
        slug: `${item.slug}-copy-${Date.now().toString().slice(-3)}`,
        title: `${item.title} (Copy)`,
        isPublished: false,
        sortOrder: sortedSvcCats.length + 1,
      };
      await saveAdminCmsState({
        serviceCategories: [...sortedSvcCats, copy],
        activityAction: 'Duplicated service card',
        activityTarget: copy.title,
      });
      await onRefresh();
      notify('Duplicated as Draft', 'success');
    } catch (err) {
      notify('Duplicate failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleMoveSvc(index: number, dir: -1 | 1) {
    const swapIdx = index + dir;
    if (swapIdx < 0 || swapIdx >= sortedSvcCats.length) return;
    try {
      const copy = [...sortedSvcCats];
      const [moved] = copy.splice(index, 1);
      copy.splice(swapIdx, 0, moved);
      const reindexed = copy.map((s, i) => ({ ...s, sortOrder: i + 1 }));
      await saveAdminCmsState({
        serviceCategories: reindexed,
        activityAction: 'Reordered service cards',
        activityTarget: moved.title,
      });
      await onRefresh();
    } catch (err) {
      notify('Reorder failed', 'error', formatCmsSaveError(err));
    }
  }

  async function confirmDeleteSvc() {
    if (!deleteSvcTarget) return;
    try {
      const next = sortedSvcCats.filter((s) => s.id !== deleteSvcTarget.id);
      await saveAdminCmsState({
        serviceCategories: next,
        activityAction: 'Deleted service card',
        activityTarget: deleteSvcTarget.title,
      });
      await onRefresh();
      setDeleteSvcTarget(null);
      notify('Service category deleted', 'success');
    } catch (err) {
      notify('Delete failed', 'error', formatCmsSaveError(err));
    }
  }

  // Categories & Files handlers
  async function handleAddCategory(e: React.FormEvent) {
    e.preventDefault();
    if (!catName.trim()) return;
    try {
      const next: Category = {
        id: `cat-${slugify(catName) || Date.now()}`,
        name: catName.trim(),
        slug: slugify(catName),
        description: catDesc.trim(),
        sortOrder: categories.length + 1,
      };
      await saveAdminCmsState({
        categories: [...categories, next],
        activityAction: 'Added category',
        activityTarget: next.name,
      });
      setCatName('');
      setCatDesc('');
      await onRefresh();
      notify('Category added', 'success');
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    }
  }

  async function confirmDeleteCat() {
    if (!deleteCatTarget) return;
    try {
      await saveAdminCmsState({
        categories: categories.filter((c) => c.id !== deleteCatTarget.id),
        activityAction: 'Deleted category',
        activityTarget: deleteCatTarget.name,
      });
      setDeleteCatTarget(null);
      await onRefresh();
      notify('Category deleted', 'success');
    } catch (err) {
      notify('Delete failed', 'error', formatCmsSaveError(err));
    }
  }

  async function handleAddFile(e: React.FormEvent) {
    e.preventDefault();
    if (!fileName.trim()) return;
    try {
      const sizeBytes = fileMode === 'inline_text' ? new Blob([fileContent]).size : 0;
      const nextFile: ManagedFile = {
        id: `file-${Date.now()}`,
        fileName: fileName.trim(),
        extension: fileExt,
        mimeType: 'application/octet-stream',
        sizeBytes,
        sizeLabel: sizeBytes > 1024 ? `${(sizeBytes / 1024).toFixed(1)} KB` : `${sizeBytes || 1} B`,
        version: fileVersion.trim() || '-',
        visibility: 'PUBLIC',
        storageType: fileMode,
        downloadUrl: fileMode === 'external_url' ? fileUrl.trim() : undefined,
        inlineContent: fileMode === 'inline_text' ? fileContent : undefined,
        uploadedBy: 'admin',
      };
      await saveAdminCmsState({
        files: [nextFile, ...files],
        activityAction: 'Added managed file',
        activityTarget: nextFile.fileName,
      });
      setFileName('');
      setFileUrl('');
      setFileContent('');
      await onRefresh();
      notify('File added', 'success');
    } catch (err) {
      notify('Save failed', 'error', formatCmsSaveError(err));
    }
  }

  async function confirmDeleteFile() {
    if (!deleteFileTarget) return;
    try {
      await saveAdminCmsState({
        files: files.filter((f) => f.id !== deleteFileTarget.id),
        activityAction: 'Deleted managed file',
        activityTarget: deleteFileTarget.fileName,
      });
      setDeleteFileTarget(null);
      await onRefresh();
      notify('File deleted', 'success');
    } catch (err) {
      notify('Delete failed', 'error', formatCmsSaveError(err));
    }
  }

  return (
    <div className="space-y-5">
      {/* Sub-navigation */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-white border border-slate-200 w-fit">
        {[
          { id: 'tools' as const, label: `Tool Cards (${tools.length})`, icon: Wrench },
          { id: 'serviceCats' as const, label: `Service Cards (${serviceCategories.length})`, icon: Layers },
          { id: 'catFiles' as const, label: `Categories & Files`, icon: FileArchive },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3.5 min-h-[40px] rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                active ? 'bg-[#12B83B] text-white shadow-xs' : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* SUB-TAB 1: TOOL CARDS */}
      {subTab === 'tools' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 flex-1">
              <div className="relative flex-1 min-w-[200px] sm:max-w-xs">
                <Search className="w-4 h-4 text-[#6B7280] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tools..."
                  className="w-full pl-10 pr-3 min-h-[44px] rounded-xl bg-white border border-slate-300 text-xs text-[#111827]"
                />
              </div>
              <select
                value={toolFilter}
                onChange={(e) => setToolFilter(e.target.value as typeof toolFilter)}
                className="px-3 min-h-[44px] rounded-xl bg-white border border-slate-300 text-xs font-semibold text-[#111827]"
              >
                <option value="ALL">All Statuses</option>
                <option value="PUBLISHED">Published</option>
                <option value="DRAFT">Draft</option>
                <option value="OUT_OF_STOCK">Out of Stock</option>
              </select>
            </div>

            <button
              type="button"
              onClick={openCreateTool}
              className="btn-3d btn-3d-green inline-flex items-center justify-center gap-2 px-4 min-h-[44px] text-xs font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Tool Card</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredTools.map((tool, idx) => {
              const published = tool.status === 'PUBLIC' && tool.isPublished;
              const inStock = tool.inStock !== false;
              return (
                <div
                  key={tool.id}
                  className={`rounded-2xl bg-white border shadow-xs overflow-hidden flex flex-col ${
                    !published ? 'border-amber-200' : !inStock ? 'border-rose-200' : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-start gap-3.5 p-4">
                    {tool.thumbnailUrl && (
                      <div className="w-24 aspect-[16/10] rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200">
                        <SafeImage
                          src={tool.thumbnailUrl}
                          alt={tool.name}
                          fallbackLabel={tool.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {tool.categoryName && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1D4ED8] text-[10px] font-bold">
                            {tool.categoryName}
                          </span>
                        )}
                        {!published && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Draft
                          </span>
                        )}
                        {!inStock && (
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                            Out of Stock
                          </span>
                        )}
                        {tool.badgeText && (
                          <span className="px-2 py-0.5 rounded bg-[#12B83B]/10 text-[#0E8A2B] text-[10px] font-bold">
                            {tool.badgeText}
                          </span>
                        )}
                        {tool.thumbnailUrl?.trim().startsWith('/uploads/') && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-bold">
                            Re-upload image for Netlify
                          </span>
                        )}
                      </div>
                      <h3 className="font-display text-sm font-bold text-[#111827] truncate">
                        {tool.name}
                      </h3>
                      {tool.shortDescription && (
                        <p className="text-xs text-[#6B7280] line-clamp-2">{tool.shortDescription}</p>
                      )}
                      <p className="text-[11px] font-mono text-[#6B7280]">
                        {tool.version ? `v${tool.version} · ` : ''}#{tool.sortOrder ?? idx + 1}
                      </p>
                    </div>
                  </div>

                  <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => void handleMoveTool(idx, -1)}
                        className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] disabled:opacity-40"
                        title="Move Up"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === filteredTools.length - 1}
                        onClick={() => void handleMoveTool(idx, 1)}
                        className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] disabled:opacity-40"
                        title="Move Down"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleToolPublish(tool)}
                        className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#374151]"
                      >
                        {published ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5 text-[#12B83B]" />}
                        <span>{published ? 'Draft' : 'Publish'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleToolStock(tool)}
                        className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#374151]"
                      >
                        <PackageX className={`w-3.5 h-3.5 ${inStock ? 'text-[#6B7280]' : 'text-rose-600'}`} />
                        <span>{inStock ? 'Stock Out' : 'In Stock'}</span>
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleDuplicateTool(tool)}
                        className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] hover:text-[#111827]"
                        title="Duplicate"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditTool(tool)}
                        className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#111827]"
                      >
                        <Edit3 className="w-3.5 h-3.5 text-[#2563EB]" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteToolTarget(tool)}
                        className="p-2 rounded-lg border border-rose-200 bg-white text-rose-600 hover:bg-rose-50"
                        title="Delete"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: SERVICE CATEGORY CARDS */}
      {subTab === 'serviceCats' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[#6B7280]">
              Main category cards shown on the Services tab (Diamond Top-Up, Level Up Pass, Glory Bot, and custom cards).
            </p>
            <button
              type="button"
              onClick={openCreateSvcCat}
              className="btn-3d btn-3d-green inline-flex items-center gap-2 px-4 min-h-[44px] text-xs font-semibold shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Service Card</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {sortedSvcCats.map((svc, idx) => (
              <div
                key={svc.id}
                className="rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden flex flex-col"
              >
                <div className="flex items-start gap-3.5 p-4">
                  {svc.imageUrl && (
                    <div className="w-24 aspect-[16/10] rounded-xl bg-slate-100 overflow-hidden shrink-0 border border-slate-200">
                      <SafeImage
                        src={svc.imageUrl}
                        alt={svc.title}
                        fallbackLabel={svc.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-blue-50 text-[#1D4ED8] text-[10px] font-bold">
                        {svc.categoryLabel}
                      </span>
                      {!svc.isPublished && (
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                          Draft
                        </span>
                      )}
                      {svc.inStock === false && (
                        <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-700 text-[10px] font-bold">
                          Out of Stock
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-sm font-bold text-[#111827] truncate">{svc.title}</h3>
                    <p className="text-xs text-[#6B7280] line-clamp-2">{svc.subtitle}</p>
                    <p className="text-[11px] font-mono text-[#6B7280]">slug: {svc.slug}</p>
                  </div>
                </div>

                <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => void handleMoveSvc(idx, -1)}
                      className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] disabled:opacity-40"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sortedSvcCats.length - 1}
                      onClick={() => void handleMoveSvc(idx, 1)}
                      className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563] disabled:opacity-40"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleSvcPublish(svc)}
                      className="px-2.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#374151]"
                    >
                      {svc.isPublished ? 'Set Draft' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleToggleSvcStock(svc)}
                      className="px-2.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-[#374151]"
                    >
                      {svc.inStock !== false ? 'Stock Out' : 'In Stock'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void handleDuplicateSvc(svc)}
                      className="p-2 rounded-lg border border-slate-200 bg-white text-[#4B5563]"
                      title="Duplicate"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditSvcCat(svc)}
                      className="inline-flex items-center gap-1 px-2.5 min-h-[34px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-[#111827]"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#2563EB]" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteSvcTarget(svc)}
                      className="p-2 rounded-lg border border-rose-200 bg-white text-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUB-TAB 3: CATEGORIES & FILES */}
      {subTab === 'catFiles' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Categories */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-[#111827]">Tool Categories</h3>
            <form onSubmit={handleAddCategory} className="space-y-2.5">
              <input
                type="text"
                required
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="New category name"
                className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={catDesc}
                  onChange={(e) => setCatDesc(e.target.value)}
                  placeholder="Optional short description"
                  className="flex-1 px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                />
                <button
                  type="submit"
                  className="btn-3d btn-3d-green px-4 min-h-[42px] text-xs font-semibold shrink-0 cursor-pointer"
                >
                  Add
                </button>
              </div>
            </form>

            <div className="divide-y divide-slate-100">
              {categories.map((cat) => (
                <div key={cat.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-semibold text-[#111827] truncate">{cat.name}</p>
                    {cat.description && (
                      <p className="text-[11px] text-[#6B7280] truncate">{cat.description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteCatTarget(cat)}
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Managed Files */}
          <div className="rounded-2xl bg-white border border-slate-200 shadow-xs p-5 space-y-4">
            <h3 className="font-display text-base font-bold text-[#111827]">Downloadable Files</h3>
            <form onSubmit={handleAddFile} className="space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="text"
                  required
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  placeholder="script.py"
                  className="col-span-2 px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                />
                <select
                  value={fileExt}
                  onChange={(e) => setFileExt(e.target.value as AllowedFileExtension)}
                  className="px-2.5 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                >
                  {(['py', 'js', 'zip', 'apk', 'html', 'css', 'pdf', 'txt', 'json'] as const).map((ext) => (
                    <option key={ext} value={ext}>
                      .{ext}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={fileMode}
                  onChange={(e) => setFileMode(e.target.value as 'inline_text' | 'external_url')}
                  className="px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                >
                  <option value="inline_text">Inline Script / Text</option>
                  <option value="external_url">External Download URL</option>
                </select>
                <input
                  type="text"
                  value={fileVersion}
                  onChange={(e) => setFileVersion(e.target.value)}
                  placeholder="Version (Optional)"
                  className="px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                />
              </div>
              {fileMode === 'external_url' ? (
                <input
                  type="url"
                  required
                  value={fileUrl}
                  onChange={(e) => setFileUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                />
              ) : (
                <textarea
                  rows={3}
                  value={fileContent}
                  onChange={(e) => setFileContent(e.target.value)}
                  placeholder="Paste script or file contents..."
                  className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                />
              )}
              <button
                type="submit"
                className="btn-3d btn-3d-green px-4 min-h-[40px] text-xs font-semibold cursor-pointer"
              >
                Save Download File
              </button>
            </form>

            <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
              {files.map((f) => (
                <div key={f.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-mono font-semibold text-[#111827] truncate">{f.fileName}</p>
                    <p className="text-[11px] text-[#6B7280]">
                      v{f.version} · {f.sizeLabel}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteFileTarget(f)}
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TOOL ADD/EDIT MODAL */}
      <AnimatePresence>
        {toolModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setToolModalOpen(false)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative z-10 w-full max-w-2xl rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-2xl my-8 max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h2 className="font-display text-lg font-bold text-[#111827]">
                  {toolForm.id ? 'Edit Tool Card' : 'Add Tool Card'}
                </h2>
                <button
                  type="button"
                  onClick={() => setToolModalOpen(false)}
                  className="p-2 rounded-lg text-[#4B5563] hover:bg-slate-100"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveTool} className="mt-4 space-y-4">
                <ImageUploadField
                  label="Card Thumbnail / Banner"
                  value={toolForm.thumbnailUrl}
                  onChange={(url) => setToolForm({ ...toolForm, thumbnailUrl: url })}
                  aspect="banner"
                  maxWidth={1200}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Title *</label>
                    <input
                      type="text"
                      required
                      value={toolForm.name}
                      onChange={(e) => setToolForm({ ...toolForm, name: e.target.value })}
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Category</label>
                    <select
                      value={toolForm.categoryId}
                      onChange={(e) => setToolForm({ ...toolForm, categoryId: e.target.value })}
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                    >
                      <option value="">No Category (Optional)</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-[#374151] mb-1">
                    <FolderPlus className="w-3.5 h-3.5 text-[#12B83B]" />
                    <span>Or create new category inline</span>
                  </label>
                  <input
                    type="text"
                    value={inlineNewCat}
                    onChange={(e) => setInlineNewCat(e.target.value)}
                    placeholder="Leave blank to use selected category"
                    className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Short Description <span className="font-normal text-[#6B7280]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={toolForm.shortDescription}
                    onChange={(e) => setToolForm({ ...toolForm, shortDescription: e.target.value })}
                    className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Overview / Full Details <span className="font-normal text-[#6B7280]">(Optional)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={toolForm.description}
                    onChange={(e) => setToolForm({ ...toolForm, description: e.target.value })}
                    placeholder="Details পেজের Overview-এ যা দেখাতে চান (খালি রাখলে সেকশন দেখাবে না)"
                    className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Key Features <span className="font-normal text-[#6B7280]">(Optional — প্রতি লাইনে একটি)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={toolForm.featuresText}
                    onChange={(e) => setToolForm({ ...toolForm, featuresText: e.target.value })}
                    placeholder="প্রতি লাইনে একটি করে ফিচার লিখুন (খালি রাখলে Key Features দেখাবে না)"
                    className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Installation Instructions <span className="font-normal text-[#6B7280]">(Optional)</span>
                  </label>
                  <textarea
                    rows={3}
                    value={toolForm.installInstructions}
                    onChange={(e) => setToolForm({ ...toolForm, installInstructions: e.target.value })}
                    placeholder="ব্যবহার বা ইন্সটলেশন নির্দেশনা লিখুন (খালি রাখলে সেকশন দেখাবে না)"
                    className="w-full p-3 rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Version <span className="font-normal text-[#6B7280]">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={toolForm.version}
                      onChange={(e) => setToolForm({ ...toolForm, version: e.target.value })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      File Size <span className="font-normal text-[#6B7280]">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={toolForm.fileSize}
                      onChange={(e) => setToolForm({ ...toolForm, fileSize: e.target.value })}
                      placeholder="e.g. 12 MB"
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Format <span className="font-normal text-[#6B7280]">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={toolForm.fileFormat}
                      onChange={(e) => setToolForm({ ...toolForm, fileFormat: e.target.value })}
                      placeholder="e.g. ZIP / APK"
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Updated Date <span className="font-normal text-[#6B7280]">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={toolForm.releaseDate}
                      onChange={(e) => setToolForm({ ...toolForm, releaseDate: e.target.value })}
                      placeholder="e.g. Dec 2026"
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Badge Text <span className="font-normal text-[#6B7280]">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={24}
                      value={toolForm.badgeText}
                      onChange={(e) => setToolForm({ ...toolForm, badgeText: e.target.value })}
                      placeholder="NEW / HOT"
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">
                      Button Text <span className="font-normal text-[#6B7280]">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={toolForm.buttonText}
                      onChange={(e) => setToolForm({ ...toolForm, buttonText: e.target.value })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    ডাউনলোড লিঙ্ক (Download Link) <span className="font-normal text-[#6B7280]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={toolForm.downloadLink}
                    onChange={(e) => {
                      setToolForm({ ...toolForm, downloadLink: e.target.value });
                      if (downloadLinkError) setDownloadLinkError(null);
                    }}
                    placeholder="https://example.com/file.zip"
                    className={`w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border text-xs font-mono text-[#111827] ${
                      downloadLinkError ? 'border-rose-500 ring-1 ring-rose-500/30' : 'border-slate-300'
                    }`}
                  />
                  {downloadLinkError ? (
                    <p className="mt-1 text-[11px] font-medium text-rose-600">{downloadLinkError}</p>
                  ) : (
                    <p className="mt-1 text-[11px] text-[#6B7280]">
                      ফাইলের সরাসরি URL দিন (http:// বা https://)। খালি রাখলে কার্ডে ডাউনলোড বাটন দেখাবে না।
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    ভিডিও লিঙ্ক (Video Link) <span className="font-normal text-[#6B7280]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={toolForm.videoLink}
                    onChange={(e) => {
                      setToolForm({ ...toolForm, videoLink: e.target.value });
                      if (videoLinkError) setVideoLinkError(null);
                    }}
                    placeholder="https://youtube.com/... বা TikTok / Facebook / Instagram / Google Drive লিঙ্ক"
                    className={`w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border text-xs font-mono text-[#111827] ${
                      videoLinkError ? 'border-rose-500 ring-1 ring-rose-500/30' : 'border-slate-300'
                    }`}
                  />
                  {videoLinkError ? (
                    <p className="mt-1 text-[11px] font-medium text-rose-600">{videoLinkError}</p>
                  ) : (
                    <p className="mt-1 text-[11px] text-[#6B7280]">
                      YouTube, TikTok, Facebook, Instagram, Google Drive বা যেকোনো ভিডিওর http:// বা https:// লিঙ্ক দিন। খালি রাখলে ভিডিও বাটন দেখাবে না।
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Managed File</label>
                    <select
                      value={toolForm.downloadFileId}
                      onChange={(e) => setToolForm({ ...toolForm, downloadFileId: e.target.value })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    >
                      <option value="">No attached managed file</option>
                      {files.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.fileName} (v{f.version})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Download URL</label>
                    <input
                      type="text"
                      value={toolForm.downloadUrl}
                      onChange={(e) => setToolForm({ ...toolForm, downloadUrl: e.target.value })}
                      placeholder="https://..."
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Source Code URL (Optional)</label>
                    <input
                      type="text"
                      value={toolForm.sourceCodeUrl}
                      onChange={(e) => setToolForm({ ...toolForm, sourceCodeUrl: e.target.value })}
                      placeholder="https://github.com/..."
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Details Link (Optional)</label>
                    <input
                      type="text"
                      value={toolForm.detailsLink}
                      onChange={(e) => setToolForm({ ...toolForm, detailsLink: e.target.value })}
                      placeholder="Leave blank for /tools/:id"
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Sort Order</label>
                    <input
                      type="number"
                      min={1}
                      value={toolForm.sortOrder}
                      onChange={(e) => setToolForm({ ...toolForm, sortOrder: Number(e.target.value) })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={toolForm.isPublished}
                      onChange={(e) => setToolForm({ ...toolForm, isPublished: e.target.checked })}
                      className="w-4 h-4 accent-[#12B83B]"
                    />
                    <span>Published (Visible on Home)</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={toolForm.inStock}
                      onChange={(e) => setToolForm({ ...toolForm, inStock: e.target.checked })}
                      className="w-4 h-4 accent-[#12B83B]"
                    />
                    <span>Available (In Stock)</span>
                  </label>
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setToolModalOpen(false)}
                    className="px-4 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-[#4B5563]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-3d btn-3d-green px-5 min-h-[42px] text-xs font-semibold cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save Tool Card'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* SERVICE CATEGORY MODAL */}
      <AnimatePresence>
        {svcModalOpen && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSvcModalOpen(false)}
              className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.96 }}
              className="relative z-10 w-full max-w-xl rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-2xl my-8 max-h-[92vh] overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-200">
                <h2 className="font-display text-lg font-bold text-[#111827]">
                  {svcForm.id ? 'Edit Service Card' : 'Add Service Card'}
                </h2>
                <button
                  type="button"
                  onClick={() => setSvcModalOpen(false)}
                  className="p-2 rounded-lg text-[#4B5563]"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveSvcCat} className="mt-4 space-y-4">
                <ImageUploadField
                  label="Service Card Image"
                  value={svcForm.imageUrl}
                  onChange={(url) => setSvcForm({ ...svcForm, imageUrl: url })}
                  aspect="banner"
                  maxWidth={1200}
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Title *</label>
                    <input
                      type="text"
                      required
                      value={svcForm.title}
                      onChange={(e) => setSvcForm({ ...svcForm, title: e.target.value })}
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Slug</label>
                    <input
                      type="text"
                      value={svcForm.slug}
                      onChange={(e) => setSvcForm({ ...svcForm, slug: e.target.value })}
                      placeholder="diamond / level-up / glory-bot"
                      className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs font-mono text-[#111827]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#374151] mb-1">
                    Subtitle <span className="font-normal text-[#6B7280]">(Optional)</span>
                  </label>
                  <input
                    type="text"
                    value={svcForm.subtitle}
                    onChange={(e) => setSvcForm({ ...svcForm, subtitle: e.target.value })}
                    className="w-full px-3 min-h-[42px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-sm text-[#111827]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Label</label>
                    <input
                      type="text"
                      value={svcForm.categoryLabel}
                      onChange={(e) => setSvcForm({ ...svcForm, categoryLabel: e.target.value })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Badge Text</label>
                    <input
                      type="text"
                      value={svcForm.badgeText}
                      onChange={(e) => setSvcForm({ ...svcForm, badgeText: e.target.value })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">From Price Text</label>
                    <input
                      type="text"
                      value={svcForm.fromPriceText}
                      onChange={(e) => setSvcForm({ ...svcForm, fromPriceText: e.target.value })}
                      placeholder="From 95 BDT"
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Button Text</label>
                    <input
                      type="text"
                      value={svcForm.buttonText}
                      onChange={(e) => setSvcForm({ ...svcForm, buttonText: e.target.value })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Kind</label>
                    <select
                      value={svcForm.kind}
                      onChange={(e) =>
                        setSvcForm({ ...svcForm, kind: e.target.value as 'topup' | 'glory' | 'custom' })
                      }
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    >
                      <option value="topup">Top-Up / Pass</option>
                      <option value="glory">Glory Bot</option>
                      <option value="custom">Custom Category</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#374151] mb-1">Sort Order</label>
                    <input
                      type="number"
                      min={1}
                      value={svcForm.sortOrder}
                      onChange={(e) => setSvcForm({ ...svcForm, sortOrder: Number(e.target.value) })}
                      className="w-full px-3 min-h-[40px] rounded-xl bg-[#F8FAFC] border border-slate-300 text-xs text-[#111827]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-5 pt-1">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={svcForm.isPublished}
                      onChange={(e) => setSvcForm({ ...svcForm, isPublished: e.target.checked })}
                      className="w-4 h-4 accent-[#12B83B]"
                    />
                    <span>Published</span>
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#111827] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={svcForm.inStock}
                      onChange={(e) => setSvcForm({ ...svcForm, inStock: e.target.checked })}
                      className="w-4 h-4 accent-[#12B83B]"
                    />
                    <span>In Stock</span>
                  </label>
                </div>

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setSvcModalOpen(false)}
                    className="px-4 min-h-[42px] rounded-xl border border-slate-300 text-xs font-semibold text-[#4B5563]"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="btn-3d btn-3d-green px-5 min-h-[42px] text-xs font-semibold cursor-pointer"
                  >
                    {saving ? 'Saving...' : 'Save Service Card'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <ConfirmDialog
        open={Boolean(deleteToolTarget)}
        destructive
        loading={saving}
        title="Delete Tool Card"
        description={`Delete "${deleteToolTarget?.name}" permanently?`}
        confirmLabel="Delete"
        onConfirm={() => void confirmDeleteTool()}
        onCancel={() => setDeleteToolTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(deleteSvcTarget)}
        destructive
        title="Delete Service Category Card"
        description={`Delete service card "${deleteSvcTarget?.title}"?`}
        confirmLabel="Delete"
        onConfirm={() => void confirmDeleteSvc()}
        onCancel={() => setDeleteSvcTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(deleteCatTarget)}
        destructive
        title="Delete Category"
        description={`Delete category "${deleteCatTarget?.name}"?`}
        confirmLabel="Delete"
        onConfirm={() => void confirmDeleteCat()}
        onCancel={() => setDeleteCatTarget(null)}
      />
      <ConfirmDialog
        open={Boolean(deleteFileTarget)}
        destructive
        title="Delete File"
        description={`Delete managed file "${deleteFileTarget?.fileName}"?`}
        confirmLabel="Delete"
        onConfirm={() => void confirmDeleteFile()}
        onCancel={() => setDeleteFileTarget(null)}
      />
    </div>
  );
}
