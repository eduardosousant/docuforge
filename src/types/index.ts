export type EmployeeDocumentCategory =
  | 'rg_cnh'
  | 'cpf'
  | 'comprovante_residencia'
  | 'cartao_vacina'
  | 'aso'
  | 'certificado_nr'
  | 'ctps'
  | 'titulo_eleitor_pis'
  | 'foto_3x4'
  | 'outros';

export interface EmployeeDocument {
  id: string;
  clientId: string;
  category: EmployeeDocumentCategory;
  title: string;
  fileName?: string;
  mimeType?: string;
  fileSize?: number;
  hasFile: boolean;
  issuedAt?: string; // YYYY-MM-DD
  expiresAt?: string; // YYYY-MM-DD
  notes?: string;
  uploadedAt: string; // ISO string
}

export interface ClientRecord {
  id: string;
  companyId?: string; // Vínculo da empresa empregadora
  name: string; // Razão Social ou Nome Completo do Trabalhador/Empresa
  tradeName?: string; // Nome Fantasia ou Apelido
  documentType: 'CNPJ' | 'CPF';
  documentNumber: string; // CNPJ ou CPF formatado
  stateRegistration?: string; // Inscrição Estadual ou RG
  rg?: string; // Registro Geral / RG do Colaborador
  ctps?: string; // Carteira de Trabalho e Previdência Social / Série
  employeeCode?: string; // Matrícula ou Registro do Funcionário
  email: string;
  phone: string;
  address: {
    street: string;
    number: string;
    complement?: string;
    neighborhood: string;
    city: string;
    state: string; // UF (SP, RJ, MT, etc.)
    zipCode: string; // CEP
  };
  legalRepresentative: string;
  representativeRole: string;
  representativeCpf: string;
  profession?: string; // Profissão (ex: Autônomo, Engenheiro, Técnico)
  sector?: string; // Setor / Departamento (ex: Operações, Meio Ambiente, Produção)
  jobRole?: string; // Cargo / Função (ex: Auxiliar de Produção e Monitoramento Ambiental)
  admissionDate?: string; // Data de Admissão (ex: 23/03/2026)
  isEmployee?: boolean; // Se é colaborador interno da empresa
  documents?: EmployeeDocument[]; // Dossiê de documentos pessoais, vacinas, ASO e certificados
  status: 'Ativo' | 'Pendente' | 'Inativo';
  createdAt: string;
}

export interface EpiItem {
  id: string;
  dataEntrega: string;
  quantidade: string;
  descricao: string;
  caNumber: string; // Número do C.A. (Certificado de Aprovação)
}

export interface CompanyProfile {
  id: string;
  name: string; // Razão Social Oficial
  tradeName: string; // Nome Fantasia
  cnpj: string; // CNPJ formatado
  stateRegistration: string; // Inscrição Estadual
  email: string;
  phone: string;
  website: string;
  address: {
    street: string;
    number: string;
    complement?: string;
    neighborhood: string;
    city: string;
    state: string;
    zipCode: string;
  };
  signatureName: string;
  signatureRole: string;
  signatureDocument: string;
  bankName: string;
  bankAgency: string;
  bankAccount: string;
  pixKey: string;
  logoUrl?: string; // URL ou SVG/ícone da logo (base64 DataURL ou link)
  logoHeight?: 'sm' | 'md' | 'lg' | 'xl'; // Altura do logotipo: sm(36px), md(48px), lg(64px), xl(80px)
  logoPosition?: 'left' | 'center'; // Alinhamento no cabeçalho
  headerStyle?: 'oficial' | 'moderno' | 'classico' | 'minimalista';
  primaryColor?: string; // Cor institucional
  tagline?: string; // Slogan impresso no cabeçalho
  isDefault?: boolean; // Se é a empresa selecionada por padrão
  createdAt?: string;
}

export interface ServiceItem {
  id: string;
  code: string;
  name: string;
  description: string;
  unit: string;
  unitPrice: number;
  category: string;
}

export type TemplateCategory = 
  | 'SST & EPI'
  | 'Contratos'
  | 'Propostas'
  | 'Financeiro'
  | 'Técnico'
  | 'Declarações'
  | 'Operacional';

export interface DocumentTemplate {
  id: string;
  title: string;
  category: TemplateCategory;
  description: string;
  version: string;
  content: string; // HTML/Markdown with {{variables}}
  variables: string[]; // List of extracted placeholder names
  requiresItemsTable?: boolean;
  requiresEpiTable?: boolean;
  defaultValidityDays?: number;
  headerStyle: 'moderno' | 'classico' | 'oficial' | 'minimalista';
  isCustom?: boolean;
  updatedAt: string;
}

export interface GeneratedDocument {
  id: string;
  documentNumber: string;
  templateId: string;
  templateTitle: string;
  category: TemplateCategory;
  clientId: string;
  clientName: string;
  clientDocument: string;
  generatedAt: string;
  status: 'Gerado' | 'Assinado' | 'Exportado';
  variablesUsed: Record<string, string>;
  items?: {
    item: ServiceItem;
    quantity: number;
    total: number;
  }[];
  totalValue?: number;
  renderedHtml: string;
}

export type UserRole = 'admin' | 'operator';

export interface AppUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  active: boolean;
  createdAt: string;
}

export interface AppSettings {
  expirationWarningDays: number;
}

export type NavigationTab = 
  | 'generator'
  | 'batch'
  | 'templates'
  | 'database'
  | 'history'
  | 'users';

