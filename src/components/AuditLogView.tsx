import React, { useState } from "react";
import { ShieldCheck, Calendar, User, Search, RefreshCw, FileText } from "lucide-react";
import { AuditLog } from "../types";

interface AuditLogViewProps {
  audits: AuditLog[];
  onRefresh: () => void;
  loading: boolean;
}

export default function AuditLogView({ audits, onRefresh, loading }: AuditLogViewProps) {
  const [filterAction, setFilterAction] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const actions = ["ALL", "IMPORT_AFD", "MANUAL_PUNCH", "ADD_JUSTIFICATION", "CREATE_EMPLOYEE", "DELETE_EMPLOYEE"];

  const filteredAudits = audits.filter((log) => {
    const matchesAction = filterAction === "ALL" || log.action === filterAction;
    const matchesSearch =
      log.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.user.toLowerCase().includes(searchQuery.toLowerCase()) ||
      log.action.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesAction && matchesSearch;
  });

  return (
    <div id="audit-log-view" className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
      {/* Header and filters */}
      <div className="p-5 border-b border-slate-50 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-indigo-500" />
              Histórico Completo de Auditoria Trabalhista
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Rastreabilidade de todas as ações de importação, inclusão e justificativas em conformidade com a Portaria 671/2021.
            </p>
          </div>

          <button
            onClick={onRefresh}
            disabled={loading}
            className="p-2 text-slate-500 hover:text-indigo-600 hover:bg-slate-50 rounded-lg transition-colors cursor-pointer"
            title="Sincronizar Histórico"
            id="btn-refresh-audits"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>

        {/* Filters bar */}
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Action type pills */}
          <div className="flex flex-wrap gap-1.5 items-center">
            <span className="text-[10px] font-bold text-slate-400 uppercase mr-1">Filtrar Ação:</span>
            {actions.map((act) => (
              <button
                key={act}
                onClick={() => setFilterAction(act)}
                className={`text-[10px] font-bold px-2.5 py-1 rounded-full border transition-all cursor-pointer ${
                  filterAction === act
                    ? "bg-slate-800 text-white border-slate-800"
                    : "bg-slate-50 text-slate-500 border-slate-100 hover:bg-slate-100"
                }`}
              >
                {act === "ALL" ? "Todos" : act}
              </button>
            ))}
          </div>

          {/* Search bar */}
          <div className="relative flex-1 min-w-[200px]">
            <input
              type="text"
              placeholder="Buscar nos logs..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:border-indigo-500 text-slate-600"
              id="audit-search-input"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          </div>
        </div>
      </div>

      {/* Logs stream list */}
      <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto pr-1">
        {loading && audits.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs italic">
            Sincronizando registros com o banco SQLite...
          </div>
        ) : filteredAudits.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs italic">
            Nenhum registro de auditoria corresponde aos filtros atuais.
          </div>
        ) : (
          filteredAudits.map((log) => (
            <div key={log.id} className="p-4 flex flex-col sm:flex-row sm:items-start gap-3 hover:bg-slate-50/50 transition-colors">
              {/* Badge column */}
              <div className="w-32 shrink-0 flex sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-2">
                <span
                  className={`text-[9px] font-extrabold px-2 py-0.5 rounded font-mono uppercase tracking-wider ${
                    log.action === "IMPORT_AFD"
                      ? "bg-indigo-50 text-indigo-700 border border-indigo-100"
                      : log.action === "MANUAL_PUNCH"
                      ? "bg-amber-50 text-amber-700 border border-amber-100"
                      : log.action === "ADD_JUSTIFICATION"
                      ? "bg-sky-50 text-sky-700 border border-sky-100"
                      : log.action === "DELETE_EMPLOYEE"
                      ? "bg-rose-50 text-rose-700 border border-rose-100"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {log.action}
                </span>

                <div className="text-[10px] text-slate-400 font-mono mt-0.5 flex items-center gap-1">
                  <Calendar className="w-3 h-3 text-slate-300" />
                  {new Date(log.timestamp).toLocaleDateString("pt-BR")} {new Date(log.timestamp).toLocaleTimeString("pt-BR")}
                </div>
              </div>

              {/* Description column */}
              <div className="flex-1 min-w-0">
                <p className="text-xs font-medium text-slate-700 leading-relaxed">
                  {log.description}
                </p>
                
                <div className="flex items-center gap-4 mt-2 text-[10px] text-slate-400">
                  <span className="flex items-center gap-1 font-semibold text-slate-500">
                    <User className="w-3 h-3 text-slate-300" />
                    Operador: {log.user}
                  </span>
                  {log.entity && (
                    <span className="font-mono">
                      Entidade: {log.entity} #{log.entityId}
                    </span>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Metadata count */}
      <div className="bg-slate-50 p-3 text-[10px] text-slate-400 text-center font-medium border-t border-slate-100">
        Total exibido: {filteredAudits.length} logs de auditoria
      </div>
    </div>
  );
}
