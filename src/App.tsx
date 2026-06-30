import React, { useState, useEffect } from "react";
import { LayoutDashboard, Users, ShieldCheck, Clock, FileClock, Building, BookOpen, AlertCircle } from "lucide-react";
import { Employee, SystemStats, AuditLog } from "./types";
import DashboardStats from "./components/DashboardStats";
import AFDImporter from "./components/AFDImporter";
import EmployeeList from "./components/EmployeeList";
import EmployeeMirror from "./components/EmployeeMirror";
import AuditLogView from "./components/AuditLogView";

export default function App() {
  const [activeTab, setActiveTab] = useState<"dashboard" | "mirror" | "audits">("dashboard");
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number | null>(null);
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [audits, setAudits] = useState<AuditLog[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  
  const [statsLoading, setStatsLoading] = useState(false);
  const [employeesLoading, setEmployeesLoading] = useState(false);
  const [auditsLoading, setAuditsLoading] = useState(false);

  // Fetch Stats Overview
  const fetchStats = async () => {
    setStatsLoading(true);
    try {
      const res = await fetch("/api/stats");
      const data = await res.json();
      if (res.ok) {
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
      const res = await fetch(url);
      const data = await res.json();
      if (res.ok) {
        setEmployees(data);
      }
    } catch (err) {
      console.error("Erro ao buscar funcionários:", err);
    } finally {
      setEmployeesLoading(false);
    }
  };

  // Fetch Audits Logs
  const fetchAudits = async () => {
    setAuditsLoading(true);
    try {
      const res = await fetch("/api/audits");
      const data = await res.json();
      if (res.ok) {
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
    fetchStats();
    fetchEmployees();
    fetchAudits();
  }, []);

  useEffect(() => {
    fetchEmployees(searchTerm);
  }, [searchTerm]);

  const handleSelectEmployee = (id: number) => {
    setSelectedEmployeeId(id);
    setActiveTab("mirror");
  };

  const handleDeleteEmployee = async (id: number) => {
    try {
      const res = await fetch(`/api/employees/${id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        if (selectedEmployeeId === id) {
          setSelectedEmployeeId(null);
        }
        handleDataRefresh();
      } else {
        const errData = await res.json();
        alert("Erro ao excluir: " + errData.error);
      }
    } catch (err: any) {
      alert("Erro ao excluir funcionário: " + err.message);
    }
  };

  const handleResetDatabase = async () => {
    try {
      const res = await fetch("/api/reset", { method: "POST" });
      if (res.ok) {
        setSelectedEmployeeId(null);
        handleDataRefresh();
      }
    } catch (err: any) {
      alert("Erro ao limpar banco de dados: " + err.message);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50/50 flex flex-col font-sans antialiased text-slate-800">
      {/* Upper Navigation Bar */}
      <header className="sticky top-0 z-10 bg-white border-b border-slate-100 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            {/* Logo area */}
            <div className="flex items-center gap-2.5">
              <div className="bg-slate-900 text-white p-2 rounded-xl">
                <FileClock className="w-5 h-5 text-indigo-400" />
              </div>
              <div>
                <span className="text-sm font-extrabold tracking-tight text-slate-900">
                  Sistema de Visualização de Ponto
                </span>
                <div className="text-[10px] text-slate-400 font-bold font-mono">
                  Portaria 1510/2009 & 671/2021 MTE
                </div>
              </div>
            </div>

            {/* Middle Nav Tab list */}
            <nav className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-lg">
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
            </nav>
          </div>
        </div>
      </header>

      {/* Main Container Stage */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="space-y-6">
          {/* Dashboard Tab */}
          {activeTab === "dashboard" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <div className="lg:col-span-2 space-y-6">
                {/* Stats row */}
                <DashboardStats
                  stats={stats}
                  onResetDatabase={handleResetDatabase}
                  loading={statsLoading}
                />
                
                {/* Importer component */}
                <AFDImporter onImportSuccess={handleDataRefresh} />
              </div>

              {/* Side Employee Roster for quick review */}
              <div className="space-y-6">
                <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-4 text-xs">
                  <h4 className="font-bold text-slate-700 flex items-center gap-2 mb-2">
                    <BookOpen className="w-4 h-4 text-indigo-500" />
                    Instruções Rápidas
                  </h4>
                  <ul className="space-y-2 text-slate-500 list-disc list-inside">
                    <li>Clique no botão <strong className="text-indigo-600">"Testar com AFD de Exemplo"</strong> acima para gerar e carregar batidas mock instantaneamente.</li>
                    <li>O parser analisará os registros tipo 1, 3 e 5 de forma automática.</li>
                    <li>Navegue até a aba <strong className="text-slate-700">"Espelho de Ponto"</strong> para ver as batidas agrupadas por dia.</li>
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
                />
              </div>
            </div>
          )}

          {/* Mirror & Employee Dual-Panel Tab */}
          {activeTab === "mirror" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Directory Sidebar */}
              <div className="lg:col-span-1">
                <EmployeeList
                  employees={employees}
                  selectedEmployeeId={selectedEmployeeId}
                  onSelectEmployee={(id) => setSelectedEmployeeId(id)}
                  onDeleteEmployee={handleDeleteEmployee}
                  searchTerm={searchTerm}
                  setSearchTerm={setSearchTerm}
                  loading={employeesLoading}
                />
              </div>

              {/* Individual Time Mirror Canvas */}
              <div className="lg:col-span-2">
                {selectedEmployeeId ? (
                  <EmployeeMirror
                    employeeId={selectedEmployeeId}
                    onRefreshStats={handleDataRefresh}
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

          {/* Audit Trail Tab */}
          {activeTab === "audits" && (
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
        Desenvolvido em Conformidade Legal com a Portaria MTE 671/2021 e 1510/2009.
      </footer>
    </div>
  );
}
