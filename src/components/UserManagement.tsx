import React, { useEffect, useState } from 'react';
import {
  UserPlus,
  Shield,
  UserCheck,
  KeyRound,
  Trash2,
  Power,
  AlertCircle,
  Loader2,
  X,
  Check,
  Eye,
  EyeOff,
} from 'lucide-react';
import type { AppUser, UserRole } from '../types';
import {
  listUsers,
  createUser,
  updateUser,
  deleteUser,
  ApiError,
} from '../utils/apiClient';

interface UserManagementProps {
  currentUser: AppUser;
  onNotify: (msg: string) => void;
}

export const UserManagement: React.FC<UserManagementProps> = ({ currentUser, onNotify }) => {
  const [users, setUsers] = useState<AppUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create/Edit modal state
  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingUser, setEditingUser] = useState<AppUser | null>(null);
  const [formName, setFormName] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('operator');
  const [formPassword, setFormPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  // Inline delete confirmation
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  const fetchUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await listUsers();
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erro ao carregar lista de usuários.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const openCreateModal = () => {
    setModalMode('create');
    setEditingUser(null);
    setFormName('');
    setFormEmail('');
    setFormRole('operator');
    setFormPassword('');
    setShowPassword(false);
    setFormError(null);
  };

  const openEditModal = (u: AppUser) => {
    setModalMode('edit');
    setEditingUser(u);
    setFormName(u.name);
    setFormEmail(u.email);
    setFormRole(u.role);
    setFormPassword('');
    setShowPassword(false);
    setFormError(null);
  };

  const closeModal = () => {
    setModalMode(null);
    setEditingUser(null);
    setFormError(null);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (formName.trim().length < 2) {
      setFormError('Informe um nome com pelo menos 2 caracteres.');
      return;
    }

    if (modalMode === 'create' && formPassword.length < 8) {
      setFormError('A senha inicial deve ter no mínimo 8 caracteres.');
      return;
    }

    if (modalMode === 'edit' && formPassword && formPassword.length < 8) {
      setFormError('A nova senha deve ter no mínimo 8 caracteres.');
      return;
    }

    setIsSaving(true);
    try {
      if (modalMode === 'create') {
        const res = await createUser({
          name: formName.trim(),
          email: formEmail.trim(),
          role: formRole,
          password: formPassword,
        });
        setUsers((prev) => [res.user, ...prev]);
        onNotify(`Usuário "${res.user.name}" cadastrado com sucesso.`);
      } else if (modalMode === 'edit' && editingUser) {
        const payload: { name: string; role: UserRole; password?: string } = {
          name: formName.trim(),
          role: formRole,
        };
        if (formPassword) {
          payload.password = formPassword;
        }
        const res = await updateUser(editingUser.id, payload);
        setUsers((prev) => prev.map((u) => (u.id === res.user.id ? res.user : u)));
        onNotify(
          formPassword
            ? `Dados e senha de "${res.user.name}" atualizados.`
            : `Dados de "${res.user.name}" atualizados.`
        );
      }
      closeModal();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : 'Erro ao salvar usuário.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleActive = async (u: AppUser) => {
    setBusyUserId(u.id);
    setError(null);
    try {
      const res = await updateUser(u.id, { active: !u.active });
      setUsers((prev) => prev.map((item) => (item.id === res.user.id ? res.user : item)));
      onNotify(
        res.user.active
          ? `Acesso de "${res.user.name}" reativado.`
          : `Acesso de "${res.user.name}" desativado.`
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível alterar o status.');
    } finally {
      setBusyUserId(null);
    }
  };

  const handleDeleteUser = async (u: AppUser) => {
    setBusyUserId(u.id);
    setError(null);
    try {
      await deleteUser(u.id);
      setUsers((prev) => prev.filter((item) => item.id !== u.id));
      setConfirmDeleteId(null);
      onNotify(`Usuário "${u.name}" removido.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Não foi possível excluir o usuário.');
    } finally {
      setBusyUserId(null);
    }
  };

  const adminCount = users.filter((u) => u.role === 'admin' && u.active).length;
  const operatorCount = users.filter((u) => u.role === 'operator' && u.active).length;

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-neutral-900 tracking-tight">
            Usuários &amp; Acessos
          </h2>
          <p className="text-xs text-neutral-500 mt-1">
            Gerencie administradores e operadores com acesso ao sistema.{' '}
            <span className="font-mono text-neutral-600 tabular-nums">
              {adminCount} admin(s) · {operatorCount} operador(es) ativo(s)
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center justify-center gap-2 bg-neutral-900 hover:bg-neutral-800 text-white text-xs font-semibold px-4 py-2.5 rounded-md transition-colors cursor-pointer shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          <span>Novo Usuário</span>
        </button>
      </div>

      {/* Role Permissions Summary Strip */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="bg-white border border-neutral-200 rounded-lg p-4 flex items-start gap-3">
          <Shield className="w-4 h-4 text-neutral-900 mt-0.5 shrink-0" />
          <div>
            <p className="text-xs font-semibold text-neutral-900">Administrador</p>
            <p className="text-xs text-neutral-500 mt-0.5 leading-relaxed">
              Acesso total: empresas, colaboradores, dossiês, emissão de documentos, histórico e gestão de usuários.
            </p>
          </div>
        </div>
        <div className="bg-white border border-neutral-200 rounded-lg p-4 flex items-start gap-3">
          <UserCheck className="w-4 h-4 text-neutral-700 mt-0.5 shrink-0" />
          <div>
            <p className="text-xs font-semibold text-neutral-900">Operador</p>
            <p className="text-xs text-neutral-500 mt-0.5 leading-relaxed">
              Acesso operacional: cadastro de colaboradores, anexos, alertas de vencimento, geração individual e lotes .ZIP.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 p-3.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Users Table */}
      <div className="bg-white border border-neutral-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-10 flex items-center justify-center gap-2 text-xs text-neutral-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Carregando usuários...</span>
          </div>
        ) : users.length === 0 ? (
          <div className="p-10 text-center text-xs text-neutral-500">
            Nenhum usuário cadastrado no banco local. Clique em <strong>Novo Usuário</strong> para adicionar operadores ou administradores.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-neutral-200 bg-neutral-50/70 text-[11px] font-semibold uppercase tracking-wider text-neutral-500">
                  <th className="py-3 px-4">Usuário</th>
                  <th className="py-3 px-4">Perfil</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Criado em</th>
                  <th className="py-3 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 text-sm">
                {users.map((u) => {
                  const isSelf = u.id === currentUser.id;
                  const isBusy = busyUserId === u.id;
                  return (
                    <tr key={u.id} className="hover:bg-neutral-50/60 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-neutral-900 text-xs flex items-center gap-2">
                          <span>{u.name}</span>
                          {isSelf && (
                            <span className="text-[10px] font-mono text-neutral-500">
                              (você)
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-neutral-500 font-mono mt-0.5">{u.email}</div>
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium text-neutral-700">
                        {u.role === 'admin' ? 'Administrador' : 'Operador'}
                      </td>
                      <td className="py-3.5 px-4 text-xs font-medium">
                        {u.active ? (
                          <span className="text-emerald-700">Ativo</span>
                        ) : (
                          <span className="text-neutral-400">Inativo</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-neutral-500 font-mono tabular-nums">
                        {new Date(u.createdAt).toLocaleDateString('pt-BR')}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            disabled={isBusy}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-900 hover:bg-neutral-100 rounded border border-neutral-200 transition-colors cursor-pointer"
                            title="Editar dados ou redefinir senha"
                          >
                            <KeyRound className="w-3.5 h-3.5" />
                            <span>Editar / Senha</span>
                          </button>

                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => handleToggleActive(u)}
                              disabled={isBusy}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-neutral-700 hover:text-neutral-900 hover:bg-neutral-100 rounded border border-neutral-200 transition-colors cursor-pointer"
                              title={u.active ? 'Desativar acesso' : 'Reativar acesso'}
                            >
                              <Power className="w-3.5 h-3.5" />
                              <span>{u.active ? 'Desativar' : 'Ativar'}</span>
                            </button>
                          )}

                          {!isSelf &&
                            (confirmDeleteId === u.id ? (
                              <div className="inline-flex items-center gap-1 bg-red-50 border border-red-200 rounded px-2 py-1">
                                <span className="text-[11px] font-medium text-red-700 mr-1">
                                  Excluir?
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteUser(u)}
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
                                onClick={() => setConfirmDeleteId(u.id)}
                                disabled={isBusy}
                                className="p-1.5 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                                title="Excluir usuário"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Create / Edit User Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 bg-neutral-900/50 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="bg-white border border-neutral-200 rounded-lg shadow-xl w-full max-w-md overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-200">
              <div>
                <h3 className="text-sm font-bold text-neutral-900">
                  {modalMode === 'create' ? 'Cadastrar Novo Usuário' : 'Editar Usuário / Redefinir Senha'}
                </h3>
                <p className="text-[11px] text-neutral-500 mt-0.5">
                  {modalMode === 'create'
                    ? 'Defina o perfil e a senha inicial para o membro da equipe.'
                    : `Atualize o perfil ou informe uma nova senha para ${editingUser?.email}.`}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="p-1.5 text-neutral-400 hover:text-neutral-700 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveUser} className="p-5 space-y-4">
              {formError && (
                <div className="flex items-start gap-2 p-3 rounded-md bg-red-50 border border-red-200 text-xs text-red-700">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{formError}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Nome Completo
                </label>
                <input
                  type="text"
                  required
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="Ex: Carlos Mendes"
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-neutral-900/10 focus:border-neutral-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  E-mail de Acesso
                </label>
                <input
                  type="email"
                  required
                  disabled={modalMode === 'edit'}
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="carlos@empresa.com.br"
                  className="w-full px-3 py-2 text-sm border border-neutral-300 rounded-md disabled:bg-neutral-100 disabled:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-neutral-900/10 focus:border-neutral-900"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  Perfil de Permissão
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormRole('operator')}
                    disabled={editingUser?.id === currentUser.id}
                    className={`px-3 py-2 text-xs font-semibold rounded-md border text-left transition-colors cursor-pointer disabled:opacity-50 ${
                      formRole === 'operator'
                        ? 'bg-neutral-900 text-white border-neutral-900'
                        : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-50'
                    }`}
                  >
                    <div>Operador</div>
                    <div
                      className={`text-[10px] font-normal mt-0.5 ${
                        formRole === 'operator' ? 'text-neutral-300' : 'text-neutral-500'
                      }`}
                    >
                      Rotinas de RH e documentos
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormRole('admin')}
                    className={`px-3 py-2 text-xs font-semibold rounded-md border text-left transition-colors cursor-pointer ${
                      formRole === 'admin'
                        ? 'bg-neutral-900 text-white border-neutral-900'
                        : 'bg-white text-neutral-700 border-neutral-300 hover:bg-neutral-50'
                    }`}
                  >
                    <div>Administrador</div>
                    <div
                      className={`text-[10px] font-normal mt-0.5 ${
                        formRole === 'admin' ? 'text-neutral-300' : 'text-neutral-500'
                      }`}
                    >
                      Controle total + usuários
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-neutral-700 mb-1">
                  {modalMode === 'create' ? 'Senha Inicial' : 'Nova Senha (opcional)'}
                </label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required={modalMode === 'create'}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder={
                      modalMode === 'create'
                        ? 'Mínimo 8 caracteres'
                        : 'Deixe em branco para manter a senha atual'
                    }
                    className="w-full px-3 pr-10 py-2 text-sm border border-neutral-300 rounded-md focus:outline-none focus:ring-2 focus:ring-neutral-900/10 focus:border-neutral-900"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-neutral-100">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-3.5 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-100 rounded-md cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-60 text-white text-xs font-semibold rounded-md cursor-pointer"
                >
                  {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{modalMode === 'create' ? 'Criar Usuário' : 'Salvar Alterações'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
