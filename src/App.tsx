import React, { useState, useEffect } from "react";
import { LayoutDashboard, Users as UsersIcon, ShieldCheck, Clock, FileClock, Building, BookOpen, LogOut, UserCheck } from "lucide-react";
import { Employee, SystemStats, AuditLog } from "./types";
import DashboardStats from "./components/DashboardStats";
import AFDImporter from "./components/AFDImporter";
import EmployeeList from "./components/EmployeeList";
import EmployeeMirror from "./components/EmployeeMirror";
import AuditLogView from "./components/AuditLogView";
import UserManagement from "./components/UserManagement";
import Login from "./components/Login";

export default function App() {
  const [token, setToken] = useState<string | null>(localStorage.getItem("token"));
  const [user, setUser] = useState<any | null>(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "null");
    } catch {
      return null;
    }
  });

  const [activeTab, setActiveTab] = useState<"dashboard" | "mirror" | "audits" | "users">(() => {
    try {
      const savedUser = JSON.parse(localStorage.getItem("user") || "null");
      return savedUser?.role === "colaborador" ? "mirror" : "dashboard";
    } catch {
      return "dashboard";
    }
  });

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | null>(null);
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [audits, setAudits] = useState<AuditLog[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  
  const [statsLoading, setStatsLoading] = useState(false);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [auditsLoading, setAuditsLoading] = useState(false);

  const handleLoginSuccess = (newToken: string, newUser: any) => {
    localStorage.setItem("token", newToken);
    localStorage.setItem("user", JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
    
    if (newUser.role === "colaborador") {
      setActiveTab("mirror");
      if (newUser.employeeId) {
        setSelectedEmployeeId(newUser.employeeId);
      }
    } else {
      setActiveTab("dashboard");
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setToken(null);
    setUser(null);
    setSelectedEmployeeId(null);
  };

  // Helper helper to fetch from API with token headers
  const authenticatedFetch = async (url: string, options: RequestInit = {}) => {
    if (!token) return null;
    
    const headers = {
      ...options.headers,
      "Authorization": `Bearer ${token}`
    };

    try {
      const res = await fetch(url, { ...options, headers });
      if (res.status === 401 || res.status === 403) {
        handleLogout();
        return null;
      }
      return res;
    } catch (err) {
      console.error("Erro na requisição autenticada:", err);
      return null;
    }
  };

  // Fetch Stats Overview
  const fetchStats = async () => {
    if (user?.role === "colaborador") return;
    setStatsLoading(true);
    try {
      const res = await authenticatedFetch("/api/stats");
      if (res && res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error("Erro ao carregar estatísticas:", err);
    } finally {
      setStatsLoading(false);
    }
  };

  // Fetch Employees List
  const fetchEmployees = async (search = "") => {
    setEmployeesLoading(true);
    try {
      let url = "/api/employees";
      if (search) {
        url += `?search=${encodeURIComponent(search)}`;
      }
      const res = await authenticatedFetch(url);
      if (res && res.ok) {
        const data = await res.json();
        setEmployees(data);
        
        // If collaborator, automatically select their own physical ID
        if (user?.role === "colaborador" && user.employeeId) {
          setSelectedEmployeeId(user.employeeId);
        }
      }
    } catch (err) {
      console.error("Erro ao buscar funcionários:", err);
    } finally {
      setEmployeesLoading(false);
    }
  };

  // Fetch Audits Logs
  const fetchAudits = async () => {
    if (user?.role === "colaborador") return;
    setAuditsLoading(true);
    try {
      const res = await authenticatedFetch("/api/audits");
      if (res && res.ok) {
        const data = await res.json();
        setAudits(data);
      }
    } catch (err) {
      console.error("Erro ao buscar logs de auditoria:", err);
    } finally {
      setAuditsLoading(false);
    }
  };

  // Triggered on file imports, manual updates, or deletes
  const handleDataRefresh = () => {
    fetchStats();
    fetchEmployees(searchTerm);
    fetchAudits();
  };

  useEffect(() => {
    if (token) {
      fetchStats();
      fetchEmployees();
      fetchAudits();
    }
  }, [token, user?.role]);

  useEffect(() => {
    if (token) {
      fetchEmployees(searchTerm);
    }
  }, [searchTerm]);

  const handleSelectEmployee = (id: number) => {
    setSelectedEmployeeId(id);
    setActiveTab("mirror");
  };

  const handleDeleteEmployee = async (id: number) => {
    try {
      const res = await authenticatedFetch(`/api/employees/${id}`, {
        method: "DELETE",
      });
      if (res && res.ok) {
        if (selectedEmployeeId === id) {
          setSelectedEmployeeId(null);
        }
        handleDataRefresh();
      } else if (res) {
        const errData = await res.json();
        alert("Erro ao excluir: " + errData.error);
      }
    } catch (err: any) {
      alert("Erro ao excluir funcionário: " + err.message);
    }
  };

  const handleResetDatabase = async () => {
    try {
      const res = await authenticatedFetch("/api/reset", { method: "POST" });
      if (res && res.ok) {
        setSelectedEmployeeId(null);
        handleDataRefresh();
      }
    } catch (err: any) {
      alert("Erro ao limpar banco de dados: " + err.message);
    }
  };

  // If not authenticated, display login view
  if (!token || !user) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  const isColaborador = user.role === "colaborador";
  const isAdmin = user.role === "adm_master" || user.role === "adm_normal";

  return (
    <div className="min-h-screen bg-slate-50/50 flex flex-col font-sans antialiased text-slate-800" id="tipmp-main-container">
      {/* Upper Navigation Bar */}
      <header className="sticky top-0 z-10 bg-white border-b border-slate-100 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col md:flex-row justify-between items-center py-4 md:h-16 gap-4">
            {/* Logo area with rename "tipmp ponto eletrônico" */}
            <div className="flex items-center gap-2.5">
              <div className="bg-slate-900 text-white p-2 rounded-xl">
                <FileClock className="w-5 h-5 text-indigo-400" />
              </div>
              <div>
                <span className="text-sm font-extrabold tracking-tight text-slate-900 uppercase">
                  tipmp ponto eletrônico
                </span>
                <div className="text-[10px] text-slate-400 font-bold font-mono">
                  SISTEMA DE AUDITORIA COMPLETA • PORTARIA 671 MTE
                </div>
              </div>
            </div>

            {/* Middle Nav Tab list */}
            <div className="flex flex-wrap items-center gap-2">
              <nav className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
                {isAdmin && (
                  <button
                    onClick={() => setActiveTab("dashboard")}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                      activeTab === "dashboard"
                        ? "bg-white text-slate-900 shadow-sm"
                        : "text-slate-500 hover:text-slate-800"
                    }`}
                    id="tab-dashboard"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    Painel Geral
                  </button>
                )}
                
                <button
                  onClick={() => setActiveTab("mirror")}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                    activeTab === "mirror"
                      ? "bg-white text-slate-900 shadow-sm"
                      : "text-slate-500 hover:text-slate-800"
                  }`}
                  id="tab-mirror"
                >
                  <Clock className="w-3.5 h-3.5" />
                  Espelho de Ponto
                </button>

                {isAdmin && (
                  <>
                    <button
                      onClick={() => setActiveTab("users")}
                      className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                        activeTab === "users"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                      id="tab-users"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Usuários
                    </button>

                    <button
                      onClick={() => setActiveTab("audits")}
                      className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-md text-xs font-bold transition-all cursor-pointer ${
                        activeTab === "audits"
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-800"
                      }`}
                      id="tab-audits"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Auditoria
                    </button>
                  </>
                )}
              </nav>

              {/* User Session and Logout */}
              <div className="flex items-center gap-3 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100">
                <div className="text-right">
                  <div className="text-[10px] font-extrabold text-slate-700">{user.name}</div>
                  <div className="text-[8px] font-bold text-slate-400 font-mono uppercase tracking-wider">{user.role}</div>
                </div>
                <button
                  onClick={handleLogout}
                  className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all cursor-pointer"
                  title="Fazer Logout"
                  id="btn-logout"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* Main Container Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-6">
          {/* Dashboard Tab */}
          {activeTab === "dashboard" && isAdmin && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                {/* Stats row */}
                <DashboardStats
                  stats={stats}
                  onResetDatabase={handleResetDatabase}
                  loading={statsLoading}
                />
                
                {/* Importer component */}
                <AFDImporter onImportSuccess={handleDataRefresh} token={token} />
              </div>

              {/* Side Employee Roster for quick review */}
              <div className="space-y-6">
                <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4 text-xs">
                  <h4 className="font-bold text-slate-700 flex items-center gap-2 mb-2">
                    <BookOpen className="w-4 h-4 text-indigo-500" />
                    Instruções de Importação (Portaria 671)
                  </h4>
                  <ul className="space-y-2 text-slate-500 list-disc list-inside">
                    <li>O período selecionado para importação das batidas de ponto é <strong className="text-rose-600">obrigatório</strong>.</li>
                    <li>O sistema filtra automaticamente batidas fora do período indicado.</li>
                    <li>Selecione o local de trabalho (órgão público, UBS, CRAS, Prefeitura, etc.) antes de fazer a importação.</li>
                  </ul>
                </div>

                <EmployeeList
                  employees={employees}
                  selectedEmployeeId={selectedEmployeeId}
                  onSelectEmployee={handleSelectEmployee}
                  onDeleteEmployee={handleDeleteEmployee}
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  loading={employeesLoading}
                  currentUser={user}
                />
              </div>
            </div>
          )}

          {/* Mirror & Employee Dual-Panel Tab */}
          {activeTab === "mirror" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Directory Sidebar - Hide completely for collaborator */}
              {!isColaborador && (
                <div className="lg:col-span-1">
                  <EmployeeList
                    employees={employees}
                    selectedEmployeeId={selectedEmployeeId}
                    onSelectEmployee={(id) => setSelectedEmployeeId(id)}
                    onDeleteEmployee={handleDeleteEmployee}
                    searchTerm={searchTerm}
                    setSearchTerm={setSearchTerm}
                    loading={employeesLoading}
                    currentUser={user}
                  />
                </div>
              )}

              {/* Individual Time Mirror Canvas */}
              <div className={isColaborador ? "lg:col-span-3" : "lg:col-span-2"}>
                {selectedEmployeeId ? (
                  <EmployeeMirror
                    employeeId={selectedEmployeeId}
                    onRefreshStats={handleDataRefresh}
                    token={token}
                    currentUser={user}
                  />
                ) : (
                  <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-12 text-center flex flex-col items-center justify-center min-h-[300px]">
                    <Clock className="w-12 h-12 text-slate-300 mb-3" />
                    <h3 className="text-sm font-bold text-slate-600">Nenhum funcionário selecionado</h3>
                    <p className="text-xs text-slate-400 max-w-xs mt-1 leading-relaxed">
                      Selecione um funcionário na lista à esquerda para carregar o espelho de ponto oficial, aplicar filtros de período e justificar batidas.
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* User Management Tab */}
          {activeTab === "users" && isAdmin && (
            <UserManagement
              token={token}
              employees={employees}
              currentUser={user}
              onRefreshStats={handleDataRefresh}
            />
          )}

          {/* Audit Trail Tab */}
          {activeTab === "audits" && isAdmin && (
            <div className="space-y-6">
              <AuditLogView
                audits={audits}
                onRefresh={fetchAudits}
                loading={auditsLoading}
              />
            </div>
          )}
        </div>
      </main>

      {/* Humble footer */}
      <footer className="mt-auto bg-white border-t border-slate-100 py-4 text-center text-[10px] font-medium text-slate-400">
        tipmp ponto eletrônico • Desenvolvido em Estrita Conformidade com as Portarias MTE 671/2021 e 1510/2009.
      </footer>
    </div>
  );
}
