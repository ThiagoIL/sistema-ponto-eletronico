import React, { useState, useEffect } from "react";
import { User, Employee } from "../types";
import { UserPlus, Edit2, Trash2, Key, HelpCircle, Shield, UserCheck, Search } from "lucide-react";

interface UserManagementProps {
  token: string;
  employees: Employee[];
  currentUser: { id: number; role: string };
  onRefreshStats: () => void;
}

export default function UserManagement({ token, employees, currentUser, onRefreshStats }: UserManagementProps) {
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingUser, setEditingUser] = useState<any | null>(null);

  // Form states
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"adm_master" | "adm_normal" | "colaborador">("colaborador");
  const [employeeId, setEmployeeId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/users", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setUsers(data);
      } else {
        console.error("Erro ao buscar usuários:", data.error);
      }
    } catch (err) {
      console.error("Erro ao conectar ao servidor:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleOpenCreate = () => {
    setEditingUser(null);
    setName("");
    setEmail("");
    setPassword("");
    setRole("colaborador");
    setEmployeeId("");
    setError(null);
    setShowModal(true);
  };

  const handleOpenEdit = (user: any) => {
    setEditingUser(user);
    setName(user.name);
    setEmail(user.email);
    setPassword(""); // Keep blank to not change password
    setRole(user.role);
    setEmployeeId(user.employeeId ? String(user.employeeId) : "");
    setError(null);
    setShowModal(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!name || !email || (!editingUser && !password)) {
      setError("Por favor, preencha todos os campos obrigatórios.");
      return;
    }

    const payload: any = {
      name,
      email,
      role,
      employeeId: role === "colaborador" && employeeId ? parseInt(employeeId, 10) : null,
    };

    if (password) {
      payload.password = password;
    }

    try {
      const url = editingUser ? `/api/users/${editingUser.id}` : "/api/users";
      const method = editingUser ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok) {
        setShowModal(false);
        fetchUsers();
        onRefreshStats();
      } else {
        setError(data.error || "Ocorreu um erro ao salvar o usuário.");
      }
    } catch (err: any) {
      setError("Erro ao conectar ao servidor: " + err.message);
    }
  };

  const handleDelete = async (id: number) => {
    if (id === currentUser.id) {
      alert("Você não pode excluir o seu próprio usuário.");
      return;
    }

    if (!window.confirm("Tem certeza que deseja excluir este usuário do sistema?")) {
      return;
    }

    try {
      const res = await fetch(`/api/users/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        fetchUsers();
        onRefreshStats();
      } else {
        const data = await res.json();
        alert("Erro ao excluir usuário: " + data.error);
      }
    } catch (err: any) {
      alert("Erro ao excluir usuário: " + err.message);
    }
  };

  const filteredUsers = users.filter((u) => {
    const search = searchTerm.toLowerCase();
    return (
      u.name.toLowerCase().includes(search) ||
      u.email.toLowerCase().includes(search) ||
      u.role.toLowerCase().includes(search)
    );
  });

  const getRoleBadge = (role: string) => {
    switch (role) {
      case "adm_master":
        return <span className="bg-rose-50 text-rose-700 ring-1 ring-rose-600/10 px-2 py-1 rounded-md text-[10px] font-extrabold uppercase">Master Admin</span>;
      case "adm_normal":
        return <span className="bg-amber-50 text-amber-700 ring-1 ring-amber-600/10 px-2 py-1 rounded-md text-[10px] font-extrabold uppercase">Normal Admin</span>;
      default:
        return <span className="bg-indigo-50 text-indigo-700 ring-1 ring-indigo-600/10 px-2 py-1 rounded-md text-[10px] font-extrabold uppercase">Colaborador</span>;
    }
  };

  return (
    <div className="space-y-6" id="user-management-panel">
      {/* Top action header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-100 shadow-sm">
        <div>
          <h2 className="text-lg font-extrabold text-slate-900 tracking-tight">Gestão de Usuários do Sistema</h2>
          <p className="text-xs text-slate-400 mt-1 leading-relaxed">
            Cadastre credenciais para que outros administradores ou funcionários (colaboradores) possam acessar o sistema de forma segura.
          </p>
        </div>
        {currentUser.role === "adm_master" && (
          <button
            onClick={handleOpenCreate}
            className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold shadow-sm cursor-pointer hover:bg-slate-800 transition-all self-start sm:self-center"
            id="btn-new-user"
          >
            <UserPlus className="w-4 h-4" />
            Cadastrar Usuário
          </button>
        )}
      </div>

      {/* Users List Card */}
      <div className="bg-white rounded-2xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Buscar usuários..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-100 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10 transition-all"
            />
          </div>
          <span className="text-[10px] text-slate-400 font-bold font-mono">
            Total: {filteredUsers.length} usuários
          </span>
        </div>

        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs font-medium">
            Carregando usuários...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs font-medium">
            Nenhum usuário cadastrado.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-xs text-slate-600">
              <thead className="bg-slate-50 border-b border-slate-100 text-slate-400 font-bold font-mono text-[10px]">
                <tr>
                  <th className="px-6 py-3.5">Nome</th>
                  <th className="px-6 py-3.5">E-mail</th>
                  <th className="px-6 py-3.5">Classe / Role</th>
                  <th className="px-6 py-3.5">Funcionário Vinculado</th>
                  {currentUser.role === "adm_master" && <th className="px-6 py-3.5 text-right">Ações</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => {
                  const linkedEmp = employees.find((e) => e.id === u.employeeId);
                  return (
                    <tr key={u.id} className="hover:bg-slate-50/50 transition-all">
                      <td className="px-6 py-4 font-bold text-slate-900">{u.name}</td>
                      <td className="px-6 py-4 font-mono text-[11px] text-slate-500">{u.email}</td>
                      <td className="px-6 py-4">{getRoleBadge(u.role)}</td>
                      <td className="px-6 py-4">
                        {linkedEmp ? (
                          <div className="flex items-center gap-1.5">
                            <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                            <span className="font-medium text-slate-800">{linkedEmp.name}</span>
                          </div>
                        ) : u.role === "colaborador" ? (
                          <span className="text-amber-500 font-medium flex items-center gap-1">
                            <HelpCircle className="w-3.5 h-3.5" />
                            Sem vínculo físico
                          </span>
                        ) : (
                          <span className="text-slate-400 font-mono text-[10px]">—</span>
                        )}
                      </td>
                      {currentUser.role === "adm_master" && (
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              onClick={() => handleOpenEdit(u)}
                              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-all cursor-pointer"
                              title="Editar Usuário"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => handleDelete(u.id)}
                              disabled={u.id === currentUser.id}
                              className={`p-1.5 text-slate-500 hover:text-rose-600 hover:bg-slate-100 rounded-lg transition-all cursor-pointer ${
                                u.id === currentUser.id ? "opacity-30 cursor-not-allowed" : ""
                              }`}
                              title="Excluir Usuário"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Dialog Form */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
          <div className="bg-white rounded-2xl border border-slate-100 shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <h3 className="text-sm font-extrabold text-slate-900 uppercase tracking-tight flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-slate-800" />
                {editingUser ? "Editar Usuário do Sistema" : "Cadastrar Usuário do Sistema"}
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {error && (
                <div className="p-3 bg-rose-50 border-l-2 border-rose-500 rounded-lg text-rose-700 text-xs font-semibold flex items-center gap-2">
                  <span>{error}</span>
                </div>
              )}

              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                  Nome Completo *
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: João da Silva"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10 transition-all"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                  E-mail *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="joao@empresa.com.br"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10 transition-all font-mono"
                />
              </div>

              <div>
                <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5 flex justify-between items-center">
                  <span>Senha {editingUser ? "(deixe em branco para não alterar)" : "*"}</span>
                  <Key className="w-3.5 h-3.5 text-slate-400" />
                </label>
                <input
                  type="password"
                  required={!editingUser}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={editingUser ? "••••••••" : "Mínimo 6 caracteres"}
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10 transition-all font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                    Classe de Acesso *
                  </label>
                  <select
                    value={role}
                    onChange={(e: any) => setRole(e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10 transition-all font-medium"
                  >
                    <option value="colaborador">Colaborador</option>
                    <option value="adm_normal">Adm Normal</option>
                    <option value="adm_master">Adm Master</option>
                  </select>
                </div>

                {role === "colaborador" && (
                  <div>
                    <label className="block text-[10px] font-extrabold uppercase tracking-wider text-slate-400 mb-1.5">
                      Vincular Funcionário
                    </label>
                    <select
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-100 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-slate-900/10 transition-all font-medium"
                    >
                      <option value="">Nenhum (avulso)</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} ({emp.location || "Sem local"})
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-100 mt-6">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 bg-slate-100 text-slate-600 rounded-xl text-xs font-bold cursor-pointer hover:bg-slate-200 transition-all"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 bg-slate-900 text-white rounded-xl text-xs font-bold cursor-pointer hover:bg-slate-800 shadow-sm transition-all"
                >
                  {editingUser ? "Salvar Alterações" : "Cadastrar Usuário"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
