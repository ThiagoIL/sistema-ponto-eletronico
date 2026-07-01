import React, { useState } from "react";
import { Search, User, CreditCard, Award, Calendar, ChevronRight, Trash2 } from "lucide-react";
import { Employee } from "../types";

interface EmployeeListProps {
  employees: Employee[];
  selectedEmployeeId: number | null;
  onSelectEmployee: (id: number) => void;
  onDeleteEmployee: (id: number) => void;
  searchTerm: string;
  setSearchTerm: (term: string) => void;
  loading: boolean;
  currentUser?: { id: number; role: string };
}

export default function EmployeeList({
  employees,
  selectedEmployeeId,
  onSelectEmployee,
  onDeleteEmployee,
  searchTerm,
  setSearchTerm,
  loading,
  currentUser,
}: EmployeeListProps) {
  const [localSearch, setLocalSearch] = useState(searchTerm);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSearchTerm(localSearch);
  };

  const handleClearSearch = () => {
    setLocalSearch("");
    setSearchTerm("");
  };

  // Extract initials for the employee avatar
  const getInitials = (name: string) => {
    const parts = name.split(" ");
    if (parts.length >= 2) {
      return (parts[0][0] + parts[1][0]).toUpperCase();
    }
    return name.substring(0, 2).toUpperCase();
  };

  const handleDeleteConfirm = (e: React.MouseEvent, emp: Employee) => {
    e.stopPropagation(); // prevent selection when clicking delete
    if (
      window.confirm(
        `Tem certeza que deseja remover ${emp.name}?\nIsso apagará permanentemente todos os registros de ponto dele e criará um log de auditoria.`
      )
    ) {
      onDeleteEmployee(emp.id);
    }
  };

  return (
    <div id="employee-list" className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
      {/* Header with Search */}
      <div className="p-5 border-b border-slate-50">
        <h3 className="text-sm font-semibold text-slate-800 mb-3">Funcionários Cadastrados</h3>

        <form onSubmit={handleSearchSubmit} className="relative flex gap-2">
          <div className="relative flex-1">
            <input
              type="text"
              placeholder="Buscar por nome, CPF ou PIS..."
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              className="w-full pl-9 pr-8 py-2 border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:border-indigo-500 text-slate-700 placeholder-slate-400"
              id="employee-search-input"
            />
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            {localSearch && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 font-bold text-xs"
              >
                ✕
              </button>
            )}
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-semibold rounded-lg text-xs transition-colors cursor-pointer"
            id="employee-search-submit"
          >
            Filtrar
          </button>
        </form>
      </div>

      {/* List Body */}
      <div className="divide-y divide-slate-50 max-h-[460px] overflow-y-auto">
        {loading ? (
          <div className="p-8 text-center text-slate-400 text-xs italic">
            Carregando funcionários...
          </div>
        ) : employees.length === 0 ? (
          <div className="p-10 text-center">
            <User className="w-8 h-8 text-slate-300 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-500">Nenhum funcionário encontrado</p>
            <p className="text-[11px] text-slate-400 mt-0.5">
              {searchTerm ? "Tente buscar com outros termos." : "Faça o upload de um arquivo AFD para importar."}
            </p>
          </div>
        ) : (
          employees.map((emp) => {
            const isSelected = selectedEmployeeId === emp.id;
            return (
              <div
                key={emp.id}
                onClick={() => onSelectEmployee(emp.id)}
                className={`p-4 flex items-center justify-between cursor-pointer transition-all hover:bg-slate-50/80 ${
                  isSelected ? "bg-indigo-50/50 border-l-4 border-indigo-500 pl-3" : "pl-4"
                }`}
                id={`employee-item-${emp.id}`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center font-bold text-xs shrink-0 ${
                      isSelected
                        ? "bg-indigo-500 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {getInitials(emp.name)}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h4 className="text-xs font-bold text-slate-700 truncate">{emp.name}</h4>
                      {emp.location && (
                        <span className="bg-slate-100 text-slate-500 font-extrabold px-1.5 py-0.5 rounded text-[8px] uppercase tracking-wide shrink-0">
                          {emp.location}
                        </span>
                      )}
                    </div>
                    
                    <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-1 text-[10px] text-slate-400">
                      {emp.cpf && (
                        <span className="flex items-center gap-1">
                          <CreditCard className="w-3 h-3 text-slate-300" />
                          CPF: {emp.cpf}
                        </span>
                      )}
                      {emp.pis && (
                        <span className="flex items-center gap-1">
                          <Award className="w-3 h-3 text-slate-300" />
                          PIS: {emp.pis}
                        </span>
                      )}
                      <span className="flex items-center gap-1 font-mono text-indigo-500">
                        {emp._count?.punches || 0} batidas
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0 ml-2">
                  {currentUser?.role === "adm_master" && (
                    <button
                      onClick={(e) => handleDeleteConfirm(e, emp)}
                      className="p-1.5 text-slate-300 hover:text-rose-500 hover:bg-rose-50 rounded transition-colors"
                      title="Excluir funcionário e histórico"
                      id={`btn-delete-employee-${emp.id}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <ChevronRight
                    className={`w-4 h-4 transition-transform ${
                      isSelected ? "text-indigo-500 translate-x-0.5" : "text-slate-300"
                    }`}
                  />
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Footer Info */}
      <div className="bg-slate-50 p-3 text-[10px] text-slate-400 text-center font-medium border-t border-slate-100">
        Total filtrado: {employees.length} funcionários
      </div>
    </div>
  );
}
