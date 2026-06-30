import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { prisma } from "./src/lib/db.js";
import { parseAFD } from "./src/lib/afdParser.js";

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware for parsing JSON (increased limit for large AFD files)
  app.use(express.json({ limit: "50mb" }));

  // ==========================================
  // API ROUTES
  // ==========================================

  // Dashboard Overview Stats
  app.get("/api/stats", async (req, res) => {
    try {
      const totalEmployees = await prisma.employee.count();
      const totalPunches = await prisma.timePunch.count();
      const originalPunches = await prisma.timePunch.count({
        where: { source_type: "original" },
      });
      const manualPunches = await prisma.timePunch.count({
        where: { source_type: "manual" },
      });
      const totalCompanies = await prisma.company.count();
      const latestAudits = await prisma.auditLog.findMany({
        take: 5,
        orderBy: { timestamp: "desc" },
      });

      res.json({
        totalEmployees,
        totalPunches,
        originalPunches,
        manualPunches,
        totalCompanies,
        latestAudits,
      });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao buscar estatísticas: " + error.message });
    }
  });

  // Upload and parse AFD file
  app.post("/api/upload", async (req, res) => {
    const { fileContent, startDate, endDate } = req.body;

    if (!fileContent) {
      return res.status(400).json({ error: "Conteúdo do arquivo não fornecido." });
    }

    try {
      // 1. Run AFD parser
      const parseResult = parseAFD(fileContent);
      let companyName = "Não identificada";
      let companyCnpj = "";

      // 2. Handle Company Header
      if (parseResult.company) {
        companyCnpj = parseResult.company.cnpj;
        companyName = parseResult.company.corporateName;

        await prisma.company.upsert({
          where: { cnpj: companyCnpj },
          update: { corporateName: companyName },
          create: {
            cnpj: companyCnpj,
            corporateName: companyName,
          },
        });
      }

      // 3. Handle Employees registrations
      let employeesCreated = 0;
      let employeesUpdated = 0;

      for (const emp of parseResult.employees) {
        let existingEmployee = null;

        if (emp.cpf) {
          existingEmployee = await prisma.employee.findUnique({
            where: { cpf: emp.cpf },
          });
        }
        if (!existingEmployee && emp.pis) {
          existingEmployee = await prisma.employee.findUnique({
            where: { pis: emp.pis },
          });
        }

        if (existingEmployee) {
          await prisma.employee.update({
            where: { id: existingEmployee.id },
            data: {
              name: emp.name,
              registrationNumber: emp.registrationNumber || existingEmployee.registrationNumber,
              cpf: emp.cpf || existingEmployee.cpf,
              pis: emp.pis || existingEmployee.pis,
            },
          });
          employeesUpdated++;
        } else {
          await prisma.employee.create({
            data: {
              name: emp.name,
              cpf: emp.cpf || null,
              pis: emp.pis || null,
              registrationNumber: emp.registrationNumber || null,
            },
          });
          employeesCreated++;
        }
      }

      // 4. Handle Clock-in Punches
      let punchesInserted = 0;
      let punchesSkipped = 0;
      let autoCreatedEmployees = 0;

      // Filter punches by period if provided
      const filteredPunches = parseResult.punches.filter((punch) => {
        if (startDate) {
          const start = new Date(`${startDate}T00:00:00`);
          if (punch.punchTime < start) return false;
        }
        if (endDate) {
          const end = new Date(`${endDate}T23:59:59.999`);
          if (punch.punchTime > end) return false;
        }
        return true;
      });

      for (const punch of filteredPunches) {
        let employee = await prisma.employee.findFirst({
          where: {
            OR: [
              { cpf: punch.identification },
              { pis: punch.identification },
            ],
          },
        });

        // Auto-create employee placeholder if not found
        if (!employee) {
          const isCpf = punch.identification.length === 11;
          const placeholderName = isCpf
            ? `Funcionário Importado (CPF: ${punch.identification})`
            : `Funcionário Importado (PIS: ${punch.identification})`;

          employee = await prisma.employee.create({
            data: {
              name: placeholderName,
              cpf: isCpf ? punch.identification : null,
              pis: !isCpf ? punch.identification : null,
              registrationNumber: `Auto (Linha ${punch.lineNumber})`,
            },
          });

          autoCreatedEmployees++;

          // Create audit log for auto-created employee
          await prisma.auditLog.create({
            data: {
              action: "CREATE_EMPLOYEE",
              entity: "Employee",
              entityId: employee.id,
              description: `Cadastro automático gerado por batida órfã no AFD na linha ${punch.lineNumber} (Identificação: ${punch.identification}).`,
              user: "Sistema (AFD Parser)",
            },
          });
        }

        // Prevent duplicate punch insertions (same employee, same exact time)
        const existingPunch = await prisma.timePunch.findFirst({
          where: {
            employeeId: employee.id,
            punchTime: punch.punchTime,
            source_type: "original",
          },
        });

        if (!existingPunch) {
          await prisma.timePunch.create({
            data: {
              employeeId: employee.id,
              punchTime: punch.punchTime,
              source_type: "original",
              afdLineNumber: punch.lineNumber,
            },
          });
          punchesInserted++;
        } else {
          punchesSkipped++;
        }
      }

      // 5. Create System Audit Log
      const filterInfo = (startDate || endDate) ? ` (Filtro Período: ${startDate || "Início"} até ${endDate || "Fim"})` : "";
      const auditDescription = `Processamento de arquivo AFD concluído${filterInfo}. Batidas importadas: ${punchesInserted}, Duplicatas ignoradas: ${punchesSkipped}, Funcionários criados: ${employeesCreated} (e ${autoCreatedEmployees} órfãos), Funcionários atualizados: ${employeesUpdated}.`;
      await prisma.auditLog.create({
        data: {
          action: "IMPORT_AFD",
          entity: "Company",
          description: auditDescription,
          user: "Administrador",
        },
      });

      res.json({
        success: true,
        company: parseResult.company,
        summary: {
          totalLines: parseResult.summary.totalLines,
          employeesCreated,
          employeesUpdated,
          autoCreatedEmployees,
          punchesInserted,
          punchesSkipped,
        },
      });
    } catch (error: any) {
      res.status(500).json({ error: "Erro no processamento do arquivo AFD: " + error.message });
    }
  });

  // List Employees with optional search filter
  app.get("/api/employees", async (req, res) => {
    const { search } = req.query;

    try {
      let whereClause = {};

      if (search) {
        const queryStr = String(search).trim();
        whereClause = {
          OR: [
            { name: { contains: queryStr } },
            { cpf: { contains: queryStr } },
            { pis: { contains: queryStr } },
            { registrationNumber: { contains: queryStr } },
          ],
        };
      }

      const employees = await prisma.employee.findMany({
        where: whereClause,
        orderBy: { name: "asc" },
        include: {
          _count: {
            select: { punches: true },
          },
        },
      });

      res.json(employees);
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao buscar funcionários: " + error.message });
    }
  });

  // Get Employee details and punches with date range filters
  app.get("/api/employees/:id", async (req, res) => {
    const employeeId = parseInt(req.params.id, 10);
    const { startDate, endDate, dateType } = req.query;

    if (isNaN(employeeId)) {
      return res.status(400).json({ error: "ID de funcionário inválido." });
    }

    try {
      const employee = await prisma.employee.findUnique({
        where: { id: employeeId },
      });

      if (!employee) {
        return res.status(404).json({ error: "Funcionário não encontrado." });
      }

      // Base query for punches
      let wherePunchClause: any = {
        employeeId: employeeId,
      };

      const isImportFilter = dateType === "import";
      const filterField = isImportFilter ? "createdAt" : "punchTime";

      // Handle date filters
      if (startDate || endDate) {
        wherePunchClause[filterField] = {};
        if (startDate) {
          wherePunchClause[filterField].gte = new Date(String(startDate) + "T00:00:00");
        }
        if (endDate) {
          wherePunchClause[filterField].lte = new Date(String(endDate) + "T23:59:59");
        }
      }

      const punches = await prisma.timePunch.findMany({
        where: wherePunchClause,
        orderBy: { punchTime: "asc" },
      });

      res.json({
        employee,
        punches,
      });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao buscar detalhes do funcionário: " + error.message });
    }
  });

  // Insert a Manual Punch (Portaria 671/2021 permits manually log, but requires a rigorous justification)
  app.post("/api/employees/:id/punches", async (req, res) => {
    const employeeId = parseInt(req.params.id, 10);
    const { punchTime, justification } = req.body;

    if (isNaN(employeeId)) {
      return res.status(400).json({ error: "ID de funcionário inválido." });
    }

    if (!punchTime) {
      return res.status(400).json({ error: "Horário da marcação é obrigatório." });
    }

    if (!justification || justification.trim().length < 5) {
      return res.status(400).json({
        error: "Uma justificativa clara com pelo menos 5 caracteres é exigida por lei (Portaria 671/2021) para marcações manuais.",
      });
    }

    try {
      const employee = await prisma.employee.findUnique({
        where: { id: employeeId },
      });

      if (!employee) {
        return res.status(404).json({ error: "Funcionário não encontrado." });
      }

      const parsedPunchTime = new Date(punchTime);

      // Create manual punch
      const newPunch = await prisma.timePunch.create({
        data: {
          employeeId: employee.id,
          punchTime: parsedPunchTime,
          source_type: "manual",
          justification: justification.trim(),
        },
      });

      // Log in AuditLog
      await prisma.auditLog.create({
        data: {
          action: "MANUAL_PUNCH",
          entity: "TimePunch",
          entityId: newPunch.id,
          description: `Marcação manual adicionada para ${employee.name} em ${parsedPunchTime.toLocaleString("pt-BR")}. Justificativa: "${justification.trim()}"`,
          user: "Administrador",
        },
      });

      res.status(201).json({ success: true, punch: newPunch });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao adicionar marcação manual: " + error.message });
    }
  });

  // Justify or edit justification of an existing punch
  // LEGAL NOTE: Original punches imported from clock (AFD Tipo 3) are IMMUTABLE.
  // However, we can log a justification/comment associated with them (e.g. forgot to check out, system failure, etc.)
  // without altering the original record value itself.
  app.post("/api/punches/:id/justify", async (req, res) => {
    const punchId = parseInt(req.params.id, 10);
    const { justification } = req.body;

    if (isNaN(punchId)) {
      return res.status(400).json({ error: "ID de marcação inválido." });
    }

    if (!justification || justification.trim().length < 5) {
      return res.status(400).json({
        error: "Justificativa de pelo menos 5 caracteres é obrigatória.",
      });
    }

    try {
      const punch = await prisma.timePunch.findUnique({
        where: { id: punchId },
        include: { employee: true },
      });

      if (!punch) {
        return res.status(404).json({ error: "Marcação não encontrada." });
      }

      // Check legality: Ensure we are NOT altering the punchTime or type of original clock records.
      // We only update the justification column which leaves the original clock-time and source_type fully intact and immutable.
      const updatedPunch = await prisma.timePunch.update({
        where: { id: punchId },
        data: {
          justification: justification.trim(),
        },
      });

      // Audit log the justification action
      await prisma.auditLog.create({
        data: {
          action: "ADD_JUSTIFICATION",
          entity: "TimePunch",
          entityId: punchId,
          description: `Justificativa registrada para a marcação de ${punch.employee.name} do dia ${punch.punchTime.toLocaleString("pt-BR")} (${punch.source_type}). Justificativa: "${justification.trim()}"`,
          user: "Administrador",
        },
      });

      res.json({ success: true, punch: updatedPunch });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao justificar marcação: " + error.message });
    }
  });

  // Get audit logs
  app.get("/api/audits", async (req, res) => {
    try {
      const audits = await prisma.auditLog.findMany({
        orderBy: { timestamp: "desc" },
        take: 100, // Limit to last 100 for display
      });
      res.json(audits);
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao buscar registros de auditoria: " + error.message });
    }
  });

  // Delete an employee (useful for reset/debugging)
  app.delete("/api/employees/:id", async (req, res) => {
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: "ID inválido." });

    try {
      const emp = await prisma.employee.delete({
        where: { id },
      });
      await prisma.auditLog.create({
        data: {
          action: "DELETE_EMPLOYEE",
          entity: "Employee",
          entityId: id,
          description: `Funcionário excluído: ${emp.name} (CPF: ${emp.cpf || "N/A"}). Todas as suas batidas foram apagadas em cascata.`,
          user: "Administrador",
        },
      });
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao excluir funcionário: " + error.message });
    }
  });

  // Reset Database option (extremely handy for testing parsers!)
  app.post("/api/reset", async (req, res) => {
    try {
      await prisma.timePunch.deleteMany({});
      await prisma.employee.deleteMany({});
      await prisma.company.deleteMany({});
      await prisma.auditLog.deleteMany({});

      await prisma.auditLog.create({
        data: {
          action: "RESET_DATABASE",
          entity: "System",
          description: "Banco de dados limpo para reimportação de testes.",
          user: "Administrador",
        },
      });

      res.json({ success: true, message: "Banco de dados limpo com sucesso." });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao resetar banco de dados: " + error.message });
    }
  });

  // ==========================================
  // VITE DEV SERVER / STATIC ASSETS
  // ==========================================

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Ponto Eletrônico System] Server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
});
