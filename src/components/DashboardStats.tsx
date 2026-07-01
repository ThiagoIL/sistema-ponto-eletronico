import React from "react";
import { Users, FileClock, ShieldAlert, Building2, Trash2, ShieldCheck, Clock } from "lucide-react";
import { SystemStats } from "../types";

interface DashboardStatsProps {
  stats: SystemStats | null;
  onResetDatabase: () => void;
  loading: boolean;
}

export default function DashboardStats({ stats, onResetDatabase, loading }: DashboardStatsProps) {
  if (!stats) {
    return (
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 animate-pulse">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="bg-slate-50 h-24 rounded-xl border border-slate-100"></div>
        ))}
      </div>
    );
  }

  // Calculate percentages of compliance
  const total = stats.totalPunches || 1;
  const originalPct = Math.round((stats.originalPunches / total) * 100);
  const manualPct = Math.round((stats.manualPunches / total) * 100);

  const confirmReset = () => {
    if (window.confirm("Atenção: Isso irá apagar permanentemente todas as empresas, funcionários, batidas de ponto e logs de auditoria do banco de dados SQLite. Deseja continuar?")) {
      onResetDatabase();
    }
  };

  return (
    <div id="dashboard-stats" className="space-y-6">
      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Employees */}
        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-indigo-50 text-indigo-600 rounded-lg">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-400 font-medium">Funcionários Ativos</div>
            <div className="text-2xl font-bold text-slate-800" id="stat-employees-count">
              {stats.totalEmployees}
            </div>
          </div>
        </div>

        {/* Total Punches */}
        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4">
          <div className="p-3 bg-emerald-50 text-emerald-600 rounded-lg">
            <FileClock className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs text-slate-400 font-medium">Marcações de Ponto</div>
            <div className="text-2xl font-bold text-slate-800" id="stat-punches-count">
              {stats.totalPunches}
            </div>
          </div>
        </div>

        {/* Original vs Manual Ratio */}
        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center gap-4 col-span-1">
          <div className="p-3 bg-amber-50 text-amber-600 rounded-lg">
            <Clock className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-xs text-slate-400 font-medium flex justify-between">
              <span>Tipo de Origem</span>
              <span className="font-bold font-mono text-amber-600">{originalPct}% Original</span>
            </div>
            <div className="mt-1.5 w-full bg-slate-100 rounded-full h-2 overflow-hidden flex">
              <div className="bg-emerald-500 h-full" style={{ width: `${originalPct}%` }} title="Original de Relógio" />
              <div className="bg-amber-500 h-full" style={{ width: `${manualPct}%` }} title="Inclusão Manual" />
            </div>
            <div className="flex justify-between text-[10px] text-slate-400 mt-1">
              <span>{stats.originalPunches} Relógio</span>
              <span>{stats.manualPunches} Manual</span>
            </div>
          </div>
        </div>

        {/* Companies Count */}
        <div className="bg-white p-4 rounded-xl border border-slate-100 shadow-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-sky-50 text-sky-600 rounded-lg">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs text-slate-400 font-medium">Empresas (AFD)</div>
              <div className="text-2xl font-bold text-slate-800" id="stat-companies-count">
                {stats.totalCompanies}
              </div>
            </div>
          </div>

          <button
            onClick={confirmReset}
            disabled={loading}
            className="p-2 text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer self-start mt-0.5"
            title="Resetar Banco de Dados"
            id="btn-reset-database"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Workplace Location Breakdown (Request 6) */}
      {stats.locationBreakdown && stats.locationBreakdown.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-5" id="stats-location-breakdown">
          <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2 mb-3.5">
            <Building2 className="w-4.5 h-4.5 text-indigo-500" />
            Distribuição por Local de Trabalho / Órgão
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {stats.locationBreakdown.map((loc: any) => (
              <div key={loc.location} className="bg-slate-50/50 border border-slate-100 p-3.5 rounded-xl flex flex-col justify-between hover:bg-slate-50 hover:border-slate-200 transition-all">
                <div>
                  <div className="font-extrabold text-slate-800 truncate text-xs">{loc.location}</div>
                  <div className="text-[9px] text-slate-400 font-extrabold font-mono mt-0.5 uppercase tracking-wide">Órgão Ativo</div>
                </div>
                <div className="flex justify-between items-end mt-4">
                  <div>
                    <span className="text-slate-400 text-[9px] block font-extrabold uppercase">Funcionários</span>
                    <span className="text-xs font-extrabold text-slate-700">{loc.employeesCount}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-slate-400 text-[9px] block font-extrabold uppercase">Batidas</span>
                    <span className="text-xs font-extrabold text-slate-700">{loc.punchesCount}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Live Audit Stream Card */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm p-5">
        <div className="flex items-center justify-between mb-3.5">
          <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
            <ShieldCheck className="w-4.5 h-4.5 text-emerald-500" />
            Auditoria Recente da Portaria 671
          </h3>
          <span className="text-[10px] bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full font-semibold">
            Rastreamento em Tempo Real
          </span>
        </div>

        <div className="divide-y divide-slate-50 max-h-48 overflow-y-auto pr-1 space-y-2">
          {stats.latestAudits.length === 0 ? (
            <div className="text-center py-6 text-xs text-slate-400 italic">
              Nenhuma atividade de auditoria registrada ainda. Importe um arquivo AFD para começar.
            </div>
          ) : (
            stats.latestAudits.map((audit) => (
              <div key={audit.id} className="pt-2 flex items-start gap-2.5 text-xs">
                <span
                  className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${
                    audit.action === "IMPORT_AFD"
                      ? "bg-indigo-500"
                      : audit.action === "MANUAL_PUNCH"
                      ? "bg-amber-500"
                      : audit.action === "ADD_JUSTIFICATION"
                      ? "bg-sky-500"
                      : "bg-rose-500"
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700 font-mono uppercase text-[10px]">
                      {audit.action}
                    </span>
                    <span className="text-[10px] text-slate-400 font-mono">
                      {new Date(audit.timestamp).toLocaleTimeString("pt-BR")}
                    </span>
                  </div>
                  <p className="text-slate-500 mt-0.5 text-xs line-clamp-2">{audit.description}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
