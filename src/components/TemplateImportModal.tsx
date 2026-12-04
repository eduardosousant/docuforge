import React, { useState } from 'react';
import { 
  UploadCloud, 
  Sparkles, 
  Check, 
  HelpCircle, 
  FileText, 
  Sliders, 
  AlertCircle,
  FileCode
} from 'lucide-react';
import { DocumentTemplate, TemplateCategory } from '../types';
import { extractVariables } from '../utils/documentEngine';

interface TemplateImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (template: DocumentTemplate) => void;
}

export const TemplateImportModal: React.FC<TemplateImportModalProps> = ({
  isOpen,
  onClose,
  onImport,
}) => {
  if (!isOpen) return null;

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TemplateCategory>('Contratos');
  const [description, setDescription] = useState('');
  const [pastedText, setPastedText] = useState('');
  const [autoDetectNotice, setAutoDetectNotice] = useState<string | null>(null);

  // Helper sample models they can try
  const loadExampleContract = () => {
    setTitle('Contrato Padrão de Consultoria e Auditoria');
    setCategory('Contratos');
    setDescription('Minuta contratual padrão com objeto técnico, obrigações e foro.');
    setPastedText(`<div class="space-y-4 text-xs text-neutral-800 leading-relaxed">
  <div class="text-center pb-3 border-b border-neutral-300">
    <h1 class="text-lg font-bold uppercase text-neutral-900">Contrato de Prestação de Serviços</h1>
    <p class="text-[11px] text-neutral-500">Protocolo: {{numero_documento}}</p>
  </div>

  <p>Pelo presente instrumento particular, a <strong>{{empresa_nome}}</strong>, inscrita no CNPJ {{empresa_cnpj}}, e o tomador <strong>{{cliente_nome}}</strong>, inscrito no {{cliente_tipo_documento}} {{cliente_documento}}, com endereço em {{cliente_endereco_completo}}, celebram o presente acordo sob as cláusulas:</p>

  <p><strong>1. Objeto:</strong> Prestação de assessoria técnica continuada conforme alinhamento prévio.</p>
  <p><strong>2. Remuneração:</strong> O valor global é de <strong>{{valor_total_formatado}}</strong> ({{valor_total_extenso}}).</p>
  <p><strong>3. Vigência:</strong> 12 meses a contar da assinatura.</p>
  <p><strong>4. Foro:</strong> Comarca de {{cliente_cidade}} - {{cliente_estado}}.</p>

  <div class="pt-6 text-right">
    <p>{{data_extenso}}.</p>
  </div>
</div>`);
  };

  const handleAutoConvertVariables = () => {
    if (!pastedText) return;

    let converted = pastedText;
    let count = 0;

    // Smart replacement of common patterns if present
    const patterns = [
      { regex: /\[NOME DO CLIENTE\]|\[RAZÃO SOCIAL\]/gi, rep: '{{cliente_nome}}' },
      { regex: /\[CNPJ\]|\[CPF\]|\[DOCUMENTO\]/gi, rep: '{{cliente_documento}}' },
      { regex: /\[ENDEREÇO\]|\[ENDERECO\]/gi, rep: '{{cliente_endereco_completo}}' },
      { regex: /\[REPRESENTANTE\]/gi, rep: '{{cliente_representante}}' },
      { regex: /\[VALOR\]|\[VALOR TOTAL\]/gi, rep: '{{valor_total_formatado}}' },
      { regex: /\[DATA\]|\[DATA ATUAL\]/gi, rep: '{{data_extenso}}' },
      { regex: /\[CIDADE\]/gi, rep: '{{cliente_cidade}}' },
    ];

    patterns.forEach(({ regex, rep }) => {
      const matches = converted.match(regex);
      if (matches) {
        count += matches.length;
        converted = converted.replace(regex, rep);
      }
    });

    setPastedText(converted);
    setAutoDetectNotice(`${count} marcadores foram convertidos automaticamente em variáveis de banco de dados.`);
    setTimeout(() => setAutoDetectNotice(null), 4000);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !pastedText.trim()) return;

    const detectedVars = extractVariables(pastedText);

    const newTemplate: DocumentTemplate = {
      id: `imported-${Date.now()}`,
      title: title.trim(),
      category,
      description: description.trim() || 'Modelo importado pelo usuário para automação com banco de dados.',
      version: '1.0',
      content: pastedText,
      variables: detectedVars,
      headerStyle: 'moderno',
      isCustom: true,
      updatedAt: new Date().toISOString().split('T')[0],
    };

    onImport(newTemplate);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-neutral-900/50 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-lg border border-neutral-300 shadow-2xl max-w-2xl w-full p-6 space-y-4 max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between pb-3 border-b border-neutral-200">
          <div>
            <span className="text-[11px] font-semibold text-neutral-500 uppercase tracking-wider">
              Orientações de Integração
            </span>
            <h2 className="text-base font-bold text-neutral-900">
              Precisa encaminhar os modelos da sua empresa?
            </h2>
          </div>
          <button
            onClick={onClose}
            className="text-neutral-400 hover:text-neutral-900 text-xs p-1"
          >
            ✕ Fechar
          </button>
        </div>

        {/* Answer card */}
        <div className="p-3.5 bg-neutral-50 border border-neutral-200 rounded text-xs space-y-2">
          <p className="text-neutral-800 font-medium">
            <strong>Resposta do Sistema:</strong> Não é obrigatório nos enviar seus modelos para começar, pois o sistema já vem com <strong>6 modelos completos e homologados</strong> (Contratos, Propostas, Laudos, Recibos, NDAs e OSs).
          </p>
          <p className="text-neutral-600 leading-relaxed">
            Porém, <strong>se você já tem as minutas ou contratos oficiais da sua empresa</strong>, você pode simplesmente colar o texto abaixo ou usar as variáveis {'{{cliente_nome}}'}, {'{{valor_total}}'} etc. O sistema passa a utilizar os seus modelos imediatamente!
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-neutral-800">
              Cadastrar ou Colar Modelo Próprio:
            </span>
            <button
              type="button"
              onClick={loadExampleContract}
              className="text-neutral-700 hover:text-neutral-900 underline text-[11px]"
            >
              Carregar Exemplo de Demonstração
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-neutral-700">Título do Documento *</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ex: Contrato de Manutenção ou Proposta Padrão"
                className="w-full border border-neutral-300 rounded p-2 text-xs focus:outline-neutral-900"
              />
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-neutral-700">Categoria</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as TemplateCategory)}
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
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="font-semibold text-neutral-700">
                Texto / Cláusulas do Modelo (Aceita texto puro ou formatação HTML):
              </label>
              <button
                type="button"
                onClick={handleAutoConvertVariables}
                className="text-neutral-700 hover:text-neutral-900 underline text-[11px] font-medium"
                title="Converte [NOME DO CLIENTE] em {{cliente_nome}}"
              >
                Auto-Converter Marcadores [Exemplo]
              </button>
            </div>

            {autoDetectNotice && (
              <p className="text-[11px] text-emerald-700 font-semibold">
                ✓ {autoDetectNotice}
              </p>
            )}

            <textarea
              rows={8}
              required
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Cole aqui o texto do seu contrato ou documento. Onde houver dados que mudam, use: {{cliente_nome}}, {{cliente_documento}}, {{valor_total_formatado}}, {{data_extenso}}..."
              className="w-full font-mono text-xs border border-neutral-300 rounded p-3 bg-white focus:outline-neutral-900 leading-relaxed"
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-neutral-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-neutral-600 hover:text-neutral-900"
            >
              Cancelar
            </button>

            <button
              type="submit"
              className="px-5 py-2 text-xs font-semibold text-white bg-neutral-900 hover:bg-neutral-800 rounded transition-colors shadow-xs"
            >
              Integrar Modelo ao Sistema
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
