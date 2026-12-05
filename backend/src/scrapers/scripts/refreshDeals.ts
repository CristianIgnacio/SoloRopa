// Recalcula Product.deal para todo el catálogo sin scrapear. Sirve para llenar el campo la primera
// vez o después de cambiar las reglas de utils/deals. El cron diario (scrape:all) ya lo hace solo.
//
// npm run deals:refresh
import mongoose from "mongoose";
import config from "../../utils/config";
import { refreshDeals } from "../../services/deals";

async function main() {
  if (!config.MONGODB_URI) throw new Error("Falta la URI de MongoDB (MONGODB_URI o MONGODB_URI_LOCAL)");

  await mongoose.connect(config.MONGODB_URI, { dbName: config.MONGODB_DBNAME });
  console.log(`Conectado a ${config.MONGODB_DBNAME}`);

  const { checked, changed, active } = await refreshDeals();
  console.log(`Ofertas: ${active} de ${checked} productos en oferta · ${changed} actualizados`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
