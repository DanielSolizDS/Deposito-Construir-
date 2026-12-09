import "dotenv/config";

async function main() {
  const email = process.env.OWNER_EMAIL?.trim().toLowerCase();
  const name = process.env.OWNER_NAME?.trim();
  const password = process.env.OWNER_PASSWORD;
  if (
    !process.env.DB_PATH?.trim() ||
    !email ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    !name ||
    !password ||
    password.length < 12 ||
    Buffer.byteLength(password) > 72
  ) {
    throw new Error(
      "Configure DB_PATH, OWNER_NAME, OWNER_EMAIL e OWNER_PASSWORD (12 caracteres no mínimo, até 72 bytes). Nenhum usuário foi criado.",
    );
  }
  const { db, initSchema } = await import("../server/db.ts");
  const bcrypt = await import("bcryptjs");
  try {
    initSchema();
    db.transaction(() => {
      if (
        db
          .prepare(
            "SELECT id FROM users WHERE role IN ('admin','proprietario') AND active=1",
          )
          .get()
      )
        throw new Error(
          "Já existe administrador ativo. Use o painel autorizado para gerenciar os usuários.",
        );
      db.prepare(
        "INSERT INTO users (name,email,password_hash,role) VALUES (?,?,?,'proprietario')",
      ).run(name, email, bcrypt.hashSync(password, 12));
    })();
    console.log(
      "Proprietário criado. Revise os dados comerciais antes de habilitar produção.",
    );
  } finally {
    db.close();
  }
}
main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "Falha ao criar proprietário.",
  );
  process.exitCode = 1;
});
