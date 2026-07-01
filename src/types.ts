export interface Company {
  id: number;
  cnpj: string;
  corporateName: string;
  createdAt: string;
}

export interface Employee {
  id: number;
  name: string;
  cpf?: string | null;
  pis?: string | null;
  registrationNumber?: string | null;
  import_standard?: "novo" | "antigo" | null; // "novo" (Portaria 671/2021 CPF) vs "antigo" (Portaria 1510/2009 PIS)
  location?: string | null; // e.g. UBS, Pronto Atendimento, CRAS, Prefeitura
  createdAt: string;
  updatedAt: string;
  _count?: {
    punches: number;
  };
}

export interface TimePunch {
  id: number;
  employeeId: number;
  punchTime: string; // ISO DateTime string
  source_type: "original" | "manual";
  afdLineNumber?: number | null;
  justification?: string | null;
  location?: string | null; // Sector/unit where imported
  createdAt: string;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: "adm_master" | "adm_normal" | "colaborador";
  employeeId?: number | null;
  createdAt: string;
}

export interface AuditLog {
  id: number;
  action: string;
  entity: string;
  entityId?: number | null;
  description: string;
  user: string;
  timestamp: string; // ISO DateTime string
}

export interface SystemStats {
  totalEmployees: number;
  totalPunches: number;
  originalPunches: number;
  manualPunches: number;
  totalCompanies: number;
  latestAudits: AuditLog[];
  locationBreakdown?: { location: string; employeesCount: number; punchesCount: number }[];
}

