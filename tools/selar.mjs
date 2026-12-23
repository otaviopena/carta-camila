// Gera config.js (pergunta + verificador da resposta) e, opcionalmente,
// carta.enc.json (a carta cifrada com a resposta).
//
// Uso:
//   node tools/selar.mjs --pergunta "Onde nos conhecemos?" --resposta "lisboa"
//   node tools/selar.mjs --pergunta "..." --resposta "..." --carta carta.txt
//
// carta.txt NÃO deve ir para o GitHub (está no .gitignore).
import { pbkdf2Sync, randomBytes, createCipheriv } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";

const { values } = parseArgs({
  options: { pergunta: { type: "string" }, resposta: { type: "string" }, carta: { type: "string" } },
});
if (!values.pergunta || !values.resposta) {
  console.error('Informe --pergunta "..." e --resposta "..."');
  process.exit(1);
}

const normalizar = (t) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .toLowerCase().trim().replace(/\s+/g, " ");

const ITERACOES = 300000;
const sal = randomBytes(16);
const bits = pbkdf2Sync(normalizar(values.resposta), sal, ITERACOES, 64, "sha256");
const verificador = bits.subarray(0, 32).toString("hex");
const chave = bits.subarray(32);

writeFileSync("config.js",
  "const CONFIG = " + JSON.stringify({
    pergunta: values.pergunta, sal: sal.toString("base64"), iteracoes: ITERACOES, verificador,
  }, null, 2) + ";\n");
console.log("config.js gerado.");

if (values.carta) {
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", chave, iv);
  const dados = Buffer.concat([c.update(readFileSync(values.carta)), c.final(), c.getAuthTag()]);
  writeFileSync("carta.enc.json", JSON.stringify({ iv: iv.toString("base64"), dados: dados.toString("base64") }) + "\n");
  console.log("carta.enc.json gerado.");
}
