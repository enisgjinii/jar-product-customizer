"use server";

import {
  type ShopifyCollection,
  type ShopifyProduct,
  getCollectionByHandle,
  getCollections,
  getProductByHandle,
  getProductById,
  getProducts,
  getShopInfo,
} from "@/lib/shopify-client";

/**
 * Fetch all products from PackTHC Shopify store
 */
export async function fetchProducts(cursor?: string) {
  try {
    const result = await getProducts(50, cursor);
    return {
      success: true,
      products: result.products,
      hasNextPage: result.hasNextPage,
      endCursor: result.endCursor,
    };
  } catch (error) {
    console.error("Failed to fetch products:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to fetch products",
      products: [] as ShopifyProduct[],
      hasNextPage: false,
      endCursor: null,
    };
  }
}

/**
 * Fetch a single product by handle (URL slug)
 */
export async function fetchProductByHandle(handle: string) {
  try {
    const product = await getProductByHandle(handle);
    if (!product) {
      return {
        success: false,
        error: `Product "${handle}" not found`,
        product: null,
      };
    }
    return { success: true, product };
  } catch (error) {
    console.error(`Failed to fetch product "${handle}":`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch product",
      product: null,
    };
  }
}

/**
 * Fetch a single product by Shopify GID
 */
export async function fetchProductById(id: string) {
  try {
    const product = await getProductById(id);
    if (!product) {
      return {
        success: false,
        error: `Product with ID "${id}" not found`,
        product: null,
      };
    }
    return { success: true, product };
  } catch (error) {
    console.error(`Failed to fetch product "${id}":`, error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to fetch product",
      product: null,
    };
  }
}

/**
 * Fetch all collections from the store
 */
export async function fetchCollections() {
  try {
    const collections = await getCollections();
    return { success: true, collections };
  } catch (error) {
    console.error("Failed to fetch collections:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to fetch collections",
      collections: [] as ShopifyCollection[],
    };
  }
}

/**
 * Fetch a single collection with its products
 */
export async function fetchCollectionByHandle(handle: string) {
  try {
    const collection = await getCollectionByHandle(handle);
    if (!collection) {
      return {
        success: false,
        error: `Collection "${handle}" not found`,
        collection: null,
      };
    }
    return { success: true, collection };
  } catch (error) {
    console.error(`Failed to fetch collection "${handle}":`, error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to fetch collection",
      collection: null,
    };
  }
}

/**
 * Fetch shop info (name, description, branding)
 */
export async function fetchShopInfo() {
  try {
    const shop = await getShopInfo();
    return { success: true, shop };
  } catch (error) {
    console.error("Failed to fetch shop info:", error);
    return {
      success: false,
      error:
        error instanceof Error ? error.message : "Failed to fetch shop info",
      shop: null,
    };
  }
}
