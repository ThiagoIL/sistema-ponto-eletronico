import React, { useState, useRef, useEffect } from "react";
import { Upload, FileText, CheckCircle2, AlertTriangle, Play, HelpCircle, MapPin } from "lucide-react";

interface AFDImporterProps {
  onImportSuccess: () => void;
  token: string;
}

export default function AFDImporter({ onImportSuccess, token }: AFDImporterProps) {
  const [dragActive, setDragActive] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [location, setLocation] = useState("Prefeitura");
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Initialize start and end dates to current month automatically (Request 1)
  useEffect(() => {
    const now = new Date();
    const y = now.getFullYear();
    const m = now.getMonth();
    const firstDay = new Date(y, m, 1);
    const lastDay = new Date(y, m + 1, 0);

    const pad = (n: number) => String(n).padStart(2, "0");
    setStartDate(`${y}-${pad(m + 1)}-01`);
    setEndDate(`${y}-${pad(m + 1)}-${pad(lastDay.getDate())}`);
  }, []);

  // High-fidelity Brazilian Portarias 1510 & 671 compliant template generator for instant testing!
  const generateSampleAFD = () => {
    const today = new Date();
    const dStr = today.getDate().toString().padStart(2, "0") + 
                 (today.getMonth() + 1).toString().padStart(2, "0") + 
                 today.getFullYear();

    return [
      // Tipo 1 - Cabeçalho: CNPJ, Razão Social, REP Número, Período, Data Geração
      `0000000011112345678000199000000000000CONSTRUTORA E METALURGICA BRASIL S/A                                                                           000987654321012340101202630062026${dStr}1030`,
      // Tipo 5 - Cadastro Empregado (Portaria 671 - CPF)
      `0000000025${dStr}1030I000123456781SILVA JUNIOR (CADASTRO CPF)                                                                                                                               `,
      // Tipo 5 - Cadastro Empregado (Portaria 1510 - PIS)
      `0000000035${dStr}1030I123456789012MARIA DE SOUZA (CADASTRO PIS)                                                                                                                            `,
      // Tipo 3 - Batidas Silva Junior (CPF)
      `0000000043${dStr}0800000123456781`,
      `0000000053${dStr}1201000123456781`,
      `0000000063${dStr}1300000123456781`,
      `0000000073${dStr}1805000123456781`,
      // Tipo 3 - Batidas Maria de Souza (PIS)
      `0000000083${dStr}0900123456789012`,
      `0000000093${dStr}1800123456789012`
    ].join("\r\n");
  };

  const handleImportText = async (text: string) => {
    if (!startDate || !endDate) {
      setError("O período de importação (Data Início e Fim) é obrigatório por lei.");
      return;
    }

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/upload", {
        method: "POST",
        headers: { 
          "Content-Type": "application/json",
          "Authorization": `Bearer ${token}`
        },
        body: JSON.stringify({ 
          fileContent: text,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          location: location
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Falha ao processar arquivo.");
      }

      setResult(data);
      onImportSuccess();
    } catch (err: any) {
      setError(err.message || "Erro desconhecido ao carregar arquivo.");
    } finally {
      setLoading(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const file = e.dataTransfer.files[0];
      readFile(file);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      readFile(e.target.files[0]);
    }
  };

  const readFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string;
      handleImportText(text);
    };
    reader.onerror = () => {
      setError("Não foi possível ler o arquivo.");
    };
    reader.readAsText(file);
  };

  const onButtonClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <div id="afd-importer" className="bg-white rounded-xl shadow-sm border border-slate-100 p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h2 className="text-lg font-semibold text-slate-800 flex items-center gap-2">
            <Upload className="w-5 h-5 text-indigo-500" />
            Importação de Arquivo AFD
          </h2>
          <p className="text-xs text-slate-500">
            Selecione o local, defina o período de batidas e faça o envio do arquivo do relógio.
          </p>
        </div>

        <button
          onClick={() => handleImportText(generateSampleAFD())}
          className="text-xs inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-600 hover:bg-indigo-100 font-medium rounded-lg transition-colors cursor-pointer"
          title="Gera um arquivo AFD mock completo para testar instantaneamente"
          id="btn-generate-mock-afd"
        >
          <Play className="w-3.5 h-3.5 fill-indigo-600" />
          Testar com AFD de Exemplo
        </button>
      </div>

      {/* Date Range Filters and Location Select */}
      <div className="bg-slate-50 border border-slate-100 rounded-xl p-4 mb-5 flex flex-col md:flex-row items-end gap-4" id="afd-date-filters">
        <div className="flex-1 w-full min-w-0">
          <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase tracking-wider">
            Local de Importação (UBS, Prefeitura, etc.) *
          </label>
          <div className="relative">
            <select
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full text-xs font-semibold px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-700 outline-hidden focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer"
              id="afd-import-location"
            >
              <option value="Prefeitura">Prefeitura</option>
              <option value="UBS">UBS</option>
              <option value="Pronto Atendimento">Pronto Atendimento</option>
              <option value="CRAS">CRAS</option>
              <option value="Outros">Outros</option>
            </select>
          </div>
        </div>

        <div className="flex-1 w-full min-w-0">
          <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase tracking-wider">
            Período das Batidas: Início (Obrigatório) *
          </label>
          <div className="relative">
            <input
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-700 outline-hidden focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer"
              id="afd-import-start-date"
            />
          </div>
        </div>

        <div className="flex-1 w-full min-w-0">
          <label className="block text-[10px] font-bold text-slate-400 mb-1.5 uppercase tracking-wider">
            Período das Batidas: Fim (Obrigatório) *
          </label>
          <div className="relative">
            <input
              type="date"
              required
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="w-full text-xs font-medium px-3 py-2 bg-white border border-slate-200 rounded-lg text-slate-700 outline-hidden focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer"
              id="afd-import-end-date"
            />
          </div>
        </div>
      </div>

      <div
        className={`relative border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center transition-all ${
          dragActive
            ? "border-indigo-500 bg-indigo-50/50"
            : "border-slate-200 hover:border-slate-300 bg-slate-50/50"
        }`}
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        id="drag-and-drop-zone"
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept=".txt,.afd"
          onChange={handleFileChange}
          id="file-input-element"
        />

        <div className="bg-white p-3 rounded-full shadow-sm mb-3">
          <FileText className="w-8 h-8 text-slate-400" />
        </div>

        <p className="text-sm font-medium text-slate-700 text-center">
          Arraste e solte o arquivo AFD (.txt ou .afd) aqui
        </p>
        <p className="text-xs text-slate-400 text-center mt-1 mb-4">
          ou clique para selecionar do seu dispositivo
        </p>

        <button
          onClick={onButtonClick}
          disabled={loading}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white text-xs font-semibold rounded-lg shadow-sm transition-all cursor-pointer disabled:opacity-50"
          id="btn-select-file"
        >
          {loading ? "Processando arquivo..." : "Selecionar Arquivo"}
        </button>
      </div>

      {/* Error View */}
      {error && (
        <div className="mt-4 p-3.5 bg-rose-50 border border-rose-100 rounded-lg flex items-start gap-2 text-rose-700 text-xs animate-fadeIn">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0 text-rose-500" />
          <div>
            <span className="font-semibold">Erro na importação:</span> {error}
          </div>
        </div>
      )}

      {/* Success Result Summary */}
      {result && result.success && (
        <div className="mt-5 p-4 bg-emerald-50/50 border border-emerald-100 rounded-xl text-xs animate-fadeIn">
          <div className="flex items-center gap-2 text-emerald-800 font-semibold text-sm mb-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            AFD Importado com Sucesso!
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <h4 className="font-semibold text-slate-600 mb-1">Empresa Identificada</h4>
              {result.company ? (
                <div className="bg-white border border-slate-100 p-2.5 rounded-lg">
                  <div className="font-medium text-slate-800 truncate">{result.company.corporateName}</div>
                  <div className="text-slate-400 font-mono mt-0.5">CNPJ: {result.company.cnpj}</div>
                </div>
              ) : (
                <div className="bg-slate-100 p-2.5 rounded-lg text-slate-500 italic">
                  Nenhum cabeçalho (Registro Tipo 1) encontrado no arquivo.
                </div>
              )}
            </div>

            <div>
              <h4 className="font-semibold text-slate-600 mb-1">Resumo do Processamento</h4>
              <div className="bg-white border border-slate-100 p-2.5 rounded-lg space-y-1 text-slate-700 font-medium">
                <div className="flex justify-between">
                  <span>Total de linhas analisadas:</span>
                  <span className="font-mono text-slate-800">{result.summary.totalLines}</span>
                </div>
                <div className="flex justify-between text-emerald-600">
                  <span>Batidas originais importadas:</span>
                  <span className="font-mono font-bold">{result.summary.punchesInserted}</span>
                </div>
                <div className="flex justify-between text-slate-400">
                  <span>Batidas duplicadas ignoradas:</span>
                  <span className="font-mono">{result.summary.punchesSkipped}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Funcionários criados/atualizados:</span>
                  <span className="font-mono text-slate-800">
                    {result.summary.employeesCreated + result.summary.employeesUpdated} (+{result.summary.autoCreatedEmployees} órfãos)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Helpful compliance tip card */}
      <div className="mt-4 flex gap-2 p-3 bg-indigo-50/40 rounded-lg text-xs text-indigo-800">
        <HelpCircle className="w-4 h-4 shrink-0 mt-0.5 text-indigo-500" />
        <p>
          <strong className="font-semibold">Nota de Conformidade Legal:</strong> O parser identifica e cadastra funcionários tanto pelo CPF (Portaria 671/2021) quanto pelo PIS (Portaria 1510/2009). Batidas sem cadastro explícito criam funcionários automáticos para garantir a preservação total de dados de auditoria trabalhista.
        </p>
      </div>
    </div>
  );
}
