import mysql from "mysql2/promise";
import dotenv from "dotenv";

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

// Prisma Emulator Interface for MySQL
export const prisma = {
  company: {
    async count() {
      const [rows] = await pool.query("SELECT COUNT(*) as count FROM Company");
      return (rows as any)[0].count;
    },

    async upsert({ where, update, create }: any) {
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
    },

    async deleteMany(_args?: any) {
      await pool.query("DELETE FROM Company");
      return { count: 0 };
    }
  },

  employee: {
    async count() {
      const [rows] = await pool.query("SELECT COUNT(*) as count FROM Employee");
      return (rows as any)[0].count;
    },

    async findUnique({ where }: any) {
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
    },

    async findFirst({ where }: any) {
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
    },

    async create({ data }: any) {
      const [insertResult] = await pool.query(
        "INSERT INTO Employee (name, cpf, pis, registrationNumber) VALUES (?, ?, ?, ?)",
        [data.name, data.cpf ?? null, data.pis ?? null, data.registrationNumber ?? null]
      );
      const insertId = (insertResult as any).insertId;
      const [newRows] = await pool.query("SELECT * FROM Employee WHERE id = ?", [insertId]);
      return mapRow((newRows as any[])[0]);
    },

    async update({ where, data }: any) {
      const fields: string[] = [];
      const params: any[] = [];
      if (data.name !== undefined) { fields.push("name = ?"); params.push(data.name); }
      if (data.cpf !== undefined) { fields.push("cpf = ?"); params.push(data.cpf); }
      if (data.pis !== undefined) { fields.push("pis = ?"); params.push(data.pis); }
      if (data.registrationNumber !== undefined) { fields.push("registrationNumber = ?"); params.push(data.registrationNumber); }
      
      fields.push("updatedAt = CURRENT_TIMESTAMP");

      params.push(where.id);
      await pool.query(`UPDATE Employee SET ${fields.join(", ")} WHERE id = ?`, params);
      const [updatedRows] = await pool.query("SELECT * FROM Employee WHERE id = ?", [where.id]);
      return mapRow((updatedRows as any[])[0]);
    },

    async findMany({ where, orderBy, include }: any = {}) {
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
    },

    async delete({ where }: any) {
      const [rows] = await pool.query("SELECT * FROM Employee WHERE id = ?", [where.id]);
      const employee = mapRow((rows as any[])[0]);
      if (employee) {
        await pool.query("DELETE FROM Employee WHERE id = ?", [where.id]);
      }
      return employee;
    },

    async deleteMany(_args?: any) {
      await pool.query("DELETE FROM Employee");
      return { count: 0 };
    }
  },

  timePunch: {
    async count({ where }: any = {}) {
      let query = "SELECT COUNT(*) as count FROM TimePunch";
      const params: any[] = [];
      if (where && where.source_type) {
        query += " WHERE source_type = ?";
        params.push(where.source_type);
      }
      const [rows] = await pool.query(query, params);
      return (rows as any)[0].count;
    },

    async create({ data }: any) {
      const punchTimeStr = data.punchTime instanceof Date ? data.punchTime : new Date(data.punchTime);
      const [insertResult] = await pool.query(
        "INSERT INTO TimePunch (employeeId, punchTime, source_type, afdLineNumber, justification) VALUES (?, ?, ?, ?, ?)",
        [data.employeeId, punchTimeStr, data.source_type, data.afdLineNumber ?? null, data.justification ?? null]
      );
      const insertId = (insertResult as any).insertId;
      const [newRows] = await pool.query("SELECT * FROM TimePunch WHERE id = ?", [insertId]);
      return mapRow((newRows as any[])[0]);
    },

    async findFirst({ where }: any) {
      let query = "SELECT * FROM TimePunch WHERE employeeId = ? AND source_type = ?";
      const params: any[] = [where.employeeId, where.source_type];
      if (where.punchTime) {
        const timeVal = where.punchTime instanceof Date ? where.punchTime : new Date(where.punchTime);
        query += " AND punchTime = ?";
        params.push(timeVal);
      }
      const [rows] = await pool.query(query, params);
      return mapRow((rows as any[])[0] || null);
    },

    async findUnique({ where, include }: any) {
      const [rows] = await pool.query("SELECT * FROM TimePunch WHERE id = ?", [where.id]);
      const row = (rows as any[])[0];
      if (row && include && include.employee) {
        const [empRows] = await pool.query("SELECT * FROM Employee WHERE id = ?", [row.employeeId]);
        row.employee = mapRow((empRows as any[])[0]);
      }
      return mapRow(row || null);
    },

    async findMany({ where, orderBy }: any = {}) {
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

      if (orderBy && orderBy.punchTime) {
        query += ` ORDER BY punchTime ${orderBy.punchTime.toUpperCase()}`;
      }

      const [rows] = await pool.query(query, params);
      return (rows as any[]).map(mapRow);
    },

    async update({ where, data }: any) {
      const fields: string[] = [];
      const params: any[] = [];
      if (data.justification !== undefined) { fields.push("justification = ?"); params.push(data.justification); }
      params.push(where.id);
      await pool.query(`UPDATE TimePunch SET ${fields.join(", ")} WHERE id = ?`, params);
      const [updatedRows] = await pool.query("SELECT * FROM TimePunch WHERE id = ?", [where.id]);
      return mapRow((updatedRows as any[])[0]);
    },

    async deleteMany(_args?: any) {
      await pool.query("DELETE FROM TimePunch");
      return { count: 0 };
    }
  },

  auditLog: {
    async findMany({ orderBy, take }: any = {}) {
      let query = "SELECT * FROM AuditLog";
      if (orderBy && orderBy.timestamp) {
        query += ` ORDER BY timestamp ${orderBy.timestamp.toUpperCase()}`;
      }
      if (take !== undefined) {
        query += ` LIMIT ${parseInt(take, 10)}`;
      }
      const [rows] = await pool.query(query);
      return (rows as any[]).map(mapRow);
    },

    async create({ data }: any) {
      const [insertResult] = await pool.query(
        "INSERT INTO AuditLog (action, entity, entityId, description, user) VALUES (?, ?, ?, ?, ?)",
        [data.action, data.entity, data.entityId ?? null, data.description, data.user ?? "System"]
      );
      const insertId = (insertResult as any).insertId;
      const [newRows] = await pool.query("SELECT * FROM AuditLog WHERE id = ?", [insertId]);
      return mapRow((newRows as any[])[0]);
    },

    async deleteMany(_args?: any) {
      await pool.query("DELETE FROM AuditLog");
      return { count: 0 };
    }
  }
};
