import mysql from "mysql2/promise";
import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import crypto from "crypto";

dotenv.config();

const host = process.env.DB_HOST || "localhost";
const port = parseInt(process.env.DB_PORT || "3306", 10);
const user = process.env.DB_USER || "root";
const password = process.env.DB_PASSWORD || "";
const database = process.env.DB_NAME || "ti";

// Create Connection Pool
export const pool = mysql.createPool({
  host,
  port,
  user,
  password,
  database,
  waitForConnections: true,
  connectionLimit: 15,
  queueLimit: 0,
});

// Resilient Fallback Database Storage
const FALLBACK_FILE = path.join(process.cwd(), "db-fallback.json");

interface FallbackSchema {
  companies: any[];
  employees: any[];
  timePunches: any[];
  auditLogs: any[];
  users: any[];
}

function loadFallbackData(): FallbackSchema {
  try {
    let schema: FallbackSchema = { companies: [], employees: [], timePunches: [], auditLogs: [], users: [] };
    if (fs.existsSync(FALLBACK_FILE)) {
      const data = fs.readFileSync(FALLBACK_FILE, "utf-8");
      const parsed = JSON.parse(data);
      schema = {
        companies: Array.isArray(parsed.companies) ? parsed.companies : [],
        employees: Array.isArray(parsed.employees) ? parsed.employees : [],
        timePunches: Array.isArray(parsed.timePunches) ? parsed.timePunches : [],
        auditLogs: Array.isArray(parsed.auditLogs) ? parsed.auditLogs : [],
        users: Array.isArray(parsed.users) ? parsed.users : [],
      };
    }

    // Seed default master admin in JSON database if users array is empty
    if (schema.users.length === 0) {
      const adminEmail = process.env.INITIAL_ADMIN_EMAIL || "admin@tipmp.com.br";
      const adminPass = process.env.INITIAL_ADMIN_PASSWORD || "admin123";
      const hashed = crypto.createHash("sha256").update(adminPass).digest("hex");
      schema.users.push({
        id: 1,
        name: "Administrador Master",
        email: adminEmail,
        password: hashed,
        role: "adm_master",
        employeeId: null,
        createdAt: new Date().toISOString()
      });
      saveFallbackData(schema);
    }
    return schema;
  } catch (err) {
    console.error("[Database Fallback] Error reading JSON DB, resetting:", err);
  }
  return { companies: [], employees: [], timePunches: [], auditLogs: [], users: [] };
}

