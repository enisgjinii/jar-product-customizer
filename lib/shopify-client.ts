/**
 * Shopify Storefront API Client
 * Connects to packthc.myshopify.com (Enis Version v2.0.0)
 */

const SHOPIFY_STORE_DOMAIN =
  process.env.SHOPIFY_STORE_DOMAIN || "packthc.myshopify.com";
const SHOPIFY_STOREFRONT_TOKEN = process.env.SHOPIFY_STOREFRONT_TOKEN || "";
const SHOPIFY_API_VERSION = process.env.SHOPIFY_API_VERSION || "2025-01";

// ─────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────

export interface ShopifyImage {
  url: string;
  altText: string | null;
  width: number;
  height: number;
}

export interface ShopifyPrice {
  amount: string;
  currencyCode: string;
}

export interface ShopifyVariant {
  id: string;
  title: string;
  sku: string | null;
  availableForSale: boolean;
  price: ShopifyPrice;
  compareAtPrice: ShopifyPrice | null;
  image: ShopifyImage | null;
  selectedOptions: Array<{ name: string; value: string }>;
}

export interface ShopifyProduct {
  id: string;
  title: string;
  handle: string;
  description: string;
  descriptionHtml: string;
  vendor: string;
  productType: string;
  tags: string[];
  availableForSale: boolean;
  images: ShopifyImage[];
  variants: ShopifyVariant[];
  priceRange: {
    minVariantPrice: ShopifyPrice;
    maxVariantPrice: ShopifyPrice;
  };
  options: Array<{
    id: string;
    name: string;
    values: string[];
  }>;
  metafields?: Array<{
    namespace: string;
    key: string;
    value: string;
    type: string;
  }>;
}

export interface ShopifyCollection {
  id: string;
  title: string;
  handle: string;
  description: string;
  image: ShopifyImage | null;
  products: ShopifyProduct[];
}

export interface ShopifyCart {
  id: string;
  checkoutUrl: string;
  totalQuantity: number;
  lines: Array<{
    id: string;
    quantity: number;
    merchandise: {
      id: string;
      title: string;
      product: {
        title: string;
        handle: string;
      };
    };
    attributes: Array<{ key: string; value: string }>;
    cost: {
      totalAmount: ShopifyPrice;
    };
  }>;
  cost: {
    subtotalAmount: ShopifyPrice;
    totalAmount: ShopifyPrice;
    totalTaxAmount: ShopifyPrice | null;
  };
}

// ─────────────────────────────────────────────
// GraphQL Client
// ─────────────────────────────────────────────

export async function shopifyFetch<T = any>({
  query,
  variables = {},
  cache = "no-store",
}: {
  query: string;
  variables?: Record<string, any>;
  cache?: RequestCache;
}): Promise<{ data: T; errors?: any[] }> {
  if (!SHOPIFY_STOREFRONT_TOKEN) {
    throw new Error(
      "SHOPIFY_STOREFRONT_TOKEN is not set. Please configure it in .env.local",
    );
  }

  const endpoint = `https://${SHOPIFY_STORE_DOMAIN}/api/${SHOPIFY_API_VERSION}/graphql.json`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Shopify-Storefront-Access-Token": SHOPIFY_STOREFRONT_TOKEN,
    },
    body: JSON.stringify({ query, variables }),
    cache,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Shopify API error (${response.status}): ${text}`);
  }

  const json = await response.json();

  if (json.errors) {
    console.error("Shopify GraphQL errors:", json.errors);
  }

  return json;
}

// ─────────────────────────────────────────────
// GraphQL Fragments
// ─────────────────────────────────────────────

const IMAGE_FRAGMENT = `
  fragment ImageFields on Image {
    url
    altText
    width
    height
  }
`;

const VARIANT_FRAGMENT = `
  fragment VariantFields on ProductVariant {
    id
    title
    sku
    availableForSale
    price {
      amount
      currencyCode
    }
    compareAtPrice {
      amount
      currencyCode
    }
    image {
      ...ImageFields
    }
    selectedOptions {
      name
      value
    }
  }
`;

const PRODUCT_FRAGMENT = `
  fragment ProductFields on Product {
    id
    title
    handle
    description
    descriptionHtml
    vendor
    productType
    tags
    availableForSale
    images(first: 10) {
      edges {
        node {
          ...ImageFields
        }
      }
    }
    variants(first: 50) {
      edges {
        node {
          ...VariantFields
        }
      }
    }
    priceRange {
      minVariantPrice {
        amount
        currencyCode
      }
      maxVariantPrice {
        amount
        currencyCode
      }
    }
    options {
      id
      name
      values
    }
  }
