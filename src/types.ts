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
}
