import React, { useEffect, useRef, useState } from 'react';
import JSZip from 'jszip';
import {
  X,
  Upload,
  FileText,
  Image as ImageIcon,
  Calendar,
  Eye,
  Download,
  RefreshCw,
  Trash2,
  FolderArchive,
  CheckCircle2,
  CircleDashed,
  AlertTriangle,
  AlertCircle,
  Loader2,
  Check,
  Plus,
} from 'lucide-react';
import type { ClientRecord, EmployeeDocument, EmployeeDocumentCategory } from '../types';
import {
  EMPLOYEE_DOCUMENT_CATEGORIES,
  getCategoryMeta,
  evaluateExpiration,
  formatIsoDateBR,
  formatFileSize,
  sanitizeFileName,
  buildFlatAttachmentFileName,
  buildIntegrationManifestText,
} from '../utils/documentExpiration';
import {
  createClientDocument,
  updateEmployeeDocument,
  deleteEmployeeDocument,
  fetchDocumentBlob,
  ApiError,
} from '../utils/apiClient';

interface CollaboratorDossierModalProps {
  client: ClientRecord;
  companyName: string;
  warningDays: number;
  onClose: () => void;
  onDocumentsChanged: (clientId: string, updatedDocs: EmployeeDocument[]) => void;
  onNotify: (msg: string) => void;
}

