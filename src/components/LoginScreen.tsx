import React, { useState } from 'react';
import {
  FileText,
  Lock,
  Mail,
  User,
  Eye,
  EyeOff,
  ShieldCheck,
  AlertCircle,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import type { AppUser } from '../types';
import { loginUser, setupFirstAdmin, ApiError } from '../utils/apiClient';

interface LoginScreenProps {
  needsSetup: boolean;
  onAuthenticated: (token: string, user: AppUser) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ needsSetup, onAuthenticated }) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (needsSetup) {
      if (name.trim().length < 2) {
        setError('Informe o nome completo do administrador.');
        return;
      }
      if (password.length < 8) {
        setError('A senha deve ter no mínimo 8 caracteres.');
        return;
      }
      if (password !== confirmPassword) {
        setError('A confirmação de senha não confere.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const result = needsSetup
        ? await setupFirstAdmin({
            name: name.trim(),
            email: email.trim(),
            password,
          })
        : await loginUser({
            email: email.trim(),
            password,
          });

      onAuthenticated(result.token, result.user);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Não foi possível conectar ao servidor. Verifique se o serviço está ativo.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-neutral-100/80 text-neutral-900 flex flex-col justify-between px-4 py-10 font-sans">
      <div className="w-full max-w-md mx-auto my-auto">
        {/* Brand Identity */}
        <div className="flex items-center gap-3 mb-7">
          <div className="w-10 h-10 bg-neutral-900 text-white rounded-md flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-neutral-900 leading-none">
              DocuForge
            </h1>
            <p className="text-xs text-neutral-500 mt-1">
              Gestão Documental, Dossiê de Colaboradores &amp; Integração
            </p>
          </div>
        </div>

        {/* Auth Card */}
        <div className="bg-white border border-neutral-200 rounded-lg shadow-sm overflow-hidden">
          <div className="px-6 pt-6 pb-4 border-b border-neutral-100">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-neutral-500 mb-1.5">
              {needsSetup ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Primeiro Acesso</span>
                </>
              ) : (
                <>
                  <Lock className="w-3.5 h-3.5 text-neutral-500" />
                  <span>Acesso Restrito</span>
                </>
              )}
            </div>
            <h2 className="text-xl font-bold text-neutral-900 tracking-tight">
              {needsSetup ? 'Configuração Inicial do Administrador' : 'Entrar no Sistema'}
            </h2>
            <p className="text-xs text-neutral-500 mt-1 leading-relaxed">
              {needsSetup
                ? 'Crie a conta principal de Administrador. Depois do cadastro, você poderá gerenciar operadores e permissões na aba Usuários & Acessos.'
                : 'Informe seu e-mail e senha corporativos para acessar cadastros, dossiês e emissão de documentos.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="p-6 space-y-4">
            {error && (
              <div className="flex items-start gap-2.5 p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{error}</span>
              </div>
            )}

            {needsSetup && (
              <div>
                <label
                  htmlFor="setup-name"
                  className="block text-xs font-semibold text-neutral-700 mb-1.5"
                >
                  Nome do Administrador
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="setup-name"
                    type="text"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Ex: Maria Oliveira (RH)"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-neutral-900/10 focus:border-neutral-900 bg-white"
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-xs font-semibold text-neutral-700 mb-1.5"
              >
                E-mail
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-email"
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nome@empresa.com.br"
                  className="w-full pl-9 pr-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-neutral-900/10 focus:border-neutral-900 bg-white"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-xs font-semibold text-neutral-700 mb-1.5"
              >
                Senha
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete={needsSetup ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={needsSetup ? 'Mínimo de 8 caracteres' : 'Digite sua senha'}
                  className="w-full pl-9 pr-10 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-neutral-900/10 focus:border-neutral-900 bg-white"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700"
                  aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {needsSetup && (
                <p className="text-[11px] text-neutral-500 mt-1">
                  Use pelo menos 8 caracteres combinando letras e números.
                </p>
              )}
            </div>

            {needsSetup && (
              <div>
                <label
                  htmlFor="setup-confirm"
                  className="block text-xs font-semibold text-neutral-700 mb-1.5"
                >
                  Confirmar Senha
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="setup-confirm"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repita a senha"
                    className="w-full pl-9 pr-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-neutral-900/10 focus:border-neutral-900 bg-white"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full mt-2 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-60 text-white text-sm font-semibold py-2.5 px-4 rounded-md transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>{needsSetup ? 'Configurando...' : 'Validando acesso...'}</span>
                </>
              ) : (
                <>
                  <span>{needsSetup ? 'Criar Administrador e Entrar' : 'Entrar no Sistema'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </form>
        </div>

        <p className="text-center text-[11px] text-neutral-500 mt-5">
          Dados e anexos armazenados localmente no servidor da empresa com acesso autenticado.
        </p>
      </div>
    </div>
  );
};
