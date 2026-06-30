import mysql from "mysql2/promise";
import dotenv from "dotenv";

dotenv.config();

const host = process.env.DB_HOST || "localhost";
const port = parseInt(process.env.DB_PORT || "3306", 10);
const user = process.env.DB_USER || "root";
const password = process.env.DB_PASSWORD || "";
const database = process.env.DB_NAME || "ti";

async function runMigration() {
  console.log(`[Database Migration] Connecting to MySQL at ${host}:${port} as ${user}...`);

  try {
    // 1. Connect without database name to ensure the database exists
    const connection = await mysql.createConnection({
      host,
      port,
      user,
      password,
    });

    console.log(`[Database Migration] Ensuring database "${database}" exists...`);
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${database}\``);
    await connection.end();

    // 2. Connect with the database specified
    const db = await mysql.createConnection({
      host,
      port,
      user,
      password,
      database,
    });

    console.log("[Database Migration] Database connected. Running table migrations...");

    // Company table
    await db.query(`
      CREATE TABLE IF NOT EXISTS Company (
        id INT AUTO_INCREMENT PRIMARY KEY,
        cnpj VARCHAR(100) UNIQUE NOT NULL,
        corporateName VARCHAR(255) NOT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log(" - Table 'Company' verified/created.");

    // Employee table
    await db.query(`
      CREATE TABLE IF NOT EXISTS Employee (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        cpf VARCHAR(100) UNIQUE NULL,
        pis VARCHAR(100) UNIQUE NULL,
        registrationNumber VARCHAR(100) NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log(" - Table 'Employee' verified/created.");

    // TimePunch table
    await db.query(`
      CREATE TABLE IF NOT EXISTS TimePunch (
        id INT AUTO_INCREMENT PRIMARY KEY,
        employeeId INT NOT NULL,
        punchTime DATETIME NOT NULL,
        source_type VARCHAR(100) NOT NULL,
        afdLineNumber INT NULL,
        justification TEXT NULL,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_employee FOREIGN KEY (employeeId) REFERENCES Employee(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log(" - Table 'TimePunch' verified/created.");

    // AuditLog table
    await db.query(`
      CREATE TABLE IF NOT EXISTS AuditLog (
        id INT AUTO_INCREMENT PRIMARY KEY,
        action VARCHAR(100) NOT NULL,
        entity VARCHAR(100) NOT NULL,
        entityId INT NULL,
        description TEXT NOT NULL,
        user VARCHAR(100) DEFAULT 'System',
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);
    console.log(" - Table 'AuditLog' verified/created.");

    await db.end();
    console.log("[Database Migration] All migrations executed successfully.");
    process.exit(0);
  } catch (error) {
    console.error("[Database Migration] Error running migrations:", error);
    process.exit(1);
  }
}

runMigration();
