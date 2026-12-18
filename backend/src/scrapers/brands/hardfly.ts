import scrapeShopifyBase from "../platforms/shopify";

export const Hardfly = {
  name: "Hardfly",
  baseUrl: "https://hardfly.cl/collections/all",
  async scrape() {
    const products = await scrapeShopifyBase(this.baseUrl);
    return products.map(product => ({
      ...product,
      currency: product.currency ?? "CLP"
    }));
  }
};
