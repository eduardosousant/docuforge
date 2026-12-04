import React, { useState, useRef } from 'react';
import { 
  X, 
  Upload, 
  Image as ImageIcon, 
  Link as LinkIcon, 
  Trash2, 
  Check, 
  Sparkles, 
  Eye, 
  HardHat, 
  ShieldCheck,
  CheckCircle2,
  Sliders,
  Maximize2
} from 'lucide-react';
import { CompanyProfile } from '../types';

interface CompanyLogoModalProps {
  isOpen: boolean;
  onClose: () => void;
  company: CompanyProfile;
  onUpdateCompany: (company: CompanyProfile) => void;
}

// Built-in vector presets as DataURIs (self-contained, crisp SVG, prints perfectly)
export const LOGO_PRESETS = [
  {
    id: 'mbros-ambiental',
    title: 'M Bros Consultoria Ambiental',
    subtitle: 'Emblema Verde Natureza & Monitoramento',
    dataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60" width="240" height="60"><rect width="240" height="60" rx="8" fill="%23ffffff"/><g transform="translate(6, 6)"><circle cx="24" cy="24" r="22" fill="%23065f46"/><path d="M24 10 C16 18 14 28 24 38 C34 28 32 18 24 10 Z" fill="%2334d399"/><path d="M18 24 C22 28 26 28 30 24" stroke="%23ffffff" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M24 15 L24 33" stroke="%23065f46" stroke-width="2" stroke-linecap="round"/></g><text x="62" y="27" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="16" fill="%23064e3b" letter-spacing="1">M BROS</text><text x="62" y="42" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="9" fill="%23059669" letter-spacing="1.5">CONSULTORIA AMBIENTAL</text></svg>`,
  },
  {
    id: 'sst-seguranca',
    title: 'Segurança & Saúde no Trabalho',
    subtitle: 'Escudo NR-01 & NR-06 CIPA',
    dataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60" width="240" height="60"><rect width="240" height="60" rx="8" fill="%23ffffff"/><g transform="translate(6, 6)"><path d="M24 4 L40 10 L40 24 C40 34 32 42 24 44 C16 42 8 34 8 24 L8 10 Z" fill="%23047857"/><path d="M20 20 L28 20 M24 16 L24 24" stroke="%23ffffff" stroke-width="3" stroke-linecap="round"/></g><text x="58" y="26" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="15" fill="%23111827" letter-spacing="0.5">SST OCUPACIONAL</text><text x="58" y="41" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="8.5" fill="%23047857" letter-spacing="1.5">NR-01 %26 NR-06 OFICIAL</text></svg>`,
  },
  {
    id: 'engenharia-tecnica',
    title: 'Engenharia & Soluções Técnicas',
    subtitle: 'Símbolo Geométrico de Precisão',
    dataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60" width="240" height="60"><rect width="240" height="60" rx="8" fill="%23ffffff"/><g transform="translate(6, 6)"><rect x="6" y="6" width="36" height="36" rx="6" fill="%230f172a"/><path d="M14 24 L24 14 L34 24 L24 34 Z" stroke="%2338bdf8" stroke-width="3" fill="none"/><circle cx="24" cy="24" r="4" fill="%2338bdf8"/></g><text x="58" y="27" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="15" fill="%230f172a" letter-spacing="1">ENGENHARIA</text><text x="58" y="42" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="9" fill="%2364748b" letter-spacing="1.2">TECNOLOGIA %26 LAUDOS</text></svg>`,
  },
  {
    id: 'corporativo-oficial',
    title: 'Institucional Corporativo',
    subtitle: 'Monograma Minimalista Oficial',
    dataUri: `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 60" width="240" height="60"><rect width="240" height="60" rx="8" fill="%23ffffff"/><g transform="translate(6, 6)"><circle cx="24" cy="24" r="21" fill="none" stroke="%23171717" stroke-width="2.5"/><text x="24" y="31" font-family="Georgia, serif" font-weight="bold" font-size="20" fill="%23171717" text-anchor="middle">§</text></g><text x="58" y="27" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="14" fill="%23171717" letter-spacing="1.5">DOCUFLOW PRO</text><text x="58" y="42" font-family="Arial, Helvetica, sans-serif" font-weight="700" font-size="8.5" fill="%23737373" letter-spacing="1">GESTÃO DOCUMENTAL</text></svg>`,
  }
];

