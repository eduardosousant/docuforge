import React, { useState } from 'react';
import { 
  BookTemplate, 
  Plus, 
  Search, 
  Code, 
  Eye, 
  Check, 
  Sparkles, 
  FileText, 
  HelpCircle,
  Copy,
  Upload,
  Info,
  Sliders
} from 'lucide-react';
import { DocumentTemplate, TemplateCategory } from '../types';
import { extractVariables } from '../utils/documentEngine';

interface TemplateManagerProps {
  templates: DocumentTemplate[];
  onSaveTemplate: (newTemplate: DocumentTemplate) => void;
  onOpenImportModal: () => void;
}

export const TemplateManager: React.FC<TemplateManagerProps> = ({
  templates,
  onSaveTemplate,
  onOpenImportModal,
}) => {
  const [selectedTemplate, setSelectedTemplate] = useState<DocumentTemplate>(templates[0]);
  const [isEditing, setIsEditing] = useState(false);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Todos');

  // Form state for creating/editing a custom template
  const [editTitle, setEditTitle] = useState('');
  const [editCategory, setEditCategory] = useState<TemplateCategory>('Contratos');
  const [editDescription, setEditDescription] = useState('');
  const [editContent, setEditContent] = useState('');

  const commonVariables = [
    { token: '{{trabalhador_nome}}', label: 'Nome do Trabalhador / Colaborador' },
    { token: '{{trabalhador_cargo}}', label: 'Cargo / Função do Trabalhador' },
    { token: '{{trabalhador_setor}}', label: 'Setor Operacional' },
    { token: '{{trabalhador_admissao}}', label: 'Data de Admissão' },
    { token: '{{TABELA_EPI_DINAMICA}}', label: 'Tabela de EPIs (com C.A.)' },
    { token: '{{cliente_nome}}', label: 'Razão Social / Nome do Cliente' },
    { token: '{{cliente_documento}}', label: 'CNPJ ou CPF do Cliente' },
    { token: '{{cliente_endereco_completo}}', label: 'Endereço Completo do Cliente' },
    { token: '{{cliente_representante}}', label: 'Representante Legal do Cliente' },
    { token: '{{empresa_nome}}', label: 'Nome da Sua Empresa' },
    { token: '{{empresa_cnpj}}', label: 'CNPJ da Sua Empresa' },
    { token: '{{numero_documento}}', label: 'Número de Protocolo' },
    { token: '{{valor_total_formatado}}', label: 'Valor Formatado (R$)' },
    { token: '{{valor_total_extenso}}', label: 'Valor por Extenso' },
    { token: '{{data_extenso}}', label: 'Data Atual por Extenso' },
    { token: '{{foro_comarca}}', label: 'Comarca / Foro' },
  ];

  const handleStartCreate = () => {
    setEditTitle('Novo Modelo Personalizado');
    setEditCategory('Contratos');
    setEditDescription('Modelo personalizado criado com campos dinâmicos integrados ao banco.');
    setEditContent(`<div class="space-y-4 text-xs text-neutral-800">
  <h1 class="text-lg font-bold text-center uppercase">{{empresa_nome}}</h1>
  <p class="text-center text-neutral-500">Documento Oficial Nº {{numero_documento}}</p>

  <p>Pelo presente instrumento, a empresa <strong>{{empresa_nome}}</strong> (CNPJ {{empresa_cnpj}}) declara perante o tomador <strong>{{cliente_nome}}</strong> (Doc: {{cliente_documento}}), localizado em {{cliente_endereco_completo}}, o que segue:</p>

  <p><strong>Cláusula 1ª:</strong> O valor total acordado é de <strong>{{valor_total_formatado}}</strong> ({{valor_total_extenso}}).</p>

  <p class="text-right pt-6">{{empresa_cidade}}, {{data_extenso}}.</p>
</div>`);
    setIsEditing(true);
  };

  const handleInsertToken = (token: string) => {
    setEditContent((prev) => prev + ` ${token} `);
  };

  const handleSave = () => {
    if (!editTitle.trim() || !editContent.trim()) return;

    const detectedVars = extractVariables(editContent);

    const newTemplate: DocumentTemplate = {
      id: `custom-tpl-${Date.now()}`,
      title: editTitle,
      category: editCategory,
      description: editDescription,
      version: '1.0',
      content: editContent,
      variables: detectedVars,
      headerStyle: 'moderno',
      isCustom: true,
      updatedAt: new Date().toISOString().split('T')[0],
    };

    onSaveTemplate(newTemplate);
    setSelectedTemplate(newTemplate);
    setIsEditing(false);
  };

  const filteredTemplates = templates.filter((t) => {
    const matchesCat = categoryFilter === 'Todos' || t.category === categoryFilter;
    const matchesQuery = t.title.toLowerCase().includes(search.toLowerCase()) ||
                         t.description.toLowerCase().includes(search.toLowerCase());
    return matchesCat && matchesQuery;
  });

  return (
    <div className="space-y-6">
      {/* Notice answering user's question directly */}
      <div className="bg-neutral-100 border border-neutral-300 rounded p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs text-neutral-800">
        <div className="flex items-start gap-2.5">
          <Info className="w-4 h-4 text-neutral-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5">
            <p className="font-semibold text-neutral-900">
              Precisa encaminhar os modelos da sua empresa?
            </p>
            <p className="text-neutral-600 leading-relaxed">
              <strong>Não é obrigatório:</strong> O sistema já conta com uma biblioteca completa de 6 modelos predefinidos de alta precisão jurídica e técnica (Contratos, Propostas, Laudos, Recibos, etc.). Porém, se você já possui modelos próprios em Word, PDF ou texto, você pode colá-los ou importá-los diretamente aqui com facilidade!
            </p>
          </div>
        </div>

        <button
          onClick={onOpenImportModal}
          className="px-3.5 py-1.5 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors whitespace-nowrap self-start md:self-auto shrink-0 shadow-xs"
        >
          Colar / Importar Meus Modelos
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-neutral-900">
            Biblioteca de Modelos & Marcadores Dinâmicos
          </h2>
          <p className="text-xs text-neutral-500">
            Gerencie modelos estruturados e configure variáveis automáticas como {'{{cliente_nome}}'} e {'{{valor_total}}'}.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleStartCreate}
            className="px-3 py-1.5 text-xs font-medium text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Criar Modelo Novo</span>
          </button>
        </div>
      </div>

      {isEditing ? (
        /* Create / Edit Custom Template Form */
        <div className="bg-white border border-neutral-200 rounded p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200">
            <h3 className="text-sm font-bold text-neutral-900">
              Editor de Modelo Personalizado
            </h3>
            <button
              onClick={() => setIsEditing(false)}
              className="text-xs text-neutral-500 hover:text-neutral-900"
            >
              Cancelar
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-1">
              <label className="font-semibold text-neutral-700">Título do Modelo</label>
              <input
                type="text"
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                placeholder="Ex: Contrato de Manutenção Predial"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-neutral-700">Categoria</label>
              <select
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value as TemplateCategory)}
                className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900 bg-white"
              >
                <option value="SST & EPI">SST & EPI (Normas Regulamentadoras)</option>
                <option value="Contratos">Contratos</option>
                <option value="Propostas">Propostas</option>
                <option value="Financeiro">Financeiro</option>
                <option value="Técnico">Técnico</option>
                <option value="Operacional">Operacional</option>
                <option value="Declarações">Declarações</option>
              </select>
            </div>

            <div className="md:col-span-2 space-y-1">
              <label className="font-semibold text-neutral-700">Descrição do Objetivo do Modelo</label>
              <input
                type="text"
                value={editDescription}
                onChange={(e) => setEditDescription(e.target.value)}
                className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
                placeholder="Breve resumo da finalidade deste documento..."
              />
            </div>
          </div>

          {/* Variables Quick Bar */}
          <div className="p-3 bg-neutral-50 border border-neutral-200 rounded space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-neutral-700 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-neutral-500" />
                Clique para inserir variáveis automáticas do banco:
              </span>
              <span className="text-[11px] text-neutral-500">Mapeamento em tempo real</span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {commonVariables.map((v) => (
                <button
                  key={v.token}
                  type="button"
                  onClick={() => handleInsertToken(v.token)}
                  className="px-2 py-1 bg-white border border-neutral-300 hover:border-neutral-900 rounded text-[11px] font-mono text-neutral-800 transition-colors flex items-center gap-1"
                  title={v.label}
                >
                  <span>{v.token}</span>
                  <span className="text-[10px] text-neutral-400">({v.label.split(' ')[0]})</span>
                </button>
              ))}
            </div>
          </div>

          {/* Content Editor */}
          <div className="space-y-1">
            <label className="font-semibold text-neutral-700 text-xs flex items-center justify-between">
              <span>Conteúdo do Modelo (HTML / Texto Estruturado)</span>
              <span className="text-[11px] font-normal text-neutral-500 font-mono">
                {extractVariables(editContent).length} variáveis detectadas
              </span>
            </label>
            <textarea
              rows={14}
              value={editContent}
              onChange={(e) => setEditContent(e.target.value)}
              className="w-full font-mono text-xs border border-neutral-300 rounded p-3 bg-white focus:outline-neutral-900 leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              onClick={() => setIsEditing(false)}
              className="px-4 py-2 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 rounded transition-colors"
            >
              Cancelar
            </button>
            <button
              onClick={handleSave}
              className="px-5 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors"
            >
              Salvar Modelo na Biblioteca
            </button>
          </div>
        </div>
      ) : (
        /* Regular Template Browser View */
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Template List */}
          <div className="bg-white border border-neutral-200 rounded p-4 space-y-3">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Filtrar modelos..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs border border-neutral-300 rounded bg-white w-full focus:outline-neutral-900"
              />
            </div>

            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {filteredTemplates.map((tpl) => {
                const isSelected = selectedTemplate?.id === tpl.id;
                return (
                  <div
                    key={tpl.id}
                    onClick={() => setSelectedTemplate(tpl)}
                    className={`p-3 rounded border text-left cursor-pointer transition-all ${
                      isSelected
                        ? 'border-neutral-900 bg-neutral-50 ring-1 ring-neutral-900'
                        : 'border-neutral-200 hover:border-neutral-300'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[11px] text-neutral-500">
                      <span>{tpl.category}</span>
                      <span className="font-mono text-[10px]">v{tpl.version}</span>
                    </div>
                    <p className="text-xs font-bold text-neutral-900 mt-0.5">
                      {tpl.title}
                    </p>
                    <p className="text-[11px] text-neutral-500 line-clamp-2 mt-1">
                      {tpl.description}
                    </p>
                    <div className="mt-2 pt-2 border-t border-neutral-100 flex items-center justify-between text-[10px] text-neutral-400 font-mono">
                      <span>{tpl.variables.length} variáveis</span>
                      <span>Atualizado em {tpl.updatedAt}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Template Inspector Details */}
          <div className="lg:col-span-2 bg-white border border-neutral-200 rounded p-5 space-y-4">
            <div className="flex items-start justify-between pb-3 border-b border-neutral-200">
              <div>
                <span className="text-[11px] text-neutral-500 uppercase tracking-wider font-semibold">
                  {selectedTemplate.category} · Versão {selectedTemplate.version}
                </span>
                <h3 className="text-base font-bold text-neutral-900 mt-0.5">
                  {selectedTemplate.title}
                </h3>
                <p className="text-xs text-neutral-600 mt-1">
                  {selectedTemplate.description}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setEditTitle(selectedTemplate.title);
                    setEditCategory(selectedTemplate.category);
                    setEditDescription(selectedTemplate.description);
                    setEditContent(selectedTemplate.content);
                    setIsEditing(true);
                  }}
                  className="px-3 py-1.5 text-xs font-medium text-neutral-700 bg-neutral-100 hover:bg-neutral-200 border border-neutral-200 rounded"
                >
                  Clonar / Editar
                </button>
              </div>
            </div>

            {/* Variables Integrated in this template */}
            <div>
              <span className="text-xs font-semibold text-neutral-700 block mb-2">
                Campos Dinâmicos Mapeados neste Modelo ({selectedTemplate.variables.length}):
              </span>
              <div className="flex flex-wrap gap-1.5">
                {selectedTemplate.variables.map((v) => (
                  <span
                    key={v}
                    className="font-mono text-[11px] text-neutral-700 bg-neutral-100 px-2 py-0.5 rounded border border-neutral-200"
                  >
                    {`{{${v}}}`}
                  </span>
                ))}
              </div>
            </div>

            {/* Template Source Preview */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-neutral-500">
                <span className="font-semibold text-neutral-700">Estrutura Interna do Modelo:</span>
                <span className="font-mono text-[11px]">Padronização A4</span>
              </div>
              <div className="border border-neutral-200 rounded bg-neutral-50/70 p-4 max-h-[380px] overflow-y-auto">
                <pre className="font-mono text-xs text-neutral-700 whitespace-pre-wrap leading-relaxed">
                  {selectedTemplate.content}
                </pre>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
