import React, { useState, useEffect } from "react";
import { Calendar, Clock, Plus, HelpCircle, FileText, Send, AlertCircle, Edit3, X } from "lucide-react";
import { Employee, TimePunch } from "../types";

interface EmployeeMirrorProps {
  employeeId: number;
  onRefreshStats: () => void;
  token: string;
  currentUser: { id: number; role: string };
}

export default function EmployeeMirror({ employeeId, onRefreshStats, token, currentUser }: EmployeeMirrorProps) {
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [punches, setPunches] = useState<TimePunch[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Period filters - defaulting to current month's range automatically (Request 2)
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [dateType, setDateType] = useState<"punch" | "import">("punch");

  // UI state for adding manual punch
  const [showAddManual, setShowAddManual] = useState(false);
  const [manualTime, setManualTime] = useState("");
  const [manualDate, setManualDate] = useState("");
  const [manualJustification, setManualJustification] = useState("");
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualLoading, setManualLoading] = useState(false);

  // UI state for justifying an existing punch
  const [justifyingPunch, setJustifyingPunch] = useState<TimePunch | null>(null);
  const [justificationText, setJustificationText] = useState("");
  const [justificationError, setJustificationError] = useState<string | null>(null);
  const [justificationLoading, setJustificationLoading] = useState(false);

  const fetchMirrorData = async () => {
    setLoading(true);
    setError(null);
    try {
      let url = `/api/employees/${employeeId}`;
      const params = new URLSearchParams();
      if (startDate) params.append("startDate", startDate);
      if (endDate) params.append("endDate", endDate);
      params.append("dateType", dateType);
      
      const queryString = params.toString();
      if (queryString) url += `?${queryString}`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` }
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Falha ao buscar espelho de ponto.");
      }

      setEmployee(data.employee);
      setPunches(data.punches);
    } catch (err: any) {
      setError(err.message || "Erro de conexão.");
    } finally {
      setLoading(false);
    }
  };

  // Prefill dates with current month (Request 2)
  useEffect(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const lastDay = new Date(y, m + 1, 0);

    const pad = (n: number) => String(n).padStart(2, "0");
    setStartDate(`${y}-${pad(m + 1)}-01`);
    setEndDate(`${y}-${pad(m + 1)}-${pad(lastDay.getDate())}`);
  }, [employeeId]);

  useEffect(() => {
    if (startDate && endDate) {
      fetchMirrorData();
    }
    setShowAddManual(false);
    setJustifyingPunch(null);
  }, [employeeId, startDate, endDate, dateType]);

  const handleAddManualPunchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualError(null);

    if (!manualDate || !manualTime) {
      setManualError("Por favor, preencha a data e o horário da batida.");
      return;
    }

    if (!manualJustification || manualJustification.trim().length < 5) {
      setManualError("A Portaria 671 exige uma justificativa clara (mínimo 5 caracteres) para inclusões manuais.");
      return;
    }

    setManualLoading(true);
    try {
      // Assemble full ISO string
      const punchTimeISO = `${manualDate}T${manualTime}:00`;
      
      const response = await fetch(`/api/employees/${employeeId}/punches`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          punchTime: punchTimeISO,
          justification: manualJustification,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Falha ao registrar marcação manual.");
      }

      // Success
      setShowAddManual(false);
      setManualDate("");
      setManualTime("");
      setManualJustification("");
      fetchMirrorData();
      onRefreshStats();
    } catch (err: any) {
      setManualError(err.message);
    } finally {
      setManualLoading(false);
    }
  };

  const handleJustifySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!justifyingPunch) return;
    setJustificationError(null);

    if (!justificationText || justificationText.trim().length < 5) {
      setJustificationError("Forneça uma justificativa detalhada (mínimo 5 caracteres).");
      return;
    }

    setJustificationLoading(true);
    try {
      const response = await fetch(`/api/punches/${justifyingPunch.id}/justify`, {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({
          justification: justificationText,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Falha ao registrar justificativa.");
      }

      setJustifyingPunch(null);
      setJustificationText("");
      fetchMirrorData();
      onRefreshStats();
    } catch (err: any) {
      setJustificationError(err.message);
    } finally {
      setJustificationLoading(false);
    }
  };

  const startJustifying = (punch: TimePunch) => {
    setJustifyingPunch(punch);
    setJustificationText(punch.justification || "");
    setJustificationError(null);
  };

  // Grouping punches by date for mirror grid
  const groupPunchesByDay = () => {
    const groups: { [key: string]: TimePunch[] } = {};

    punches.forEach((punch) => {
      // Convert to local YYYY-MM-DD
      const dateObj = new Date(punch.punchTime);
      const year = dateObj.getFullYear();
      const month = String(dateObj.getMonth() + 1).padStart(2, "0");
      const day = String(dateObj.getDate()).padStart(2, "0");
      const key = `${year}-${month}-${day}`;

      if (!groups[key]) {
        groups[key] = [];
      }
      groups[key].push(punch);
    });

    // Return sorted keys
    return Object.keys(groups)
      .sort((a, b) => a.localeCompare(b))
      .map((key) => {
        // format to display (dd/mm/yyyy)
        const [year, month, day] = key.split("-");
        return {
          rawDate: key,
          displayDate: `${day}/${month}/${year}`,
          punchesList: groups[key].sort((punchA, punchB) =>
            punchA.punchTime.localeCompare(punchB.punchTime)
          ),
        };
      });
  };

  const groupedDays = groupPunchesByDay();

  if (loading && !employee) {
    return (
      <div className="bg-white rounded-xl border border-slate-100 p-8 shadow-sm text-center">
        <div className="text-slate-400 text-xs italic animate-pulse">Carregando espelho de ponto...</div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="bg-slate-50 rounded-xl border border-slate-100 p-10 shadow-sm text-center">
        <Clock className="w-10 h-10 text-slate-300 mx-auto mb-3" />
        <p className="text-sm font-semibold text-slate-600">Nenhum funcionário selecionado</p>
        <p className="text-xs text-slate-400 mt-1">
          Selecione um funcionário na lista lateral para ver seu espelho de ponto.
        </p>
      </div>
    );
  }

  return (
    <div id="employee-mirror" className="space-y-6">
      {/* Profile Header */}
      <div className="bg-gradient-to-r from-slate-800 to-slate-900 rounded-xl p-5 text-white shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="text-[10px] uppercase tracking-wider font-bold text-indigo-300 font-mono">
              Espelho de Ponto Individual
            </div>
            <h2 className="text-lg font-bold mt-1" id="mirror-employee-name">
              {employee.name}
            </h2>
            <div className="flex flex-wrap gap-x-4 gap-y-1 mt-2 text-xs text-slate-300 font-medium">
              <span>Matrícula: <strong className="text-white">{employee.registrationNumber || "N/A"}</strong></span>
              {employee.cpf && <span>CPF: <strong className="text-white font-mono">{employee.cpf}</strong></span>}
              {employee.pis && <span>PIS: <strong className="text-white font-mono">{employee.pis}</strong></span>}
              {employee.location && <span>Local: <strong className="text-indigo-200">{employee.location}</strong></span>}
              {employee.import_standard && <span>Formato CPF: <strong className="text-indigo-200 font-bold uppercase">{employee.import_standard}</strong></span>}
            </div>
          </div>

          {currentUser.role !== "colaborador" && (
            <button
              onClick={() => {
                setShowAddManual(!showAddManual);
                setJustifyingPunch(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-indigo-500 hover:bg-indigo-600 font-bold text-xs rounded-lg shadow transition-colors cursor-pointer text-white self-start md:self-auto"
              id="btn-add-manual-punch"
            >
              <Plus className="w-3.5 h-3.5" />
              Lançar Batida Manual
            </button>
          )}
        </div>
      </div>

      {/* Manual Entry Form */}
      {showAddManual && (
        <div className="bg-amber-50/50 border border-amber-200/60 rounded-xl p-5 animate-slideDown">
          <div className="flex items-center justify-between mb-3 pb-1 border-b border-amber-200/40">
            <h4 className="text-xs font-bold text-amber-800 flex items-center gap-1.5">
              <AlertCircle className="w-4 h-4" />
              Inclusão Manual de Batida (Portaria 671/2021)
            </h4>
            <button
              onClick={() => setShowAddManual(false)}
              className="text-amber-600 hover:text-amber-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleAddManualPunchSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Data</label>
                <input
                  type="date"
                  value={manualDate}
                  onChange={(e) => setManualDate(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium focus:outline-none focus:border-amber-500"
                  required
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Horário (HH:MM)</label>
                <input
                  type="time"
                  value={manualTime}
                  onChange={(e) => setManualTime(e.target.value)}
                  className="w-full px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium focus:outline-none focus:border-amber-500 font-mono"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">
                Justificativa Obrigatória (Portaria 671)
              </label>
              <textarea
                rows={2}
                placeholder="Exemplo: Esquecimento de marcação / Serviço externo autorizado."
                value={manualJustification}
                onChange={(e) => setManualJustification(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium focus:outline-none focus:border-amber-500 text-slate-700 placeholder-slate-400"
                required
              />
              <span className="text-[10px] text-amber-600 mt-1 block">
                * Conforme Portaria 671 do MTE, batidas manuais exigem motivação expressa e ficam registradas nos logs de auditoria trabalhista.
              </span>
            </div>

            {manualError && (
              <p className="text-[11px] text-rose-600 font-medium flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {manualError}
              </p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAddManual(false)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold rounded-lg text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={manualLoading}
                className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg text-xs cursor-pointer disabled:opacity-50 inline-flex items-center gap-1"
              >
                {manualLoading ? "Processando..." : "Registrar Batida"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Justification form */}
      {justifyingPunch && (
        <div className="bg-sky-50 border border-sky-200 rounded-xl p-5 animate-slideDown">
          <div className="flex items-center justify-between mb-3 pb-1 border-b border-sky-200">
            <h4 className="text-xs font-bold text-sky-800 flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-sky-600" />
              Motivar/Justificar Marcação do dia {new Date(justifyingPunch.punchTime).toLocaleDateString("pt-BR")}
            </h4>
            <button
              onClick={() => setJustifyingPunch(null)}
              className="text-sky-600 hover:text-sky-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-[11px] text-slate-500 mb-3 leading-relaxed">
            As marcações originais importadas são <strong className="text-slate-800 uppercase text-[10px]">imutáveis por lei</strong>. Esta ação anexa um esclarecimento ou justificativa ao espelho de ponto sem alterar a batida física, garantindo a rastreabilidade da auditoria.
          </p>

          <form onSubmit={handleJustifySubmit} className="space-y-3.5">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 mb-1 uppercase">Justificativa</label>
              <textarea
                rows={2}
                placeholder="Exemplo: Inconsistência justificada devido a viagem corporativa externa."
                value={justificationText}
                onChange={(e) => setJustificationText(e.target.value)}
                className="w-full px-3 py-1.5 border border-slate-200 bg-white rounded-lg text-xs font-medium focus:outline-none focus:border-sky-500 text-slate-700 placeholder-slate-400"
                required
              />
            </div>

            {justificationError && (
              <p className="text-[11px] text-rose-600 font-medium flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                {justificationError}
              </p>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setJustifyingPunch(null)}
                className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 font-semibold rounded-lg text-xs cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={justificationLoading}
                className="px-4 py-1.5 bg-sky-600 hover:bg-sky-700 text-white font-semibold rounded-lg text-xs cursor-pointer disabled:opacity-50"
              >
                {justificationLoading ? "Salvando..." : "Salvar Justificativa"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Date Period Filters */}
      <div className="bg-white rounded-xl border border-slate-100 p-4 shadow-sm">
        <div className="flex flex-col md:flex-row items-stretch md:items-end gap-3">
          <div className="shrink-0 min-w-[190px]">
            <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">Filtrar Por</label>
            <div className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-lg">
              <button
                type="button"
                onClick={() => setDateType("punch")}
                className={`py-1 px-2 text-center text-[10px] font-semibold rounded-md transition-all cursor-pointer ${
                  dateType === "punch"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Data da Batida
              </button>
              <button
                type="button"
                onClick={() => setDateType("import")}
                className={`py-1 px-2 text-center text-[10px] font-semibold rounded-md transition-all cursor-pointer ${
                  dateType === "import"
                    ? "bg-white text-indigo-700 shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Data de Importação
              </button>
            </div>
          </div>

          <div className="flex-1 min-w-0">
            <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">
              {dateType === "punch" ? "Data Inicial da Batida" : "Data Inicial de Importação"}
            </label>
            <div className="relative">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:border-indigo-500 text-slate-600"
                id="filter-start-date"
              />
              <Calendar className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          <div className="flex-1 min-w-0">
            <label className="block text-[10px] font-bold text-slate-400 mb-1 uppercase">
              {dateType === "punch" ? "Data Final da Batida" : "Data Final de Importação"}
            </label>
            <div className="relative">
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 border border-slate-200 rounded-lg text-xs font-medium focus:outline-none focus:border-indigo-500 text-slate-600"
                id="filter-end-date"
              />
              <Calendar className="w-4 h-4 text-slate-400 absolute left-2.5 top-2.5 pointer-events-none" />
            </div>
          </div>

          {(startDate || endDate) && (
            <button
              onClick={() => {
                setStartDate("");
                setEndDate("");
              }}
              className="px-3 py-2 text-xs font-semibold text-rose-500 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer shrink-0"
              id="btn-clear-period-filters"
            >
              Limpar Filtros
            </button>
          )}
        </div>
      </div>

      {/* Punches Grid Mirror Card */}
      <div className="bg-white rounded-xl border border-slate-100 shadow-sm overflow-hidden">
        <div className="bg-slate-50 p-4 border-b border-slate-100 flex items-center justify-between">
          <div className="text-xs font-bold text-slate-700 uppercase flex items-center gap-1.5">
            <Clock className="w-4 h-4 text-slate-500" />
            Espelho de Ponto Organizado por Dia
          </div>
          <span className="text-[10px] text-slate-400 font-semibold">
            {groupedDays.length} dias com atividade
          </span>
        </div>

        <div className="divide-y divide-slate-100">
          {groupedDays.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs italic">
              {startDate || endDate
                ? "Nenhum ponto registrado no período selecionado."
                : "Sem batidas importadas no banco de dados para este funcionário."}
            </div>
          ) : (
            groupedDays.map((day) => {
              // Standard work hours sanity check (odd number of punches is usually a forgotten clock)
              const hasIncompletePunches = day.punchesList.length % 2 !== 0;

              return (
                <div key={day.rawDate} className="p-4 sm:p-5 flex flex-col md:flex-row md:items-start gap-4">
                  {/* Calendar Badge */}
                  <div className="w-28 shrink-0">
                    <div className="text-xs font-bold text-slate-700">{day.displayDate}</div>
                    <div className="text-[10px] text-slate-400 mt-0.5 font-medium">
                      {new Date(day.rawDate + "T12:00:00").toLocaleDateString("pt-BR", {
                        weekday: "long",
                      })}
                    </div>
                    {hasIncompletePunches && (
                      <span className="inline-block mt-1 bg-amber-50 text-amber-700 border border-amber-200 text-[9px] px-1.5 py-0.5 rounded font-bold">
                        Marcação Ímpar
                      </span>
                    )}
                  </div>

                  {/* Daily Punches Bubbles */}
                  <div className="flex-1 flex flex-wrap gap-3">
                    {day.punchesList.map((punch) => {
                      const timeStr = new Date(punch.punchTime).toLocaleTimeString("pt-BR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      });

                      const isOriginal = punch.source_type === "original";

                      return (
                        <div
                          key={punch.id}
                          onClick={() => {
                            if (currentUser.role !== "colaborador") {
                              startJustifying(punch);
                            }
                          }}
                          className={`group relative flex items-center gap-2 p-2 rounded-lg border text-xs transition-all ${
                            currentUser.role !== "colaborador" ? "cursor-pointer" : "cursor-default"
                          } ${
                            isOriginal
                              ? "bg-emerald-50/40 hover:bg-emerald-50 border-emerald-100/80 hover:border-emerald-200"
                              : "bg-amber-50/40 hover:bg-amber-50 border-amber-100/80 hover:border-amber-200"
                          }`}
                          title={currentUser.role !== "colaborador" ? "Clique para motivar/justificar esta marcação" : undefined}
                          id={`punch-bubble-${punch.id}`}
                        >
                          {/* Circle status indicator */}
                          <div
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              isOriginal ? "bg-emerald-500" : "bg-amber-500"
                            }`}
                          />

                          {/* Time display */}
                          <div>
                            <div className="font-bold text-slate-800 font-mono text-xs">{timeStr}</div>
                            <div className="text-[8px] text-slate-400 font-medium">
                              {isOriginal ? "Original (AFD)" : "Manual"}
                            </div>
                          </div>

                          {/* Edit justification button icon */}
                          {currentUser.role !== "colaborador" && (
                            <div className="w-5 h-5 flex items-center justify-center text-slate-400 hover:text-slate-600 rounded bg-white border border-slate-100 shadow-sm opacity-0 group-hover:opacity-100 transition-opacity">
                              <Edit3 className="w-3 h-3" />
                            </div>
                          )}

                          {/* Justification snippet indicator */}
                          {punch.justification && (
                            <div className="absolute -top-1.5 -right-1 bg-sky-500 text-white text-[8px] px-1 rounded-full font-bold">
                              ✓
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Justifications list underneath for readability */}
                  <div className="w-full md:w-64 shrink-0 bg-slate-50/60 rounded-lg p-2.5 text-[11px] text-slate-500 space-y-1.5 border border-slate-100/60 self-stretch flex flex-col justify-center">
                    {day.punchesList.some((p) => p.justification) ? (
                      day.punchesList
                        .filter((p) => p.justification)
                        .map((p) => {
                          const t = new Date(p.punchTime).toLocaleTimeString("pt-BR", {
                            hour: "2-digit",
                            minute: "2-digit",
                          });
                          return (
                            <div key={p.id} className="border-l-2 border-indigo-400 pl-1.5 leading-relaxed">
                              <span className="font-bold text-slate-600 font-mono">{t}:</span> "{p.justification}"
                            </div>
                          );
                        })
                    ) : (
                      <div className="italic text-slate-400 text-[10px] text-center">Sem observações anexadas</div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