export const CompanyLogoModal: React.FC<CompanyLogoModalProps> = ({
  isOpen,
  onClose,
  company,
  onUpdateCompany,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // Local state for edits
  const [logoUrl, setLogoUrl] = useState<string>(company.logoUrl || '');
  const [logoHeight, setLogoHeight] = useState<'sm' | 'md' | 'lg' | 'xl'>(company.logoHeight || 'md');
  const [logoPosition, setLogoPosition] = useState<'left' | 'center'>(company.logoPosition || 'left');
  const [activeTab, setActiveTab] = useState<'upload' | 'url' | 'presets'>('upload');
  const [urlInput, setUrlInput] = useState<string>('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isSuccessFeedback, setIsSuccessFeedback] = useState(false);

  if (!isOpen) return null;

  // Handle local image file upload and convert to base64 DataURL
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate size (max 3MB for base64 localStorage health)
    if (file.size > 3 * 1024 * 1024) {
      setUploadError('A imagem selecionada é muito grande (máximo 3MB). Por favor, selecione uma imagem otimizada.');
      return;
    }

    setUploadError(null);
    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (result) {
        setLogoUrl(result);
      }
    };
    reader.onerror = () => {
      setUploadError('Erro ao ler o arquivo de imagem.');
    };
    reader.readAsDataURL(file);
  };

  const handleApplyUrl = () => {
    if (!urlInput.trim()) return;
    setLogoUrl(urlInput.trim());
    setUrlInput('');
  };

  const handleSelectPreset = (uri: string) => {
    setLogoUrl(uri);
  };

  const handleRemoveLogo = () => {
    setLogoUrl('');
  };

  const handleSave = () => {
    const updated: CompanyProfile = {
      ...company,
      logoUrl: logoUrl.trim() || undefined,
      logoHeight,
      logoPosition,
    };
    onUpdateCompany(updated);
    setIsSuccessFeedback(true);
    setTimeout(() => {
      setIsSuccessFeedback(false);
      onClose();
    }, 600);
  };

  // Convert height key to numeric px for preview
  const heightPxMap = {
    sm: 36,
    md: 48,
    lg: 64,
    xl: 80,
  };
  const currentHeightPx = heightPxMap[logoHeight];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 overflow-y-auto no-print">
      <div className="bg-white rounded-lg shadow-xl border border-neutral-300 max-w-3xl w-full overflow-hidden my-6 animate-in fade-in zoom-in-95 duration-150">
        
        {/* Header */}
        <div className="p-4 bg-neutral-900 text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded bg-neutral-800 flex items-center justify-center">
              <ImageIcon className="w-4 h-4 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-sm font-bold flex items-center gap-2">
                <span>Personalizar Logotipo no Cabeçalho Oficial</span>
                <span className="text-[10px] font-normal bg-emerald-900/60 text-emerald-300 px-2 py-0.5 rounded border border-emerald-700/50">
                  {company.name}
                </span>
              </h3>
              <p className="text-[11px] text-neutral-400">
                O logotipo será inserido com nitidez no cabeçalho impresso dos documentos A4 e PDFs.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-neutral-400 hover:text-white p-1 rounded transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          
          {/* Method Selector Tabs */}
          <div className="flex gap-2 border-b border-neutral-200 pb-2">
            <button
              type="button"
              onClick={() => setActiveTab('upload')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold transition-all ${
                activeTab === 'upload'
                  ? 'bg-neutral-900 text-white shadow-xs'
                  : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Enviar Imagem do Dispositivo (PNG, JPG, SVG)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('presets')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold transition-all ${
                activeTab === 'presets'
                  ? 'bg-neutral-900 text-white shadow-xs'
                  : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Modelos Prontos (Presets SST & Ambiental)</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('url')}
              className={`flex items-center gap-1.5 px-3 py-2 rounded text-xs font-semibold transition-all ${
                activeTab === 'url'
                  ? 'bg-neutral-900 text-white shadow-xs'
                  : 'bg-neutral-100 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-200'
              }`}
            >
              <LinkIcon className="w-3.5 h-3.5" />
              <span>Inserir URL da Web</span>
            </button>
          </div>

          {/* TAB 1: FILE UPLOAD */}
          {activeTab === 'upload' && (
            <div className="space-y-3">
              <input 
                type="file" 
                ref={fileInputRef} 
                onChange={handleFileChange} 
                accept="image/png, image/jpeg, image/jpg, image/svg+xml, image/webp" 
                className="hidden" 
              />

              <div 
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-neutral-300 hover:border-neutral-900 bg-neutral-50/60 hover:bg-neutral-50 p-6 rounded-lg text-center cursor-pointer transition-colors space-y-2 group"
              >
                <div className="w-12 h-12 rounded-full bg-white border border-neutral-200 group-hover:border-neutral-900 mx-auto flex items-center justify-center text-neutral-600 group-hover:text-neutral-900 shadow-2xs transition-colors">
                  <Upload className="w-6 h-6" />
                </div>
                <div>
                  <p className="text-xs font-bold text-neutral-900">
                    Clique aqui para selecionar o logotipo no seu computador ou celular
                  </p>
                  <p className="text-[11px] text-neutral-500 mt-0.5">
                    Formatos suportados: PNG (fundo transparente recomendado), JPG, SVG ou WebP (até 3MB)
                  </p>
                </div>
              </div>

              {uploadError && (
                <p className="text-xs text-red-600 font-semibold bg-red-50 p-2 rounded border border-red-200">
                  {uploadError}
                </p>
              )}
            </div>
          )}

          {/* TAB 2: PRESETS */}
          {activeTab === 'presets' && (
            <div className="space-y-3">
              <p className="text-xs text-neutral-600">
                Selecione um dos logotipos vetoriais oficiais pré-configurados para a sua empresa:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {LOGO_PRESETS.map((preset) => {
                  const isSelected = logoUrl === preset.dataUri;
                  return (
                    <div
                      key={preset.id}
                      onClick={() => handleSelectPreset(preset.dataUri)}
                      className={`p-3 border rounded cursor-pointer transition-all flex flex-col justify-between gap-2.5 ${
                        isSelected 
                          ? 'border-neutral-900 bg-neutral-50 ring-1 ring-neutral-900' 
                          : 'border-neutral-200 bg-white hover:border-neutral-400'
                      }`}
                    >
                      <div className="h-14 bg-neutral-100/50 rounded flex items-center justify-center p-2 border border-neutral-100">
                        <img src={preset.dataUri} alt={preset.title} className="max-h-full max-w-full object-contain" />
                      </div>
                      <div className="flex items-center justify-between text-xs">
                        <div>
                          <p className="font-bold text-neutral-900 text-xs">{preset.title}</p>
                          <p className="text-[10px] text-neutral-500">{preset.subtitle}</p>
                        </div>
                        {isSelected && (
                          <span className="w-4 h-4 bg-neutral-900 text-white rounded-full flex items-center justify-center text-[10px]">
                            ✓
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: URL */}
          {activeTab === 'url' && (
            <div className="space-y-3">
              <label className="text-xs font-semibold text-neutral-700 block">
                Cole o link direto da imagem hospedada na web:
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  placeholder="https://suaempresa.com.br/logo.png"
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  className="flex-1 border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                />
                <button
                  type="button"
                  onClick={handleApplyUrl}
                  className="px-4 py-2 bg-neutral-900 text-white rounded text-xs font-semibold hover:bg-neutral-800"
                >
                  Carregar
                </button>
              </div>
            </div>
          )}

          {/* CONTROLS: SIZE & POSITION */}
          <div className="bg-neutral-50 border border-neutral-200 rounded p-3.5 space-y-3 text-xs">
            <div className="flex items-center justify-between border-b border-neutral-200 pb-2">
              <span className="font-bold text-neutral-900 flex items-center gap-1.5 uppercase text-[11px] tracking-wider">
                <Sliders className="w-3.5 h-3.5" />
                Ajustes de Exibição no Documento
              </span>

              {logoUrl && (
                <button
                  type="button"
                  onClick={handleRemoveLogo}
                  className="text-red-600 hover:text-red-700 flex items-center gap-1 text-[11px] font-semibold"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Remover Logotipo Atual</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Size options */}
              <div className="space-y-1.5">
                <label className="font-semibold text-neutral-700 block text-[11px]">
                  Tamanho / Altura da Logo no Cabeçalho:
                </label>
                <div className="grid grid-cols-4 gap-1.5">
                  {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setLogoHeight(sz)}
                      className={`py-1.5 px-2 text-center rounded border text-xs font-semibold transition-all ${
                        logoHeight === sz
                          ? 'bg-neutral-900 text-white border-neutral-900'
                          : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100'
                      }`}
                    >
                      {sz === 'sm' && '36px'}
                      {sz === 'md' && '48px (Padrão)'}
                      {sz === 'lg' && '64px'}
                      {sz === 'xl' && '80px'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Position options */}
              <div className="space-y-1.5">
                <label className="font-semibold text-neutral-700 block text-[11px]">
                  Alinhamento no Cabeçalho Oficial:
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setLogoPosition('left')}
                    className={`py-1.5 px-3 rounded border text-xs font-semibold transition-all ${
                      logoPosition === 'left'
                        ? 'bg-neutral-900 text-white border-neutral-900'
                        : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100'
                    }`}
                  >
                    À Esquerda (Padrão)
                  </button>
                  <button
                    type="button"
                    onClick={() => setLogoPosition('center')}
                    className={`py-1.5 px-3 rounded border text-xs font-semibold transition-all ${
                      logoPosition === 'center'
                        ? 'bg-neutral-900 text-white border-neutral-900'
                        : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-100'
                    }`}
                  >
                    Centralizado (Topo)
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* LIVE HEADER PREVIEW BOX */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-neutral-600">
              <span className="font-bold flex items-center gap-1.5 text-neutral-900 uppercase text-[11px] tracking-wider">
                <Eye className="w-3.5 h-3.5 text-neutral-700" />
                Pré-visualização do Cabeçalho A4 Oficial
              </span>
              <span className="text-[10px] text-neutral-500">
                Visual exato de impressão
              </span>
            </div>

            <div className="p-5 bg-white border-2 border-neutral-300 rounded shadow-xs">
              <header className={`pb-3 border-b-2 border-neutral-900 ${
                logoPosition === 'center' ? 'text-center' : 'flex items-start justify-between gap-4'
              }`}>
                {/* When Centered */}
                {logoPosition === 'center' ? (
                  <div className="space-y-2">
                    <div className="flex justify-center items-center">
                      {logoUrl ? (
                        <img
                          src={logoUrl}
                          alt={company.name}
                          style={{ height: `${currentHeightPx}px` }}
                          className="max-w-[320px] w-auto object-contain"
                        />
                      ) : (
                        <div className="w-12 h-12 bg-neutral-900 text-white rounded flex items-center justify-center font-bold text-lg font-mono mx-auto">
                          {company.name.charAt(0)}
                        </div>
                      )}
                    </div>
                    <div>
                      <h2 className="text-xs font-black tracking-tight text-neutral-900 uppercase">
                        {company.name}
                      </h2>
                      {company.tagline && (
                        <p className="text-[9px] text-neutral-500 italic">
                          {company.tagline}
                        </p>
                      )}
                      <p className="text-[10px] text-neutral-700 font-medium mt-0.5">
                        CNPJ: <span className="font-mono font-bold">{company.cnpj}</span> · {company.address.city}/{company.address.state}
                      </p>
                    </div>
                  </div>
                ) : (
                  /* When Left-aligned (standard) */
                  <>
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="shrink-0 flex items-center justify-center">
                        {logoUrl ? (
                          <img
                            src={logoUrl}
                            alt={company.name}
                            style={{ height: `${currentHeightPx}px` }}
                            className="max-w-[220px] w-auto object-contain"
                          />
                        ) : (
                          <div className="w-12 h-12 bg-neutral-900 text-white rounded flex items-center justify-center font-bold text-xl font-mono shadow-2xs">
                            {company.name.charAt(0)}
                          </div>
                        )}
                      </div>

                      <div className="min-w-0">
                        <h2 className="text-xs font-black tracking-tight text-neutral-900 uppercase truncate">
                          {company.name}
                        </h2>
                        {company.tagline && (
                          <p className="text-[9.5px] text-neutral-500 italic mt-0.5 truncate">
                            {company.tagline}
                          </p>
                        )}
                        <p className="text-[10px] text-neutral-700 font-medium mt-0.5">
                          CNPJ: <span className="font-mono font-bold text-neutral-900">{company.cnpj}</span> · {company.address.city}/{company.address.state}
                        </p>
                      </div>
                    </div>

                    <div className="text-right text-[10px] space-y-0.5 shrink-0 pl-3 border-l-2 border-neutral-200">
                      <span className="text-[8.5px] uppercase tracking-wider text-neutral-500 font-bold block">
                        Controle Oficial
                      </span>
                      <p className="font-mono font-extrabold text-neutral-900 text-xs">
                        EPI-2026-0042
                      </p>
                      <p className="text-neutral-500">{company.phone}</p>
                    </div>
                  </>
                )}
              </header>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 bg-neutral-50 border-t border-neutral-200 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-neutral-600 hover:text-neutral-900 transition-colors"
          >
            Cancelar
          </button>

          <button
            type="button"
            onClick={handleSave}
            className="px-6 py-2 bg-neutral-900 text-white hover:bg-neutral-800 text-xs font-bold rounded flex items-center gap-1.5 transition-colors shadow-xs"
          >
            {isSuccessFeedback ? (
              <>
                <Check className="w-4 h-4 text-emerald-400" />
                <span>Logotipo Aplicado com Sucesso!</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Salvar e Aplicar no Cabeçalho Oficial</span>
              </>
            )}
          </button>
        </div>

      </div>
    </div>
  );
};