function addMonthsToIso(baseIso: string | undefined, months: number): string {
  const base =
    baseIso && /^\d{4}-\d{2}-\d{2}$/.test(baseIso)
      ? new Date(
          Number(baseIso.slice(0, 4)),
          Number(baseIso.slice(5, 7)) - 1,
          Number(baseIso.slice(8, 10))
        )
      : new Date();
  const next = new Date(base.getFullYear(), base.getMonth() + months, base.getDate());
  const y = next.getFullYear();
  const m = String(next.getMonth() + 1).padStart(2, '0');
  const d = String(next.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const CollaboratorDossierModal: React.FC<CollaboratorDossierModalProps> = ({
  client,
  companyName,
  warningDays,
  onClose,
  onDocumentsChanged,
  onNotify,
}) => {
  const docs = client.documents || [];

  // Form state
  const [editingDoc, setEditingDoc] = useState<EmployeeDocument | null>(null);
  const [category, setCategory] = useState<EmployeeDocumentCategory>('cartao_vacina');
  const [title, setTitle] = useState('');
  const [issuedAt, setIssuedAt] = useState('');
  const [expiresAt, setExpiresAt] = useState('');
  const [notes, setNotes] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Actions state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyDocId, setBusyDocId] = useState<string | null>(null);
  const [isExportingZip, setIsExportingZip] = useState(false);

  // Inline file preview state
  const [previewDoc, setPreviewDoc] = useState<{
    doc: EmployeeDocument;
    url: string;
    mimeType: string;
  } | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);

  // Revoke object URL on unmount or preview close
  useEffect(() => {
    return () => {
      if (previewDoc?.url) {
        URL.revokeObjectURL(previewDoc.url);
      }
    };
  }, [previewDoc]);

  const closePreview = () => {
    if (previewDoc?.url) {
      URL.revokeObjectURL(previewDoc.url);
    }
    setPreviewDoc(null);
  };

  const resetForm = (nextCategory: EmployeeDocumentCategory = 'cartao_vacina') => {
    setEditingDoc(null);
    setCategory(nextCategory);
    setTitle('');
    setIssuedAt('');
    setExpiresAt('');
    setNotes('');
    setSelectedFile(null);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const startQuickCategoryAdd = (catId: EmployeeDocumentCategory) => {
    const meta = getCategoryMeta(catId);
    setEditingDoc(null);
    setCategory(catId);
    setTitle(meta.placeholderTitle);
    const today = todayIso();
    setIssuedAt(today);
    setExpiresAt(meta.usuallyHasExpiry && meta.defaultValidityMonths ? addMonthsToIso(today, meta.defaultValidityMonths) : '');
    setNotes('');
    setSelectedFile(null);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const startEditDoc = (doc: EmployeeDocument) => {
    setEditingDoc(doc);
    setCategory(doc.category);
    setTitle(doc.title);
    setIssuedAt(doc.issuedAt || '');
    setExpiresAt(doc.expiresAt || '');
    setNotes(doc.notes || '');
    setSelectedFile(null);
    setFormError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const allowed = ['application/pdf', 'image/jpeg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type)) {
      setFormError('Formato não suportado. Envie arquivos PDF, JPG, PNG ou WEBP.');
      e.target.value = '';
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setFormError('O arquivo excede o limite de 15 MB.');
      e.target.value = '';
      return;
    }
    setFormError(null);
    setSelectedFile(file);
    if (!title.trim()) {
      const base = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
      setTitle(base || getCategoryMeta(category).placeholderTitle);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const finalTitle = title.trim() || getCategoryMeta(category).placeholderTitle;
    if (finalTitle.length < 2) {
      setFormError('Informe um título para o documento.');
      return;
    }

    setIsSaving(true);
    try {
      if (editingDoc) {
        const res = await updateEmployeeDocument(editingDoc.id, {
          category,
          title: finalTitle,
          issuedAt: issuedAt || '',
          expiresAt: expiresAt || '',
          notes: notes.trim(),
          file: selectedFile,
        });
        const updated = docs.map((d) => (d.id === res.document.id ? res.document : d));
        onDocumentsChanged(client.id, updated);
        onNotify(`Documento "${res.document.title}" atualizado no dossiê.`);
        resetForm(category);
      } else {
        const res = await createClientDocument(client.id, {
          category,
          title: finalTitle,
          issuedAt: issuedAt || undefined,
          expiresAt: expiresAt || undefined,
          notes: notes.trim() || undefined,
          file: selectedFile,
        });
        const updated = [res.document, ...docs];
        onDocumentsChanged(client.id, updated);
        onNotify(`Documento "${res.document.title}" salvo no dossiê de ${client.name}.`);
        resetForm(category);
      }
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Não foi possível salvar o documento.');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePreview = async (doc: EmployeeDocument) => {
    if (!doc.hasFile) return;
    setLoadingPreviewId(doc.id);
    setFormError(null);
    try {
      const blob = await fetchDocumentBlob(doc.id);
      const url = URL.createObjectURL(blob);
      setPreviewDoc({
        doc,
        url,
        mimeType: doc.mimeType || blob.type || 'application/pdf',
      });
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Erro ao abrir visualização do anexo.');
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const handleDownloadSingle = async (doc: EmployeeDocument) => {
    if (!doc.hasFile) return;
    setBusyDocId(doc.id);
    try {
      const blob = await fetchDocumentBlob(doc.id);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName || buildFlatAttachmentFileName(doc);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Erro ao baixar o anexo.');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleDeleteDoc = async (doc: EmployeeDocument) => {
    setBusyDocId(doc.id);
    try {
      await deleteEmployeeDocument(doc.id);
      const updated = docs.filter((d) => d.id !== doc.id);
      onDocumentsChanged(client.id, updated);
      setConfirmDeleteId(null);
      if (editingDoc?.id === doc.id) resetForm();
      onNotify(`Documento "${doc.title}" removido.`);
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Erro ao excluir documento.');
    } finally {
      setBusyDocId(null);
    }
  };

  const handleExportDossierZip = async () => {
    setIsExportingZip(true);
    setFormError(null);
    try {
      const zip = new JSZip();
      const safeClientName = sanitizeFileName(client.name).replace(/^_+|_+$/g, '');

      // Flat root layout: all files together in the same folder
      const manifestText = buildIntegrationManifestText(client, companyName, warningDays);
      zip.file(`00_Resumo_Integracao_${safeClientName}.txt`, manifestText);

      const usedNames = new Set<string>([`00_Resumo_Integracao_${safeClientName}.txt`]);

      for (const doc of docs) {
        if (!doc.hasFile) continue;
        try {
          const blob = await fetchDocumentBlob(doc.id);
          let fileName = buildFlatAttachmentFileName(doc);
          let counter = 2;
          while (usedNames.has(fileName)) {
            const dotIdx = fileName.lastIndexOf('.');
            const base = dotIdx > 0 ? fileName.slice(0, dotIdx) : fileName;
            const ext = dotIdx > 0 ? fileName.slice(dotIdx) : '';
            fileName = `${base}_${counter}${ext}`;
            counter += 1;
          }
          usedNames.add(fileName);
          zip.file(fileName, blob);
        } catch {
          // Keep exporting remaining files if one fails
        }
      }

      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Dossie_Integracao_${safeClientName}.zip`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      onNotify(`Dossiê .ZIP de ${client.name} exportado com sucesso.`);
    } catch {
      setFormError('Erro ao gerar o arquivo .ZIP do dossiê.');
    } finally {
      setIsExportingZip(false);
    }
  };

  // Sort docs by urgency: expired -> expiring soon -> valid -> no expiry
  const sortedDocs = [...docs].sort((a, b) => {
    const evA = evaluateExpiration(a.expiresAt, warningDays);
    const evB = evaluateExpiration(b.expiresAt, warningDays);
    const rank = { expired: 0, expiring_soon: 1, valid: 2, no_expiry: 3 };
    if (rank[evA.status] !== rank[evB.status]) {
      return rank[evA.status] - rank[evB.status];
    }
    const da = evA.daysRemaining ?? 99999;
    const db = evB.daysRemaining ?? 99999;
    return da - db;
  });

  const recommendedCategories = EMPLOYEE_DOCUMENT_CATEGORIES.filter((c) => c.recommendedForIntegration);
  const expiredCount = docs.filter((d) => evaluateExpiration(d.expiresAt, warningDays).status === 'expired').length;
  const expiringCount = docs.filter((d) => evaluateExpiration(d.expiresAt, warningDays).status === 'expiring_soon').length;
  const attachedFilesCount = docs.filter((d) => d.hasFile).length;

  return (
    <div className="fixed inset-0 z-50 bg-neutral-900/55 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5">
      <div className="bg-white border border-neutral-200 rounded-lg shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Modal Header */}
        <div className="px-5 py-4 border-b border-neutral-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-neutral-50/70">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
              Dossiê &amp; Anexos do Colaborador
            </div>
            <h3 className="text-base font-bold text-neutral-900 truncate mt-0.5">
              {client.name}
            </h3>
            <p className="text-xs text-neutral-500 font-mono tabular-nums mt-0.5">
              CPF {client.documentNumber}
              {client.jobRole ? ` · ${client.jobRole}` : ''}
              {` · ${attachedFilesCount} arquivo(s) anexado(s)`}
              {expiredCount > 0 && (
                <span className="text-red-600 font-semibold"> · {expiredCount} vencido(s)</span>
              )}
              {expiringCount > 0 && (
                <span className="text-amber-600 font-semibold"> · {expiringCount} a vencer</span>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleExportDossierZip}
              disabled={isExportingZip}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-60 text-white text-xs font-semibold rounded-md transition-colors cursor-pointer"
            >
              {isExportingZip ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FolderArchive className="w-3.5 h-3.5" />
              )}
              <span>Exportar Dossiê (.ZIP)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200/60 rounded-md transition-colors cursor-pointer"
              aria-label="Fechar"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Integration Checklist */}
          <div className="border border-neutral-200 rounded-lg p-4 bg-neutral-50/50">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                  Checklist de Integração
                </h4>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  Clique em qualquer item pendente para anexar ou controlar a validade.
                </p>
              </div>
              <span className="text-xs font-mono text-neutral-600 tabular-nums">
                {
                  recommendedCategories.filter((cat) =>
                    docs.some((d) => d.category === cat.id)
                  ).length
                }
                /{recommendedCategories.length} itens
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              {recommendedCategories.map((cat) => {
                const matchingDocs = docs.filter((d) => d.category === cat.id);
                const hasAny = matchingDocs.length > 0;
                const hasExpired = matchingDocs.some(
                  (d) => evaluateExpiration(d.expiresAt, warningDays).status === 'expired'
                );
                const hasSoon = matchingDocs.some(
                  (d) => evaluateExpiration(d.expiresAt, warningDays).status === 'expiring_soon'
                );

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => startQuickCategoryAdd(cat.id)}
                    className={`p-2.5 rounded-md border text-left transition-colors cursor-pointer ${
                      hasExpired
                        ? 'bg-red-50/70 border-red-200 hover:border-red-300'
                        : hasSoon
                          ? 'bg-amber-50/70 border-amber-200 hover:border-amber-300'
                          : hasAny
                            ? 'bg-white border-emerald-200 hover:border-emerald-300'
                            : 'bg-white border-dashed border-neutral-300 hover:border-neutral-500'
                    }`}
                  >
                    <div className="flex items-center gap-1.5">
                      {hasExpired ? (
                        <AlertCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                      ) : hasSoon ? (
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      ) : hasAny ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      ) : (
                        <CircleDashed className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
                      )}
                      <span className="text-xs font-semibold text-neutral-900 truncate">
                        {cat.shortLabel}
                      </span>
                    </div>
                    <div className="text-[10px] mt-1 font-medium">
                      {hasExpired ? (
                        <span className="text-red-700">Vencido</span>
                      ) : hasSoon ? (
                        <span className="text-amber-700">A vencer</span>
                      ) : hasAny ? (
                        <span className="text-emerald-700">
                          {matchingDocs.length} registro(s)
                        </span>
                      ) : (
                        <span className="text-neutral-400">+ Adicionar</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Left Column: Add / Renew Form */}
            <div className="lg:col-span-5">
              <div className="border border-neutral-200 rounded-lg p-4 bg-white sticky top-0">
                <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-neutral-100">
                  <h4 className="text-xs font-bold text-neutral-900 uppercase tracking-wider flex items-center gap-1.5">
                    {editingDoc ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Editar / Renovar Documento</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Novo Documento / Anexo</span>
                      </>
                    )}
                  </h4>
                  {editingDoc && (
                    <button
                      type="button"
                      onClick={() => resetForm()}
                      className="text-[11px] font-medium text-neutral-500 hover:text-neutral-900 cursor-pointer"
                    >
                      Cancelar edição
                    </button>
                  )}
                </div>

                {formError && (
                  <div className="mb-3 flex items-start gap-2 p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                    <span>{formError}</span>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                      Categoria
                    </label>
                    <select
                      value={category}
                      onChange={(e) => {
                        const nextCat = e.target.value as EmployeeDocumentCategory;
                        setCategory(nextCat);
                        if (!editingDoc && !title.trim()) {
                          setTitle(getCategoryMeta(nextCat).placeholderTitle);
                        }
                      }}
                      className="w-full px-2.5 py-2 text-xs border border-neutral-300 rounded-md bg-white focus:outline-none focus:border-neutral-900"
                    >
                      {EMPLOYEE_DOCUMENT_CATEGORIES.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                      Título / Descrição
                    </label>
                    <input
                      type="text"
                      required
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={getCategoryMeta(category).placeholderTitle}
                      className="w-full px-2.5 py-2 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                    />
                  </div>

                  {/* File Picker */}
                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                      Arquivo Anexo (PDF, JPG, PNG, WEBP — até 15 MB)
                    </label>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept=".pdf,image/jpeg,image/png,image/webp"
                      onChange={handleFileChange}
                      className="hidden"
                      id="dossier-file-input"
                    />
                    <label
                      htmlFor="dossier-file-input"
                      className="flex items-center justify-between gap-2 px-3 py-2.5 border border-dashed border-neutral-300 hover:border-neutral-500 rounded-md bg-neutral-50/60 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Upload className="w-4 h-4 text-neutral-500 shrink-0" />
                        <span className="text-xs text-neutral-700 truncate">
                          {selectedFile
                            ? `${selectedFile.name} (${formatFileSize(selectedFile.size)})`
                            : editingDoc?.hasFile
                              ? `Substituir arquivo atual (${editingDoc.fileName})`
                              : 'Selecionar arquivo ou deixar vazio (só validade)'}
                        </span>
                      </div>
                      {selectedFile && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            setSelectedFile(null);
                            if (fileInputRef.current) fileInputRef.current.value = '';
                          }}
                          className="text-neutral-400 hover:text-neutral-700"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </label>
                  </div>

                  {/* Dates */}
                  <div className="grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                        Data de Emissão
                      </label>
                      <input
                        type="date"
                        value={issuedAt}
                        onChange={(e) => setIssuedAt(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                        Data de Validade
                      </label>
                      <input
                        type="date"
                        value={expiresAt}
                        onChange={(e) => setExpiresAt(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900"
                      />
                    </div>
                  </div>

                  {/* Quick validity presets */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] text-neutral-500 mr-0.5">Atalho validade:</span>
                    {[
                      { label: '+6 meses', months: 6 },
                      { label: '+1 ano', months: 12 },
                      { label: '+2 anos', months: 24 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => setExpiresAt(addMonthsToIso(issuedAt || todayIso(), preset.months))}
                        className="px-2 py-0.5 text-[10px] font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded transition-colors cursor-pointer"
                      >
                        {preset.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setExpiresAt('')}
                      className="px-2 py-0.5 text-[10px] font-medium text-neutral-500 hover:text-neutral-800 hover:bg-neutral-100 rounded transition-colors cursor-pointer"
                    >
                      Sem validade
                    </button>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-neutral-700 mb-1">
                      Observações (opcional)
                    </label>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Ex: Dose de reforço antitetânica, clínica realizadora, etc."
                      className="w-full px-2.5 py-1.5 text-xs border border-neutral-300 rounded-md focus:outline-none focus:border-neutral-900 resize-none"
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSaving}
                    className="w-full py-2.5 px-4 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-60 text-white text-xs font-semibold rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    <span>
                      {editingDoc ? 'Salvar Atualização / Renovação' : 'Salvar no Dossiê'}
                    </span>
                  </button>
                </form>
              </div>
            </div>

            {/* Right Column: Documents List */}
            <div className="lg:col-span-7 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                  Documentos Cadastrados ({docs.length})
                </h4>
                <span className="text-[11px] text-neutral-500">
                  Alerta configurado para {warningDays} dias antes
                </span>
              </div>

              {sortedDocs.length === 0 ? (
                <div className="border border-dashed border-neutral-300 rounded-lg p-10 text-center">
                  <FileText className="w-7 h-7 text-neutral-300 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-neutral-700">
                    Nenhum documento anexado ainda
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-1 max-w-xs mx-auto">
                    Use o checklist acima ou o formulário ao lado para subir RG, CPF, Cartão de Vacina, ASO e Certificados NR.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-neutral-200 border border-neutral-200 rounded-lg bg-white overflow-hidden">
                  {sortedDocs.map((doc) => {
                    const meta = getCategoryMeta(doc.category);
                    const ev = evaluateExpiration(doc.expiresAt, warningDays);
                    const isImage = doc.mimeType?.startsWith('image/');
                    const isBusy = busyDocId === doc.id || loadingPreviewId === doc.id;

                    return (
                      <div
                        key={doc.id}
                        className="p-3.5 hover:bg-neutral-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0 flex items-start gap-3">
                          <div className="w-8 h-8 rounded-md bg-neutral-100 border border-neutral-200 flex items-center justify-center shrink-0 mt-0.5">
                            {isImage ? (
                              <ImageIcon className="w-4 h-4 text-neutral-600" />
                            ) : (
                              <FileText className="w-4 h-4 text-neutral-600" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="text-xs font-semibold text-neutral-900">
                                {doc.title}
                              </span>
                              <span className="text-[11px] text-neutral-500">
                                · {meta.shortLabel}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 mt-1 text-[11px]">
                              <span
                                className={`font-semibold inline-flex items-center gap-1 ${
                                  ev.status === 'expired'
                                    ? 'text-red-600'
                                    : ev.status === 'expiring_soon'
                                      ? 'text-amber-600'
                                      : ev.status === 'valid'
                                        ? 'text-emerald-700'
                                        : 'text-neutral-400'
                                }`}
                              >
                                <Calendar className="w-3 h-3" />
                                {ev.label}
                              </span>
                              {doc.issuedAt && (
                                <span className="text-neutral-500 font-mono tabular-nums">
                                  · Emissão {formatIsoDateBR(doc.issuedAt)}
                                </span>
                              )}
                              {doc.hasFile ? (
                                <span className="text-neutral-500 font-mono tabular-nums truncate max-w-[180px]">
                                  · {formatFileSize(doc.fileSize)}
                                </span>
                              ) : (
                                <span className="text-neutral-400">· Sem arquivo anexado</span>
                              )}
                            </div>

                            {doc.notes && (
                              <p className="text-[11px] text-neutral-500 mt-1 line-clamp-2">
                                {doc.notes}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                          {doc.hasFile && (
                            <>
                              <button
                                type="button"
                                onClick={() => handlePreview(doc)}
                                disabled={isBusy}
                                className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded transition-colors cursor-pointer"
                                title="Visualizar anexo"
                              >
                                {loadingPreviewId === doc.id ? (
                                  <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                  <Eye className="w-4 h-4" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadSingle(doc)}
                                disabled={isBusy}
                                className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded transition-colors cursor-pointer"
                                title="Baixar arquivo"
                              >
                                <Download className="w-4 h-4" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => startEditDoc(doc)}
                            disabled={isBusy}
                            className="p-1.5 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded transition-colors cursor-pointer"
                            title="Editar ou renovar validade"
                          >
                            <RefreshCw className="w-4 h-4" />
                          </button>

                          {confirmDeleteId === doc.id ? (
                            <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded px-1.5 py-0.5 ml-1">
                              <button
                                type="button"
                                onClick={() => handleDeleteDoc(doc)}
                                disabled={isBusy}
                                className="p-0.5 text-red-700 hover:text-red-900 cursor-pointer"
                                title="Confirmar exclusão"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="p-0.5 text-neutral-500 hover:text-neutral-800 cursor-pointer"
                                title="Cancelar"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(doc.id)}
                              disabled={isBusy}
                              className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                              title="Excluir registro"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Inline File Preview Overlay (No window.open) */}
      {previewDoc && (
        <div className="fixed inset-0 z-[60] bg-neutral-950/75 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl w-full max-w-4xl h-[85vh] flex flex-col overflow-hidden border border-neutral-200">
            <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between bg-neutral-50">
              <div className="min-w-0">
                <div className="text-xs font-bold text-neutral-900 truncate">
                  {previewDoc.doc.title}
                </div>
                <div className="text-[11px] text-neutral-500 font-mono truncate">
                  {previewDoc.doc.fileName}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDownloadSingle(previewDoc.doc)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-neutral-700 bg-white border border-neutral-300 hover:bg-neutral-50 rounded-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Baixar</span>
                </button>
                <button
                  type="button"
                  onClick={closePreview}
                  className="p-1.5 text-neutral-500 hover:text-neutral-900 hover:bg-neutral-200/70 rounded cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 bg-neutral-100 flex items-center justify-center overflow-auto p-3">
              {previewDoc.mimeType.startsWith('image/') ? (
                <img
                  src={previewDoc.url}
                  alt={previewDoc.doc.title}
                  className="max-w-full max-h-full object-contain rounded shadow-sm bg-white"
                />
              ) : (
                <iframe
                  src={previewDoc.url}
                  title={previewDoc.doc.title}
                  className="w-full h-full bg-white rounded border border-neutral-200"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
