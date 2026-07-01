export interface ParsedCompany {
  cnpj: string;
  corporateName: string;
}

export interface ParsedEmployee {
  name: string;
  cpf?: string;
  pis?: string;
  registrationNumber?: string;
}

export interface ParsedPunch {
  identification: string; // PIS or CPF
  punchTime: Date;
  lineNumber: number;
  sourceType: "original" | "manual";
}

export interface AFDParseResult {
  company: ParsedCompany | null;
  employees: ParsedEmployee[];
  punches: ParsedPunch[];
  summary: {
    totalLines: number;
    parsedPunches: number;
    parsedEmployees: number;
    hasHeader: boolean;
  };
}

/**
 * Parses an AFD file content string and returns structured objects.
 * Standardizes character positions to zero-based index slices.
 */
export function parseAFD(content: string): AFDParseResult {
  const lines = content.split(/\r?\n/);
  const result: AFDParseResult = {
    company: null,
    employees: [],
    punches: [],
    summary: {
      totalLines: lines.length,
      parsedPunches: 0,
      parsedEmployees: 0,
      hasHeader: false,
    },
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (line.length < 10) continue;

    // Line Number: positions 1-9 (index 0 to 9)
    const lineNumStr = line.substring(0, 9);
    const lineNumber = parseInt(lineNumStr, 10) || (i + 1);

    // Record Type: position 10 (index 9)
    const recordType = line.substring(9, 10);

    if (recordType === "1") {
      // HEADER RECORD (Tipo 1)
      // Identificador de Empregador: position 11 (index 10) -> 1 for CNPJ, 2 for CPF
      const idType = line.substring(10, 11);
      
      // CNPJ/CPF of Company: positions 12-25 (index 11 to 25)
      let cnpj = "";
      if (idType === "1") {
        cnpj = line.substring(11, 25).trim();
      } else {
        cnpj = line.substring(11, 22).trim(); // CPF of company (CAEPF)
      }

      // Corporate Name: positions 38-187 (index 37 to 187)
      const corporateName = line.substring(37, 187).trim();

      if (cnpj && corporateName) {
        result.company = { cnpj, corporateName };
        result.summary.hasHeader = true;
      }
    } else if (recordType === "3" || recordType === "7") {
      // CLOCK PUNCH RECORD (Tipo 3 - REP-C, Tipo 7 - REP-A/REP-P)
      // Date: positions 11-18 (index 10 to 18) -> DDMMYYYY
      const dateStr = line.substring(10, 18);
      // Time: positions 19-22 (index 18 to 22) -> HHMM
      const timeStr = line.substring(18, 22);

      // PIS or CPF of Employee:
      // - Standard Tipo 3 uses positions 23-34 (12 chars) which can be PIS (12 chars) or CPF (11 chars)
      // - Standard Tipo 7 uses positions 23-33 (11 chars) which is CPF (11 chars)
      const rawIdentification = recordType === "3" 
        ? line.substring(22, 34).trim()
        : line.substring(22, 33).trim();

      if (dateStr.length === 8 && timeStr.length === 4 && rawIdentification) {
        const day = parseInt(dateStr.substring(0, 2), 10);
        const month = parseInt(dateStr.substring(2, 4), 10) - 1; // 0-indexed month
        const year = parseInt(dateStr.substring(4, 8), 10);
        const hour = parseInt(timeStr.substring(0, 2), 10);
        const minute = parseInt(timeStr.substring(2, 4), 10);

        if (!isNaN(day) && !isNaN(month) && !isNaN(year) && !isNaN(hour) && !isNaN(minute)) {
          const punchTime = new Date(year, month, day, hour, minute, 0);

          if (!isNaN(punchTime.getTime())) {
            // Standardize identification (trim leading zeros if it is a CPF, etc.)
            let identification = rawIdentification;
            // If 12 chars starting with '0', and remaining is 11, it could be CPF padded
            if (identification.length === 12 && identification.startsWith("0")) {
              const testCpf = identification.substring(1);
              // Standard check: is it likely a CPF or PIS
              if (/^\d{11}$/.test(testCpf)) {
                identification = testCpf;
              }
            }

            result.punches.push({
              identification,
              punchTime,
              lineNumber,
              sourceType: "original",
            });
            result.summary.parsedPunches++;
          }
        }
      }
    } else if (recordType === "5") {
      // EMPLOYEE REGISTRATION RECORD (Tipo 5)
      // Operation Type: position 23 (index 22) -> I (Inclusion), A (Alteration), E (Exclusion)
      const operation = line.substring(22, 23);

      // Position 24 onwards differs based on Portaria 1510 (PIS) vs Portaria 671 (CPF)
      // Let's inspect the record format.
      // In 1510: positions 24-35 (index 23 to 35) is PIS (12 chars), then positions 36-185 is Name (150 chars)
      // In 671 (CPF layout): positions 24-34 (index 23 to 34) is CPF (11 chars), then positions 35-184 is Name (150 chars)
      
      const rawId = line.substring(23, 35).trim();
      
      let name = "";
      let pis: string | undefined;
      let cpf: string | undefined;

      if (rawId.length === 11) {
        // CPF-based registration (671/2021)
        cpf = rawId;
        name = line.substring(34, 184).trim();
      } else if (rawId.length === 12) {
        // PIS-based registration (1510/2009)
        pis = rawId;
        name = line.substring(35, 185).trim();
      } else {
        // Fallback guess: if we have 11 digits it's CPF, 12 digits it's PIS
        const cleanedId = rawId.replace(/\D/g, "");
        if (cleanedId.length === 11) {
          cpf = cleanedId;
          name = line.substring(34).trim();
        } else {
          pis = cleanedId;
          name = line.substring(35).trim();
        }
      }

      // If the operation is not an exclusion ('E'), we should register or update the employee
      if (operation !== "E" && name) {
        result.employees.push({
          name,
          pis,
          cpf,
          registrationNumber: lineNumStr, // use line number or a registration number parsed
        });
        result.summary.parsedEmployees++;
      }
    }
  }

  return result;
}
