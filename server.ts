import express from "express";
import path from "path";
import crypto from "crypto";
import { createServer as createViteServer } from "vite";
import { prisma } from "./src/lib/db.js";
import { parseAFD } from "./src/lib/afdParser.js";

const JWT_SECRET = process.env.JWT_SECRET || "sua_chave_secreta_aqui";

// Secure token helpers using built-in crypto (self-contained JWT-like structure)
function generateToken(payload: any): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const data = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const signature = crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${data}`).digest("base64url");
  return `${header}.${data}.${signature}`;
}

function verifyToken(token: string): any | null {
  try {
    const [header, data, signature] = token.split(".");
    if (!header || !data || !signature) return null;
    const expectedSig = crypto.createHmac("sha256", JWT_SECRET).update(`${header}.${data}`).digest("base64url");
    if (signature !== expectedSig) return null;
    return JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

// Auth Middleware to protect API routes
interface AuthenticatedRequest extends express.Request {
  user?: {
    id: number;
    name: string;
    email: string;
    role: "adm_master" | "adm_normal" | "colaborador";
    employeeId?: number | null;
  };
}

const authenticateToken = (req: AuthenticatedRequest, res: express.Response, next: express.NextFunction) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ error: "Acesso negado. Token não fornecido." });
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(403).json({ error: "Sessão inválida ou expirada." });
  }

  req.user = decoded;
  next();
};

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware for parsing JSON (increased limit for large AFD files)
  app.use(express.json({ limit: "50mb" }));

  // ==========================================
  // AUTHENTICATION API ROUTES
  // ==========================================

  app.post("/api/auth/login", async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: "E-mail e senha são obrigatórios." });
    }

    try {
      // Find user. Can login by email directly
      let user = await prisma.user.findUnique({
        where: { email: email.trim().toLowerCase() },
      });

      // Also support login by matching employee CPF if they are a colaborador
      if (!user) {
        // Try to match a colaborador email / CPF
        const cleaned = email.trim().replace(/\D/g, "");
        if (cleaned.length === 11) {
          // It's a CPF, let's find the Employee first
          const emp = await prisma.employee.findUnique({ where: { cpf: cleaned } });
          if (emp) {
            // Find user linked to this employee
            const users = await prisma.user.findMany();
            user = users.find((u: any) => u.employeeId === emp.id) || null;
          }
        }
      }

      if (!user) {
        return res.status(401).json({ error: "Usuário ou senha inválidos." });
      }

      // Hash check
      const inputHashed = crypto.createHash("sha256").update(password).digest("hex");
      if (user.password !== inputHashed && user.password !== password) { // Support simple check during fallback debug
        return res.status(401).json({ error: "Usuário ou senha inválidos." });
      }

      // Generate session token
      const tokenPayload = {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        employeeId: user.employeeId,
      };

      const token = generateToken(tokenPayload);

      res.json({
        success: true,
        token,
        user: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          employeeId: user.employeeId,
        },
      });
    } catch (error: any) {
      res.status(500).json({ error: "Erro no servidor durante login: " + error.message });
    }
  });

  app.get("/api/auth/me", authenticateToken, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  // ==========================================
  // USER MANAGEMENT API ROUTES
  // ==========================================

  app.get("/api/users", authenticateToken, async (req: AuthenticatedRequest, res) => {
    if (req.user?.role !== "adm_master" && req.user?.role !== "adm_normal") {
      return res.status(403).json({ error: "Acesso não autorizado." });
    }
    try {
      const users = await prisma.user.findMany();
      const safeUsers = users.map((u: any) => ({
        id: u.id,
        name: u.name,
        email: u.email,
        role: u.role,
        employeeId: u.employeeId,
        createdAt: u.createdAt,
      }));
      res.json(safeUsers);
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao buscar usuários: " + error.message });
    }
  });

  app.post("/api/users", authenticateToken, async (req: AuthenticatedRequest, res) => {
    if (req.user?.role !== "adm_master") {
      return res.status(403).json({ error: "Apenas Administradores Master podem cadastrar usuários do sistema." });
    }
    const { name, email, password, role, employeeId } = req.body;
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: "Todos os campos obrigatórios devem ser preenchidos." });
    }
    try {
      const existing = await prisma.user.findUnique({ where: { email: email.trim().toLowerCase() } });
      if (existing) {
        return res.status(400).json({ error: "Este e-mail já está cadastrado." });
      }

      const hashedPassword = crypto.createHash("sha256").update(password).digest("hex");

      const newUser = await prisma.user.create({
        data: {
          name,
          email: email.trim().toLowerCase(),
          password: hashedPassword,
          role,
          employeeId: employeeId ? parseInt(employeeId, 10) : null,
        },
      });

      await prisma.auditLog.create({
        data: {
          action: "CREATE_USER",
          entity: "User",
          entityId: newUser.id,
          description: `Novo usuário do sistema criado: ${newUser.name} (${newUser.role})`,
          user: req.user.name,
        },
      });

      res.status(201).json({ success: true, user: { id: newUser.id, name: newUser.name, email: newUser.email, role: newUser.role } });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao criar usuário: " + error.message });
    }
  });

  app.put("/api/users/:id", authenticateToken, async (req: AuthenticatedRequest, res) => {
    if (req.user?.role !== "adm_master") {
      return res.status(403).json({ error: "Apenas Administradores Master podem alterar usuários do sistema." });
    }
    const id = parseInt(req.params.id, 10);
    const { name, email, password, role, employeeId } = req.body;
    if (isNaN(id)) return res.status(400).json({ error: "ID de usuário inválido." });

    try {
      const updateData: any = {};
      if (name !== undefined) updateData.name = name;
      if (email !== undefined) updateData.email = email.trim().toLowerCase();
      if (password) {
        updateData.password = crypto.createHash("sha256").update(password).digest("hex");
      }
      if (role !== undefined) updateData.role = role;
      if (employeeId !== undefined) updateData.employeeId = employeeId ? parseInt(employeeId, 10) : null;

      const updatedUser = await prisma.user.update({
        where: { id },
        data: updateData,
      });

      await prisma.auditLog.create({
        data: {
          action: "UPDATE_USER",
          entity: "User",
          entityId: id,
          description: `Usuário do sistema atualizado: ${updatedUser.name} (${updatedUser.role})`,
          user: req.user.name,
        },
      });

      res.json({ success: true, user: { id: updatedUser.id, name: updatedUser.name, email: updatedUser.email, role: updatedUser.role } });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao atualizar usuário: " + error.message });
    }
  });

  app.delete("/api/users/:id", authenticateToken, async (req: AuthenticatedRequest, res) => {
    if (req.user?.role !== "adm_master") {
      return res.status(403).json({ error: "Apenas Administradores Master podem excluir usuários do sistema." });
    }
    const id = parseInt(req.params.id, 10);
    if (isNaN(id)) return res.status(400).json({ error: "ID de usuário inválido." });

    if (id === req.user.id) {
      return res.status(400).json({ error: "Você não pode excluir a sua própria conta." });
    }

    try {
      const deletedUser = await prisma.user.delete({ where: { id } });

      await prisma.auditLog.create({
        data: {
          action: "DELETE_USER",
          entity: "User",
          entityId: id,
          description: `Usuário do sistema excluído: ${deletedUser.name} (${deletedUser.role})`,
          user: req.user.name,
        },
      });

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao excluir usuário: " + error.message });
    }
  });

  // Dashboard Overview Stats
  app.get("/api/stats", authenticateToken, async (req, res) => {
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

      // Calculate location-wise breakdown
      const employees = await prisma.employee.findMany();
      const locationStats: Record<string, number> = {};
      for (const e of employees) {
        const loc = e.location || "Não Informado";
        locationStats[loc] = (locationStats[loc] || 0) + 1;
      }

      res.json({
        totalEmployees,
        totalPunches,
        originalPunches,
        manualPunches,
        totalCompanies,
        latestAudits,
        locationStats,
      });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao buscar estatísticas: " + error.message });
    }
  });

  // Upload and parse AFD file
  app.post("/api/upload", authenticateToken, async (req: AuthenticatedRequest, res) => {
    let { fileContent, startDate, endDate, location } = req.body;

    if (!fileContent) {
      return res.status(400).json({ error: "Conteúdo do arquivo não fornecido." });
    }

    if (!location) {
      location = "Prefeitura";
    }

    // Force mandatory date range of current month if not provided (Request 1)
    if (!startDate || !endDate) {
      const now = new Date();
      const y = now.getFullYear();
      const m = now.getMonth();
      const firstDay = new Date(y, m, 1);
      const lastDay = new Date(y, m + 1, 0);

      // Format YYYY-MM-DD
      const pad = (n: number) => String(n).padStart(2, "0");
      if (!startDate) {
        startDate = `${y}-${pad(m + 1)}-01`;
      }
      if (!endDate) {
        endDate = `${y}-${pad(m + 1)}-${pad(lastDay.getDate())}`;
      }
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

        const importStandard = emp.cpf ? "novo" : "antigo"; // Portaria 671 uses CPF, 1510 uses PIS

        if (existingEmployee) {
          await prisma.employee.update({
            where: { id: existingEmployee.id },
            data: {
              name: emp.name,
              registrationNumber: emp.registrationNumber || existingEmployee.registrationNumber,
              cpf: emp.cpf || existingEmployee.cpf,
              pis: emp.pis || existingEmployee.pis,
              import_standard: importStandard,
              location: location,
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
              import_standard: importStandard,
              location: location,
            },
          });
          employeesCreated++;
        }
      }

      // 4. Handle Clock-in Punches
      let punchesInserted = 0;
      let punchesSkipped = 0;
      let autoCreatedEmployees = 0;

      // Filter punches strictly by period (Request 1 requirement)
      const start = new Date(`${startDate}T00:00:00`);
      const end = new Date(`${endDate}T23:59:59.999`);

      const filteredPunches = parseResult.punches.filter((punch) => {
        return punch.punchTime >= start && punch.punchTime <= end;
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
              import_standard: isCpf ? "novo" : "antigo",
              location: location,
            },
          });

          autoCreatedEmployees++;

          // Create audit log for auto-created employee
          await prisma.auditLog.create({
            data: {
              action: "CREATE_EMPLOYEE",
              entity: "Employee",
              entityId: employee.id,
              description: `Cadastro automático gerado por batida órfã no AFD na linha ${punch.lineNumber} (Identificação: ${punch.identification}) para local ${location}.`,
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
              location: location,
            },
          });
          punchesInserted++;
        } else {
          punchesSkipped++;
        }
      }

      // 5. Create System Audit Log
      const auditDescription = `Processamento de arquivo AFD para ${location} concluído (Filtro Período: ${startDate} até ${endDate}). Batidas importadas: ${punchesInserted}, Duplicatas ignoradas: ${punchesSkipped}, Funcionários criados: ${employeesCreated} (${autoCreatedEmployees} órfãos), Funcionários atualizados: ${employeesUpdated}.`;
      await prisma.auditLog.create({
        data: {
          action: "IMPORT_AFD",
          entity: "Company",
          description: auditDescription,
          user: req.user?.name || "Administrador",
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
          location,
        },
      });
    } catch (error: any) {
      res.status(500).json({ error: "Erro no processamento do arquivo AFD: " + error.message });
    }
  });

  // List Employees with optional search filter
  app.get("/api/employees", authenticateToken, async (req: AuthenticatedRequest, res) => {
    const { search, location } = req.query;

    try {
      if (req.user?.role === "colaborador") {
        const empId = req.user.employeeId;
        if (!empId) {
          return res.json([]);
        }
        const emp = await prisma.employee.findUnique({
          where: { id: empId },
        });
        if (emp) {
          // Add a mock _count to match frontend shape
          const pCount = await prisma.timePunch.count({ where: { employeeId: empId } });
          (emp as any)._count = { punches: pCount };
        }
        return res.json(emp ? [emp] : []);
      }

      let whereClause: any = {};

      if (search) {
        const queryStr = String(search).trim();
        whereClause.OR = [
          { name: { contains: queryStr } },
          { cpf: { contains: queryStr } },
          { pis: { contains: queryStr } },
          { registrationNumber: { contains: queryStr } },
        ];
      }

      if (location) {
        whereClause.location = String(location);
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
  app.get("/api/employees/:id", authenticateToken, async (req: AuthenticatedRequest, res) => {
    const employeeId = parseInt(req.params.id, 10);
    const { startDate, endDate, dateType } = req.query;

    if (isNaN(employeeId)) {
      return res.status(400).json({ error: "ID de funcionário inválido." });
    }

    if (req.user?.role === "colaborador" && req.user.employeeId !== employeeId) {
      return res.status(403).json({ error: "Você não tem permissão para visualizar o espelho de ponto deste funcionário." });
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
  app.post("/api/employees/:id/punches", authenticateToken, async (req: AuthenticatedRequest, res) => {
    const employeeId = parseInt(req.params.id, 10);
    const { punchTime, justification } = req.body;

    if (isNaN(employeeId)) {
      return res.status(400).json({ error: "ID de funcionário inválido." });
    }

    if (req.user?.role !== "adm_master" && req.user?.role !== "adm_normal") {
      return res.status(403).json({ error: "Apenas administradores podem registrar marcações manuais." });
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
          location: employee.location || "Prefeitura",
        },
      });

      // Log in AuditLog
      await prisma.auditLog.create({
        data: {
          action: "MANUAL_PUNCH",
          entity: "TimePunch",
          entityId: newPunch.id,
          description: `Marcação manual adicionada para ${employee.name} em ${parsedPunchTime.toLocaleString("pt-BR")}. Justificativa: "${justification.trim()}"`,
          user: req.user.name,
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
  app.post("/api/punches/:id/justify", authenticateToken, async (req: AuthenticatedRequest, res) => {
    const punchId = parseInt(req.params.id, 10);
    const { justification } = req.body;

    if (isNaN(punchId)) {
      return res.status(400).json({ error: "ID de marcação inválido." });
    }

    if (req.user?.role !== "adm_master" && req.user?.role !== "adm_normal") {
      return res.status(403).json({ error: "Apenas administradores podem registrar justificativas." });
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
          user: req.user.name,
        },
      });

      res.json({ success: true, punch: updatedPunch });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao justificar marcação: " + error.message });
    }
  });

  // Get audit logs
  app.get("/api/audits", authenticateToken, async (req: AuthenticatedRequest, res) => {
    if (req.user?.role !== "adm_master" && req.user?.role !== "adm_normal") {
      return res.status(403).json({ error: "Acesso não autorizado." });
    }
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
  app.delete("/api/employees/:id", authenticateToken, async (req: AuthenticatedRequest, res) => {
    if (req.user?.role !== "adm_master") {
      return res.status(403).json({ error: "Apenas Administradores Master podem excluir funcionários." });
    }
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
          user: req.user.name,
        },
      });
      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({ error: "Erro ao excluir funcionário: " + error.message });
    }
  });

  // Reset Database option (extremely handy for testing parsers!)
  app.post("/api/reset", authenticateToken, async (req: AuthenticatedRequest, res) => {
    if (req.user?.role !== "adm_master") {
      return res.status(403).json({ error: "Apenas Administradores Master podem limpar o banco de dados." });
    }
    try {
      await prisma.timePunch.deleteMany({});
      await prisma.employee.deleteMany({});
      await prisma.company.deleteMany({});
      await prisma.user.deleteMany({});
      await prisma.auditLog.deleteMany({});

      // Seed default user again
      const adminEmail = process.env.INITIAL_ADMIN_EMAIL || "admin@tipmp.com.br";
      const adminPass = process.env.INITIAL_ADMIN_PASSWORD || "admin123";
      const hashed = crypto.createHash("sha256").update(adminPass).digest("hex");
      await prisma.user.create({
        data: {
          name: "Administrador Master",
          email: adminEmail,
          password: hashed,
          role: "adm_master",
        }
      });

      await prisma.auditLog.create({
        data: {
          action: "RESET_DATABASE",
          entity: "System",
          description: "Banco de dados limpo para reimportação de testes.",
          user: req.user.name,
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
