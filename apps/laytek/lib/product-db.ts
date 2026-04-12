import "server-only";

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { laytekProducts, type LaytekProduct } from "@/lib/products";

type ProductsDatabase = {
  version: 1;
  organizations: Record<string, LaytekProduct[]>;
};

const DB_FILE_PATH = path.join(process.cwd(), "data", "products.db.json");
const MEMORY_DB_KEY = "__LAYTEK_PRODUCTS_DB__";

const isReadOnlyServerlessRuntime =
  process.env.VERCEL === "1" ||
  process.env.LAMBDA_TASK_ROOT !== undefined ||
  process.env.AWS_REGION !== undefined;

function getMemoryDatabase(): ProductsDatabase {
  const globalState = globalThis as typeof globalThis & {
    [MEMORY_DB_KEY]?: ProductsDatabase;
  };

  if (!globalState[MEMORY_DB_KEY]) {
    globalState[MEMORY_DB_KEY] = {
      version: 1,
      organizations: {},
    };
  }

  return globalState[MEMORY_DB_KEY]!;
}

function cloneSeedProducts(): LaytekProduct[] {
  return laytekProducts.map((item) => ({
    ...item,
    features: [...item.features],
  }));
}

async function ensureDatabase(): Promise<ProductsDatabase> {
  if (isReadOnlyServerlessRuntime) {
    return getMemoryDatabase();
  }

  await mkdir(path.dirname(DB_FILE_PATH), { recursive: true });

  try {
    const content = await readFile(DB_FILE_PATH, "utf8");
    const parsed = JSON.parse(content) as ProductsDatabase;
    if (parsed && parsed.version === 1 && parsed.organizations) {
      return parsed;
    }
  } catch {
    // Fall through to create a fresh database file.
  }

  const initial: ProductsDatabase = {
    version: 1,
    organizations: {},
  };

  await writeFile(DB_FILE_PATH, `${JSON.stringify(initial, null, 2)}\n`, "utf8");
  return initial;
}

async function writeDatabase(data: ProductsDatabase) {
  if (isReadOnlyServerlessRuntime) {
    const globalState = globalThis as typeof globalThis & {
      [MEMORY_DB_KEY]?: ProductsDatabase;
    };
    globalState[MEMORY_DB_KEY] = data;
    return;
  }

  await writeFile(DB_FILE_PATH, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function ensureOrgCatalog(data: ProductsDatabase, orgId: string): LaytekProduct[] {
  if (!data.organizations[orgId]) {
    data.organizations[orgId] = cloneSeedProducts();
  }
  return data.organizations[orgId];
}

export async function getOrgProducts(orgId: string): Promise<LaytekProduct[]> {
  const database = await ensureDatabase();
  const catalog = ensureOrgCatalog(database, orgId);

  // Persist org bootstrap once to keep deterministic state between calls.
  await writeDatabase(database);
  return catalog;
}

export async function addOrgProduct(orgId: string, product: LaytekProduct): Promise<LaytekProduct[]> {
  const database = await ensureDatabase();
  const catalog = ensureOrgCatalog(database, orgId);
  catalog.push(product);
  await writeDatabase(database);
  return catalog;
}

export async function updateOrgProduct(
  orgId: string,
  productId: string,
  updates: Partial<LaytekProduct>,
): Promise<LaytekProduct | null> {
  const database = await ensureDatabase();
  const catalog = ensureOrgCatalog(database, orgId);
  const index = catalog.findIndex((item) => item.id === productId);

  if (index === -1) {
    return null;
  }

  const current = catalog[index];
  if (!current) {
    return null;
  }

  const next: LaytekProduct = {
    id: current.id,
    name: updates.name ?? current.name,
    category: updates.category ?? current.category,
    brand: updates.brand ?? current.brand,
    stock: updates.stock ?? current.stock,
    price: updates.price ?? current.price,
    currency: updates.currency ?? current.currency,
    image: updates.image ?? current.image,
    shortDescription: updates.shortDescription ?? current.shortDescription,
    features: updates.features ? [...updates.features] : current.features,
    badge: updates.badge ?? current.badge,
  };

  catalog[index] = next;
  await writeDatabase(database);
  return next;
}
