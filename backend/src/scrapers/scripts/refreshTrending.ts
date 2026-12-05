// Recalcula Product.trendingScore para todo el catálogo (ver services/trending). El cron diario
// (scrape:all) ya lo hace solo; esto sirve para llenarlo la primera vez o probar cambios de reglas.
//
// npm run trending:refresh             → calcula y guarda
// npm run trending:refresh -- --dry-run → solo muestra el resultado, sin escribir
import mongoose from "mongoose";
import config from "../../utils/config";
import { refreshTrendingScores } from "../../services/trending";

async function main() {
  if (!config.MONGODB_URI) throw new Error("Falta la URI de MongoDB (MONGODB_URI o MONGODB_URI_LOCAL)");
  const dryRun = process.argv.includes("--dry-run");

  await mongoose.connect(config.MONGODB_URI, { dbName: config.MONGODB_DBNAME });
  console.log(`Conectado a ${config.MONGODB_DBNAME}${dryRun ? " (sin escribir)" : ""}`);

  const { signals, scored, reset, top } = await refreshTrendingScores({ dryRun });
  console.log(`Tendencia: ${scored} productos con puntaje (${signals} interacciones) · ${reset} vuelven a 0`);
  console.table(top);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