`;

// ─────────────────────────────────────────────
// Product Queries
// ─────────────────────────────────────────────

export async function getProducts(
  first = 50,
  cursor?: string,
): Promise<{
  products: ShopifyProduct[];
  hasNextPage: boolean;
  endCursor: string | null;
}> {
  const query = `
    ${IMAGE_FRAGMENT}
    ${VARIANT_FRAGMENT}
    ${PRODUCT_FRAGMENT}
    query GetProducts($first: Int!, $cursor: String) {
      products(first: $first, after: $cursor) {
        edges {
          cursor
          node {
            ...ProductFields
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  `;

  const { data } = await shopifyFetch<{
    products: {
      edges: Array<{ cursor: string; node: any }>;
      pageInfo: { hasNextPage: boolean; endCursor: string | null };
    };
  }>({ query, variables: { first, cursor } });

  return {
    products: data.products.edges.map((edge) => normalizeProduct(edge.node)),
    hasNextPage: data.products.pageInfo.hasNextPage,
    endCursor: data.products.pageInfo.endCursor,
  };
}

export async function getProductByHandle(
  handle: string,
): Promise<ShopifyProduct | null> {
  const query = `
    ${IMAGE_FRAGMENT}
    ${VARIANT_FRAGMENT}
    ${PRODUCT_FRAGMENT}
    query GetProductByHandle($handle: String!) {
      product(handle: $handle) {
        ...ProductFields
      }
    }
  `;

  const { data } = await shopifyFetch<{ product: any | null }>({
    query,
    variables: { handle },
  });

  return data.product ? normalizeProduct(data.product) : null;
}

export async function getProductById(
  id: string,
): Promise<ShopifyProduct | null> {
  const query = `
    ${IMAGE_FRAGMENT}
    ${VARIANT_FRAGMENT}
    ${PRODUCT_FRAGMENT}
    query GetProductById($id: ID!) {
      product(id: $id) {
        ...ProductFields
      }
    }
  `;

  const { data } = await shopifyFetch<{ product: any | null }>({
    query,
    variables: { id },
  });

  return data.product ? normalizeProduct(data.product) : null;
}

// ─────────────────────────────────────────────
// Collection Queries
// ─────────────────────────────────────────────

export async function getCollections(first = 20): Promise<ShopifyCollection[]> {
  const query = `
    ${IMAGE_FRAGMENT}
    ${VARIANT_FRAGMENT}
    ${PRODUCT_FRAGMENT}
    query GetCollections($first: Int!) {
      collections(first: $first) {
        edges {
          node {
            id
            title
            handle
            description
            image {
              ...ImageFields
            }
            products(first: 50) {
              edges {
                node {
                  ...ProductFields
                }
              }
            }
          }
        }
      }
    }
  `;

  const { data } = await shopifyFetch<{
    collections: { edges: Array<{ node: any }> };
  }>({ query, variables: { first } });

  return data.collections.edges.map((edge) => ({
    ...edge.node,
    image: edge.node.image || null,
    products: edge.node.products.edges.map((e: any) =>
      normalizeProduct(e.node),
    ),
  }));
}

export async function getCollectionByHandle(
  handle: string,
): Promise<ShopifyCollection | null> {
  const query = `
    ${IMAGE_FRAGMENT}
    ${VARIANT_FRAGMENT}
    ${PRODUCT_FRAGMENT}
    query GetCollectionByHandle($handle: String!) {
      collection(handle: $handle) {
        id
        title
        handle
        description
        image {
          ...ImageFields
        }
        products(first: 50) {
          edges {
            node {
              ...ProductFields
            }
          }
        }
      }
    }
  `;

  const { data } = await shopifyFetch<{ collection: any | null }>({
    query,
    variables: { handle },
  });

  if (!data.collection) return null;

  return {
    ...data.collection,
    image: data.collection.image || null,
    products: data.collection.products.edges.map((e: any) =>
      normalizeProduct(e.node),
    ),
  };
}

// ─────────────────────────────────────────────
// Cart Mutations
// ─────────────────────────────────────────────

export async function createCart(
  lines: Array<{
    merchandiseId: string;
    quantity: number;
    attributes?: Array<{ key: string; value: string }>;
  }>,
): Promise<ShopifyCart> {
  const query = `
    mutation CreateCart($input: CartInput!) {
      cartCreate(input: $input) {
        cart {
          id
          checkoutUrl
          totalQuantity
          lines(first: 20) {
            edges {
              node {
                id
                quantity
                merchandise {
                  ... on ProductVariant {
                    id
                    title
                    product {
                      title
                      handle
                    }
                  }
                }
                attributes {
                  key
                  value
                }
                cost {
                  totalAmount {
                    amount
                    currencyCode
                  }
                }
              }
            }
          }
          cost {
            subtotalAmount {
              amount
              currencyCode
            }
            totalAmount {
              amount
              currencyCode
            }
            totalTaxAmount {
              amount
              currencyCode
            }
          }
        }
        userErrors {
          field
          message
        }
      }
    }
  `;

  const { data } = await shopifyFetch<{
    cartCreate: { cart: any; userErrors: any[] };
  }>({
    query,
    variables: {
      input: {
        lines: lines.map((line) => ({
          merchandiseId: line.merchandiseId,
          quantity: line.quantity,
          attributes: line.attributes || [],
        })),
      },
    },
  });

  if (data.cartCreate.userErrors?.length > 0) {
    throw new Error(
      `Cart creation failed: ${data.cartCreate.userErrors
        .map((e: any) => e.message)
        .join(", ")}`,
    );
  }

  return normalizeCart(data.cartCreate.cart);
}

export async function addToCartShopify(
  cartId: string,
  lines: Array<{
    merchandiseId: string;
    quantity: number;
    attributes?: Array<{ key: string; value: string }>;
  }>,
): Promise<ShopifyCart> {
  const query = `
    mutation AddToCart($cartId: ID!, $lines: [CartLineInput!]!) {
      cartLinesAdd(cartId: $cartId, lines: $lines) {
        cart {
          id
          checkoutUrl
          totalQuantity
          lines(first: 20) {
            edges {
              node {
                id
                quantity
                merchandise {
                  ... on ProductVariant {
                    id
                    title
                    product {
                      title
                      handle
                    }
                  }
                }
                attributes {
                  key
                  value
                }
                cost {
                  totalAmount {
                    amount
                    currencyCode
                  }
                }
              }
            }
          }
          cost {
            subtotalAmount {
              amount
              currencyCode
            }
            totalAmount {
              amount
              currencyCode
            }
            totalTaxAmount {
              amount
              currencyCode
            }
          }
        }
        userErrors {
          field
          message
        }
      }
    }
  `;

  const { data } = await shopifyFetch<{
    cartLinesAdd: { cart: any; userErrors: any[] };
  }>({
    query,
    variables: {
      cartId,
      lines: lines.map((line) => ({
        merchandiseId: line.merchandiseId,
        quantity: line.quantity,
        attributes: line.attributes || [],
      })),
    },
  });

  if (data.cartLinesAdd.userErrors?.length > 0) {
    throw new Error(
      `Add to cart failed: ${data.cartLinesAdd.userErrors
        .map((e: any) => e.message)
        .join(", ")}`,
    );
  }

  return normalizeCart(data.cartLinesAdd.cart);
}

export async function getCartById(cartId: string): Promise<ShopifyCart | null> {
  const query = `
    query GetCart($cartId: ID!) {
      cart(id: $cartId) {
        id
        checkoutUrl
        totalQuantity
        lines(first: 20) {
          edges {
            node {
              id
              quantity
              merchandise {
                ... on ProductVariant {
                  id
                  title
                  product {
                    title
                    handle
                  }
                }
              }
              attributes {
                key
                value
              }
              cost {
                totalAmount {
                  amount
                  currencyCode
                }
              }
            }
          }
        }
        cost {
          subtotalAmount {
            amount
            currencyCode
          }
          totalAmount {
            amount
            currencyCode
          }
          totalTaxAmount {
            amount
            currencyCode
          }
        }
      }
    }
  `;

  const { data } = await shopifyFetch<{ cart: any | null }>({
    query,
    variables: { cartId },
  });

  return data.cart ? normalizeCart(data.cart) : null;
}

// ─────────────────────────────────────────────
// Shop Info
// ─────────────────────────────────────────────

export async function getShopInfo(): Promise<{
  name: string;
  description: string;
  primaryDomain: { url: string; host: string };
  brand: {
    logo: ShopifyImage | null;
    colors: { primary: Array<{ background: string; foreground: string }> };
  } | null;
}> {
  const query = `
    query GetShopInfo {
      shop {
        name
        description
        primaryDomain {
          url
          host
        }
        brand {
          logo {
            image {
              url
              altText
              width
              height
            }
          }
          colors {
            primary {
              background
              foreground
            }
          }
        }
      }
    }
  `;

  const { data } = await shopifyFetch<{ shop: any }>({ query });

  return {
    name: data.shop.name,
    description: data.shop.description,
    primaryDomain: data.shop.primaryDomain,
    brand: data.shop.brand
      ? {
          logo: data.shop.brand.logo?.image || null,
          colors: data.shop.brand.colors,
        }
      : null,
  };
}

// ─────────────────────────────────────────────
// Normalizers
// ─────────────────────────────────────────────

function normalizeProduct(product: any): ShopifyProduct {
  return {
    id: product.id,
    title: product.title,
    handle: product.handle,
    description: product.description,
    descriptionHtml: product.descriptionHtml,
    vendor: product.vendor,
    productType: product.productType,
    tags: product.tags || [],
    availableForSale: product.availableForSale,
    images: product.images.edges.map((e: any) => e.node),
    variants: product.variants.edges.map((e: any) => e.node),
    priceRange: product.priceRange,
    options: product.options,
  };
}

function normalizeCart(cart: any): ShopifyCart {
  return {
    id: cart.id,
    checkoutUrl: cart.checkoutUrl,
    totalQuantity: cart.totalQuantity,
    lines: cart.lines.edges.map((e: any) => e.node),
    cost: cart.cost,
  };
}