function saveFallbackData(data: FallbackSchema) {
  try {
    fs.writeFileSync(FALLBACK_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (err) {
    console.error("[Database Fallback] Failed to save JSON database:", err);
  }
}

// Connection Testing Status
let connectionStatus: "unchecked" | "ok" | "failed" = "unchecked";

async function ensureConnection(): Promise<boolean> {
  if (connectionStatus !== "unchecked") {
    return connectionStatus === "ok";
  }

  try {
    // Attempt a quick connection and ping
    const conn = await pool.getConnection();
    await conn.query("SELECT 1");
    conn.release();
    connectionStatus = "ok";
    console.log(`[Database] Connected successfully to MySQL database "${database}" at ${host}:${port}`);
    return true;
  } catch (error: any) {
    connectionStatus = "failed";
    console.log(
      `[Database] Status: Sandbox preview mode active. Using local persistent JSON storage.\n` +
      `[Database] Fallback storage path: ${FALLBACK_FILE}\n` +
      `[Database] (If a MySQL instance becomes available at ${host}:${port}, it will connect on next server boot)`
    );
    return false;
  }
}

// Helper to sanitize database results and ensure correct Date objects
function mapRow(row: any) {
  if (!row) return row;
  const mapped = { ...row };
  if (mapped.createdAt !== undefined && mapped.createdAt !== null) {
    mapped.createdAt = new Date(mapped.createdAt);
  }
  if (mapped.updatedAt !== undefined && mapped.updatedAt !== null) {
    mapped.updatedAt = new Date(mapped.updatedAt);
  }
  if (mapped.punchTime !== undefined && mapped.punchTime !== null) {
    mapped.punchTime = new Date(mapped.punchTime);
  }
  if (mapped.timestamp !== undefined && mapped.timestamp !== null) {
    mapped.timestamp = new Date(mapped.timestamp);
  }
  return mapped;
}

// Prisma Emulator Interface with Dual Database support (MySQL / Local JSON File)
export const prisma = {
  company: {
    async count() {
      if (await ensureConnection()) {
        const [rows] = await pool.query("SELECT COUNT(*) as count FROM Company");
        return (rows as any)[0].count;
      } else {
        const data = loadFallbackData();
        return data.companies.length;
      }
    },

    async upsert({ where, update, create }: any) {
      if (await ensureConnection()) {
        const [existingRows] = await pool.query("SELECT * FROM Company WHERE cnpj = ?", [where.cnpj]);
        const existing = (existingRows as any[])[0];

        if (existing) {
          await pool.query("UPDATE Company SET corporateName = ? WHERE cnpj = ?", [update.corporateName, where.cnpj]);
          const [updatedRows] = await pool.query("SELECT * FROM Company WHERE cnpj = ?", [where.cnpj]);
          return mapRow((updatedRows as any[])[0]);
        } else {
          const [insertResult] = await pool.query("INSERT INTO Company (cnpj, corporateName) VALUES (?, ?)", [create.cnpj, create.corporateName]);
          const insertId = (insertResult as any).insertId;
          const [newRows] = await pool.query("SELECT * FROM Company WHERE id = ?", [insertId]);
          return mapRow((newRows as any[])[0]);
        }
      } else {
        const db = loadFallbackData();
        let idx = db.companies.findIndex(c => c.cnpj === where.cnpj);
        let company: any;
        if (idx !== -1) {
          db.companies[idx].corporateName = update.corporateName;
          db.companies[idx].updatedAt = new Date().toISOString();
          company = db.companies[idx];
        } else {
          company = {
            id: db.companies.length + 1,
            cnpj: create.cnpj,
            corporateName: create.corporateName,
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
          };
          db.companies.push(company);
        }
        saveFallbackData(db);
        return mapRow(company);
      }
    },

    async deleteMany(_args?: any) {
      if (await ensureConnection()) {
        await pool.query("DELETE FROM Company");
        return { count: 0 };
      } else {
        const db = loadFallbackData();
        const count = db.companies.length;
        db.companies = [];
        saveFallbackData(db);
        return { count };
      }
    }
  },

  employee: {
    async count() {
      if (await ensureConnection()) {
        const [rows] = await pool.query("SELECT COUNT(*) as count FROM Employee");
        return (rows as any)[0].count;
      } else {
        const data = loadFallbackData();
        return data.employees.length;
      }
    },

    async findUnique({ where }: any) {
      if (await ensureConnection()) {
        let rows: any[] = [];
        if (where.id !== undefined) {
          const [res] = await pool.query("SELECT * FROM Employee WHERE id = ?", [where.id]);
          rows = res as any[];
        } else if (where.cpf !== undefined) {
          const [res] = await pool.query("SELECT * FROM Employee WHERE cpf = ?", [where.cpf]);
          rows = res as any[];
        } else if (where.pis !== undefined) {
          const [res] = await pool.query("SELECT * FROM Employee WHERE pis = ?", [where.pis]);
          rows = res as any[];
        }
        return mapRow(rows[0] || null);
      } else {
        const db = loadFallbackData();
        let emp = null;
        if (where.id !== undefined) {
          emp = db.employees.find(e => e.id === Number(where.id));
        } else if (where.cpf !== undefined) {
          emp = db.employees.find(e => e.cpf === where.cpf);
        } else if (where.pis !== undefined) {
          emp = db.employees.find(e => e.pis === where.pis);
        }
        return emp ? mapRow(emp) : null;
      }
    },

    async findFirst({ where }: any) {
      if (await ensureConnection()) {
        let rows: any[] = [];
        if (where && where.OR) {
          const cpfCond = where.OR.find((c: any) => c.cpf !== undefined)?.cpf;
          const pisCond = where.OR.find((c: any) => c.pis !== undefined)?.pis;
          if (cpfCond && pisCond) {
            const [res] = await pool.query("SELECT * FROM Employee WHERE cpf = ? OR pis = ? LIMIT 1", [cpfCond, pisCond]);
            rows = res as any[];
          } else if (cpfCond) {
            const [res] = await pool.query("SELECT * FROM Employee WHERE cpf = ? LIMIT 1", [cpfCond]);
            rows = res as any[];
          } else if (pisCond) {
            const [res] = await pool.query("SELECT * FROM Employee WHERE pis = ? LIMIT 1", [pisCond]);
            rows = res as any[];
          }
        } else {
          const [res] = await pool.query("SELECT * FROM Employee LIMIT 1");
          rows = res as any[];
        }
        return mapRow(rows[0] || null);
      } else {
        const db = loadFallbackData();
        if (where && where.OR) {
          const cpfCond = where.OR.find((c: any) => c.cpf !== undefined)?.cpf;
          const pisCond = where.OR.find((c: any) => c.pis !== undefined)?.pis;
          const emp = db.employees.find(e => {
            if (cpfCond && e.cpf === cpfCond) return true;
            if (pisCond && e.pis === pisCond) return true;
            return false;
          });
          return emp ? mapRow(emp) : null;
        } else {
          return db.employees.length > 0 ? mapRow(db.employees[0]) : null;
        }
      }
    },

    async create({ data }: any) {
      if (await ensureConnection()) {
        const [insertResult] = await pool.query(
          "INSERT INTO Employee (name, cpf, pis, registrationNumber, import_standard, location) VALUES (?, ?, ?, ?, ?, ?)",
          [data.name, data.cpf ?? null, data.pis ?? null, data.registrationNumber ?? null, data.import_standard ?? "antigo", data.location ?? null]
        );
        const insertId = (insertResult as any).insertId;
        const [newRows] = await pool.query("SELECT * FROM Employee WHERE id = ?", [insertId]);
        return mapRow((newRows as any[])[0]);
      } else {
        const db = loadFallbackData();
        const nextId = db.employees.reduce((max, e) => Math.max(max, e.id), 0) + 1;
        const newEmp = {
          id: nextId,
          name: data.name,
          cpf: data.cpf ?? null,
          pis: data.pis ?? null,
          registrationNumber: data.registrationNumber ?? null,
          import_standard: data.import_standard ?? "antigo",
          location: data.location ?? null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        db.employees.push(newEmp);
        saveFallbackData(db);
        return mapRow(newEmp);
      }
    },

    async update({ where, data }: any) {
      if (await ensureConnection()) {
        const fields: string[] = [];
        const params: any[] = [];
        if (data.name !== undefined) { fields.push("name = ?"); params.push(data.name); }
        if (data.cpf !== undefined) { fields.push("cpf = ?"); params.push(data.cpf); }
        if (data.pis !== undefined) { fields.push("pis = ?"); params.push(data.pis); }
        if (data.registrationNumber !== undefined) { fields.push("registrationNumber = ?"); params.push(data.registrationNumber); }
        if (data.import_standard !== undefined) { fields.push("import_standard = ?"); params.push(data.import_standard); }
        if (data.location !== undefined) { fields.push("location = ?"); params.push(data.location); }
        
        fields.push("updatedAt = CURRENT_TIMESTAMP");

        params.push(where.id);
        await pool.query(`UPDATE Employee SET ${fields.join(", ")} WHERE id = ?`, params);
        const [updatedRows] = await pool.query("SELECT * FROM Employee WHERE id = ?", [where.id]);
        return mapRow((updatedRows as any[])[0]);
      } else {
        const db = loadFallbackData();
        const idx = db.employees.findIndex(e => e.id === Number(where.id));
        if (idx !== -1) {
          const emp = db.employees[idx];
          if (data.name !== undefined) emp.name = data.name;
          if (data.cpf !== undefined) emp.cpf = data.cpf;
          if (data.pis !== undefined) emp.pis = data.pis;
          if (data.registrationNumber !== undefined) emp.registrationNumber = data.registrationNumber;
          if (data.import_standard !== undefined) emp.import_standard = data.import_standard;
          if (data.location !== undefined) emp.location = data.location;
          emp.updatedAt = new Date().toISOString();
          saveFallbackData(db);
          return mapRow(emp);
        }
        return null;
      }
    },

    async findMany({ where, orderBy, include }: any = {}) {
      if (await ensureConnection()) {
        let query = "SELECT * FROM Employee";
        const params: any[] = [];
        
        if (where && where.OR) {
          const conditions: string[] = [];
          for (const cond of where.OR) {
            if (cond.name?.contains) {
              conditions.push("name LIKE ?");
              params.push(`%${cond.name.contains}%`);
            }
            if (cond.cpf?.contains) {
              conditions.push("cpf LIKE ?");
              params.push(`%${cond.cpf.contains}%`);
            }
            if (cond.pis?.contains) {
              conditions.push("pis LIKE ?");
              params.push(`%${cond.pis.contains}%`);
            }
            if (cond.registrationNumber?.contains) {
              conditions.push("registrationNumber LIKE ?");
              params.push(`%${cond.registrationNumber.contains}%`);
            }
          }
          if (conditions.length > 0) {
            query += " WHERE " + conditions.join(" OR ");
          }
        }

        if (orderBy && orderBy.name) {
          query += ` ORDER BY name ${orderBy.name.toUpperCase()}`;
        }

        const [rows] = await pool.query(query, params);
        const results = (rows as any[]).map(mapRow);

        if (include && include._count?.select?.punches) {
          for (const emp of results) {
            const [pCountRows] = await pool.query("SELECT COUNT(*) as count FROM TimePunch WHERE employeeId = ?", [emp.id]);
            const pCount = (pCountRows as any)[0];
            emp._count = { punches: pCount ? pCount.count : 0 };
          }
        }
        return results;
      } else {
        const db = loadFallbackData();
        let results = [...db.employees];

        if (where && where.OR) {
          results = results.filter(e => {
            return where.OR.some((cond: any) => {
              if (cond.name?.contains && e.name.toLowerCase().includes(cond.name.contains.toLowerCase())) return true;
              if (cond.cpf?.contains && e.cpf && e.cpf.toLowerCase().includes(cond.cpf.contains.toLowerCase())) return true;
              if (cond.pis?.contains && e.pis && e.pis.toLowerCase().includes(cond.pis.contains.toLowerCase())) return true;
              if (cond.registrationNumber?.contains && e.registrationNumber && e.registrationNumber.toLowerCase().includes(cond.registrationNumber.contains.toLowerCase())) return true;
              return false;
            });
          });
        }

        if (orderBy && orderBy.name) {
          const dir = orderBy.name.toUpperCase() === "DESC" ? -1 : 1;
          results.sort((a, b) => a.name.localeCompare(b.name) * dir);
        }

        if (include && include._count?.select?.punches) {
          for (const emp of results) {
            const pCount = db.timePunches.filter(p => p.employeeId === emp.id).length;
            emp._count = { punches: pCount };
          }
        }
        return results.map(mapRow);
      }
    },

    async delete({ where }: any) {
      if (await ensureConnection()) {
        const [rows] = await pool.query("SELECT * FROM Employee WHERE id = ?", [where.id]);
        const employee = mapRow((rows as any[])[0]);
        if (employee) {
          await pool.query("DELETE FROM Employee WHERE id = ?", [where.id]);
        }
        return employee;
      } else {
        const db = loadFallbackData();
        const idx = db.employees.findIndex(e => e.id === Number(where.id));
        if (idx !== -1) {
          const emp = mapRow(db.employees[idx]);
          db.employees.splice(idx, 1);
          db.timePunches = db.timePunches.filter(p => p.employeeId !== Number(where.id));
          saveFallbackData(db);
          return emp;
        }
        return null;
      }
    },

    async deleteMany(_args?: any) {
      if (await ensureConnection()) {
        await pool.query("DELETE FROM Employee");
        return { count: 0 };
      } else {
        const db = loadFallbackData();
        const count = db.employees.length;
        db.employees = [];
        db.timePunches = [];
        saveFallbackData(db);
        return { count };
      }
    }
  },

  timePunch: {
    async count({ where }: any = {}) {
      if (await ensureConnection()) {
        let query = "SELECT COUNT(*) as count FROM TimePunch";
        const params: any[] = [];
        if (where && where.source_type) {
          query += " WHERE source_type = ?";
          params.push(where.source_type);
        }
        const [rows] = await pool.query(query, params);
        return (rows as any)[0].count;
      } else {
        const db = loadFallbackData();
        if (where && where.source_type) {
          return db.timePunches.filter(p => p.source_type === where.source_type).length;
        }
        return db.timePunches.length;
      }
    },

    async create({ data }: any) {
      if (await ensureConnection()) {
        const punchTimeStr = data.punchTime instanceof Date ? data.punchTime : new Date(data.punchTime);
        const [insertResult] = await pool.query(
          "INSERT INTO TimePunch (employeeId, punchTime, source_type, afdLineNumber, justification, location) VALUES (?, ?, ?, ?, ?, ?)",
          [data.employeeId, punchTimeStr, data.source_type, data.afdLineNumber ?? null, data.justification ?? null, data.location ?? null]
        );
        const insertId = (insertResult as any).insertId;
        const [newRows] = await pool.query("SELECT * FROM TimePunch WHERE id = ?", [insertId]);
        return mapRow((newRows as any[])[0]);
      } else {
        const db = loadFallbackData();
        const nextId = db.timePunches.reduce((max, p) => Math.max(max, p.id), 0) + 1;
        const punchTimeStr = data.punchTime instanceof Date ? data.punchTime.toISOString() : new Date(data.punchTime).toISOString();
        const newPunch = {
          id: nextId,
          employeeId: Number(data.employeeId),
          punchTime: punchTimeStr,
          source_type: data.source_type,
          afdLineNumber: data.afdLineNumber ?? null,
          justification: data.justification ?? null,
          location: data.location ?? null,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString()
        };
        db.timePunches.push(newPunch);
        saveFallbackData(db);

        return mapRow(newPunch);
      }
    },

    async findFirst({ where }: any) {
      if (await canConnectMySQL()) {
        let query = "SELECT * FROM TimePunch WHERE employeeId = ? AND source_type = ?";
        const params: any[] = [where.employeeId, where.source_type];
        if (where.punchTime) {
          const timeVal = where.punchTime instanceof Date ? where.punchTime : new Date(where.punchTime);
          query += " AND punchTime = ?";
          params.push(timeVal);
        }
        const [rows] = await pool.query(query, params);
        return mapRow((rows as any[])[0] || null);
      } else {
        const db = loadFallbackData();
        const punchTimeStr = where.punchTime 
          ? (where.punchTime instanceof Date ? where.punchTime.toISOString() : new Date(where.punchTime).toISOString())
          : null;
        
        const punch = db.timePunches.find(p => {
          if (p.employeeId !== Number(where.employeeId)) return false;
          if (p.source_type !== where.source_type) return false;
          if (punchTimeStr) {
            return new Date(p.punchTime).getTime() === new Date(punchTimeStr).getTime();
          }
          return true;
        });
        return punch ? mapRow(punch) : null;
      }
    },

    async findUnique({ where, include }: any) {
      if (await ensureConnection()) {
        const [rows] = await pool.query("SELECT * FROM TimePunch WHERE id = ?", [where.id]);
        const row = (rows as any[])[0];
        if (row && include && include.employee) {
          const [empRows] = await pool.query("SELECT * FROM Employee WHERE id = ?", [row.employeeId]);
          row.employee = mapRow((empRows as any[])[0]);
        }
        return mapRow(row || null);
      } else {
        const db = loadFallbackData();
        const row = db.timePunches.find(p => p.id === Number(where.id));
        if (row) {
          const copied = { ...row };
          if (include && include.employee) {
            const emp = db.employees.find(e => e.id === copied.employeeId);
            copied.employee = emp ? mapRow(emp) : null;
          }
          return mapRow(copied);
        }
        return null;
      }
    },

    async findMany({ where, orderBy }: any = {}) {
      if (await ensureConnection()) {
        let query = "SELECT * FROM TimePunch WHERE employeeId = ?";
        const params: any[] = [where.employeeId];

        if (where.punchTime) {
          if (where.punchTime.gte) {
            query += " AND punchTime >= ?";
            params.push(where.punchTime.gte instanceof Date ? where.punchTime.gte : new Date(where.punchTime.gte));
          }
          if (where.punchTime.lte) {
            query += " AND punchTime <= ?";
            params.push(where.punchTime.lte instanceof Date ? where.punchTime.lte : new Date(where.punchTime.lte));
          }
        }

        if (where.createdAt) {
          if (where.createdAt.gte) {
            query += " AND createdAt >= ?";
            params.push(where.createdAt.gte instanceof Date ? where.createdAt.gte : new Date(where.createdAt.gte));
          }
          if (where.createdAt.lte) {
            query += " AND createdAt <= ?";
            params.push(where.createdAt.lte instanceof Date ? where.createdAt.lte : new Date(where.createdAt.lte));
          }
        }

        if (where.location) {
          query += " AND location = ?";
          params.push(where.location);
        }

        if (orderBy && orderBy.punchTime) {
          query += ` ORDER BY punchTime ${orderBy.punchTime.toUpperCase()}`;
        }

        const [rows] = await pool.query(query, params);
        return (rows as any[]).map(mapRow);
      } else {
        const db = loadFallbackData();
        let results = db.timePunches.filter(p => p.employeeId === Number(where.employeeId));

        if (where.punchTime) {
          if (where.punchTime.gte) {
            const gteTime = new Date(where.punchTime.gte).getTime();
            results = results.filter(p => new Date(p.punchTime).getTime() >= gteTime);
          }
          if (where.punchTime.lte) {
            const lteTime = new Date(where.punchTime.lte).getTime();
            results = results.filter(p => new Date(p.punchTime).getTime() <= lteTime);
          }
        }

        if (where.createdAt) {
          if (where.createdAt.gte) {
            const gteTime = new Date(where.createdAt.gte).getTime();
            results = results.filter(p => new Date(p.createdAt).getTime() >= gteTime);
          }
          if (where.createdAt.lte) {
            const lteTime = new Date(where.createdAt.lte).getTime();
            results = results.filter(p => new Date(p.createdAt).getTime() <= lteTime);
          }
        }

        if (where.location) {
          results = results.filter(p => p.location === where.location);
        }

        if (orderBy && orderBy.punchTime) {
          const dir = orderBy.punchTime.toUpperCase() === "DESC" ? -1 : 1;
          results.sort((a, b) => (new Date(a.punchTime).getTime() - new Date(b.punchTime).getTime()) * dir);
        }

        return results.map(mapRow);
      }
    },

    async update({ where, data }: any) {
      if (await ensureConnection()) {
        const fields: string[] = [];
        const params: any[] = [];
        if (data.justification !== undefined) { fields.push("justification = ?"); params.push(data.justification); }
        params.push(where.id);
        await pool.query(`UPDATE TimePunch SET ${fields.join(", ")} WHERE id = ?`, params);
        const [updatedRows] = await pool.query("SELECT * FROM TimePunch WHERE id = ?", [where.id]);
        return mapRow((updatedRows as any[])[0]);
      } else {
        const db = loadFallbackData();
        const idx = db.timePunches.findIndex(p => p.id === Number(where.id));
        if (idx !== -1) {
          const punch = db.timePunches[idx];
          if (data.justification !== undefined) {
            punch.justification = data.justification;
          }
          punch.updatedAt = new Date().toISOString();
          saveFallbackData(db);
          return mapRow(punch);
        }
        return null;
      }
    },

    async deleteMany(_args?: any) {
      if (await ensureConnection()) {
        await pool.query("DELETE FROM TimePunch");
        return { count: 0 };
      } else {
        const db = loadFallbackData();
        const count = db.timePunches.length;
        db.timePunches = [];
        saveFallbackData(db);
        return { count };
      }
    }
  },

  auditLog: {
    async findMany({ orderBy, take }: any = {}) {
      if (await ensureConnection()) {
        let query = "SELECT * FROM AuditLog";
        if (orderBy && orderBy.timestamp) {
          query += ` ORDER BY timestamp ${orderBy.timestamp.toUpperCase()}`;
        }
        if (take !== undefined) {
          query += ` LIMIT ${parseInt(take, 10)}`;
        }
        const [rows] = await pool.query(query);
        return (rows as any[]).map(mapRow);
      } else {
        const db = loadFallbackData();
        let results = [...db.auditLogs];

        if (orderBy && orderBy.timestamp) {
          const dir = orderBy.timestamp.toUpperCase() === "DESC" ? -1 : 1;
          results.sort((a, b) => (new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()) * dir);
        }

        if (take !== undefined) {
          results = results.slice(0, parseInt(take, 10));
        }

        return results.map(mapRow);
      }
    },

    async create({ data }: any) {
      if (await ensureConnection()) {
        const [insertResult] = await pool.query(
          "INSERT INTO AuditLog (action, entity, entityId, description, user) VALUES (?, ?, ?, ?, ?)",
          [data.action, data.entity, data.entityId ?? null, data.description, data.user ?? "System"]
        );
        const insertId = (insertResult as any).insertId;
        const [newRows] = await pool.query("SELECT * FROM AuditLog WHERE id = ?", [insertId]);
        return mapRow((newRows as any[])[0]);
      } else {
        const db = loadFallbackData();
        const nextId = db.auditLogs.reduce((max, log) => Math.max(max, log.id), 0) + 1;
        const newLog = {
          id: nextId,
          action: data.action,
          entity: data.entity,
          entityId: data.entityId ?? null,
          description: data.description,
          user: data.user ?? "System",
          timestamp: new Date().toISOString()
        };
        db.auditLogs.push(newLog);
        saveFallbackData(db);
        return mapRow(newLog);
      }
    },

    async deleteMany(_args?: any) {
      if (await ensureConnection()) {
        await pool.query("DELETE FROM AuditLog");
        return { count: 0 };
      } else {
        const db = loadFallbackData();
        const count = db.auditLogs.length;
        db.auditLogs = [];
        saveFallbackData(db);
        return { count };
      }
    }
  },

  user: {
    async count() {
      if (await ensureConnection()) {
        const [rows] = await pool.query("SELECT COUNT(*) as count FROM User");
        return (rows as any)[0].count;
      } else {
        const db = loadFallbackData();
        return db.users.length;
      }
    },

    async findUnique({ where }: any) {
      if (await ensureConnection()) {
        let rows: any[] = [];
        if (where.id !== undefined) {
          const [res] = await pool.query("SELECT * FROM User WHERE id = ?", [where.id]);
          rows = res as any[];
        } else if (where.email !== undefined) {
          const [res] = await pool.query("SELECT * FROM User WHERE email = ?", [where.email]);
          rows = res as any[];
        }
        return mapRow(rows[0] || null);
      } else {
        const db = loadFallbackData();
        let usr = null;
        if (where.id !== undefined) {
          usr = db.users.find(u => u.id === Number(where.id));
        } else if (where.email !== undefined) {
          usr = db.users.find(u => u.email === where.email);
        }
        return usr ? mapRow(usr) : null;
      }
    },

    async create({ data }: any) {
      if (await ensureConnection()) {
        const [insertResult] = await pool.query(
          "INSERT INTO User (name, email, password, role, employeeId) VALUES (?, ?, ?, ?, ?)",
          [data.name, data.email, data.password, data.role, data.employeeId ?? null]
        );
        const insertId = (insertResult as any).insertId;
        const [newRows] = await pool.query("SELECT * FROM User WHERE id = ?", [insertId]);
        return mapRow((newRows as any[])[0]);
      } else {
        const db = loadFallbackData();
        const nextId = db.users.reduce((max, u) => Math.max(max, u.id), 0) + 1;
        const newUser = {
          id: nextId,
          name: data.name,
          email: data.email,
          password: data.password,
          role: data.role,
          employeeId: data.employeeId ? Number(data.employeeId) : null,
          createdAt: new Date().toISOString()
        };
        db.users.push(newUser);
        saveFallbackData(db);
        return mapRow(newUser);
      }
    },

    async update({ where, data }: any) {
      if (await ensureConnection()) {
        const fields: string[] = [];
        const params: any[] = [];
        if (data.name !== undefined) { fields.push("name = ?"); params.push(data.name); }
        if (data.email !== undefined) { fields.push("email = ?"); params.push(data.email); }
        if (data.password !== undefined) { fields.push("password = ?"); params.push(data.password); }
        if (data.role !== undefined) { fields.push("role = ?"); params.push(data.role); }
        if (data.employeeId !== undefined) { fields.push("employeeId = ?"); params.push(data.employeeId ?? null); }
        
        params.push(where.id);
        await pool.query(`UPDATE User SET ${fields.join(", ")} WHERE id = ?`, params);
        const [updatedRows] = await pool.query("SELECT * FROM User WHERE id = ?", [where.id]);
        return mapRow((updatedRows as any[])[0]);
      } else {
        const db = loadFallbackData();
        const idx = db.users.findIndex(u => u.id === Number(where.id));
        if (idx !== -1) {
          const usr = db.users[idx];
          if (data.name !== undefined) usr.name = data.name;
          if (data.email !== undefined) usr.email = data.email;
          if (data.password !== undefined) usr.password = data.password;
          if (data.role !== undefined) usr.role = data.role;
          if (data.employeeId !== undefined) usr.employeeId = data.employeeId ? Number(data.employeeId) : null;
          saveFallbackData(db);
          return mapRow(usr);
        }
        return null;
      }
    },

    async findMany({ where }: any = {}) {
      if (await ensureConnection()) {
        let query = "SELECT * FROM User";
        const params: any[] = [];
        if (where && where.role) {
          query += " WHERE role = ?";
          params.push(where.role);
        }
        const [rows] = await pool.query(query, params);
        return (rows as any[]).map(mapRow);
      } else {
        const db = loadFallbackData();
        let results = [...db.users];
        if (where && where.role) {
          results = results.filter(u => u.role === where.role);
        }
        return results.map(mapRow);
      }
    },

    async delete({ where }: any) {
      if (await ensureConnection()) {
        const [rows] = await pool.query("SELECT * FROM User WHERE id = ?", [where.id]);
        const user = mapRow((rows as any[])[0]);
        if (user) {
          await pool.query("DELETE FROM User WHERE id = ?", [where.id]);
        }
        return user;
      } else {
        const db = loadFallbackData();
        const idx = db.users.findIndex(u => u.id === Number(where.id));
        if (idx !== -1) {
          const usr = mapRow(db.users[idx]);
          db.users.splice(idx, 1);
          saveFallbackData(db);
          return usr;
        }
        return null;
      }
    },

    async deleteMany(_args?: any) {
      if (await ensureConnection()) {
        await pool.query("DELETE FROM User");
        return { count: 0 };
      } else {
        const db = loadFallbackData();
        const count = db.users.length;
        db.users = [];
        saveFallbackData(db);
        return { count };
      }
    }
  }
};

// Internal utility helper to quickly branch during runtimes
async function canConnectMySQL(): Promise<boolean> {
  return await ensureConnection();
}
