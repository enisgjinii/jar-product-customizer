"use server";

import {
  type MaterialType,
  calculateCustomizationPrice,
  formatCustomizationForShopify,
  validateCustomizationData,
} from "@/lib/shopify-integration";

interface CustomizationData {
  color: string;
  material: MaterialType;
  roughness: number;
  metalness: number;
  meshColors?: Record<string, string>;
  meshColorOverrides?: Record<string, string>;
  modelUrl?: string;
  category?: string;
  totalPrice?: number;
  currency?: string;
  decals?: Array<{
    type: "text" | "image";
    content: string;
    position: [number, number, number];
    rotation: [number, number, number];
    scale: [number, number, number];
    color?: string;
    font?: string;
    meshId?: string;
  }>;
  exports?: {
    imageUrl?: string;
    videoUrl?: string;
    timestamp: number;
  };
  labelFinish?: {
    finishes: string[];
    extraFinishes: string[];
    stickerMaterial: string;
  };
}

type CartResult =
  | { success: false; error: string }
  | {
      success: true;
      message: string;
      cartData: any;
      pricing: any;
      cartItemId: string;
      note?: string;
      shopifyResponse?: any;
    };

export interface CartItem {
  productId: string;
  variantId: string;
  quantity: number;
  title: string;
  customization: CustomizationData;
  modelCategory: string;
  modelName: string;
  basePrice: number;
  currency: string;
}

/**
 * Add customized product to Shopify cart
 * Captures all customization data for fulfillment
 */
export async function addToCart(item: CartItem): Promise<CartResult> {
  try {
    // Validate customization data
    const validation = validateCustomizationData(item.customization);
    if (!validation.valid) {
      return {
        success: false,
        error: `Customization validation failed: ${validation.errors.join(", ")}`,
      };
    }

    // Validate required fields
    if (!item.productId || !item.variantId) {
      return {
        success: false,
        error: "Product ID or Variant ID is missing",
      };
    }

    if (item.quantity < 1) {
      return {
        success: false,
        error: "Quantity must be at least 1",
      };
    }

    // Calculate final price with customization surcharges
    const finalPrice = calculateCustomizationPrice(
      item.basePrice,
      item.customization,
    );

    // Format customization for Shopify attributes
    const shopifyAttributes = formatCustomizationForShopify(item.customization);

    // Create comprehensive cart line data
    const cartLineData = {
      merchandiseId: item.variantId,
      quantity: item.quantity,
      sellingPlanId: undefined, // For subscription products
      attributes: shopifyAttributes,
      customAttributes: {
        model_category: item.modelCategory,
        model_name: item.modelName,
        customization_price_adjustment: (finalPrice - item.basePrice).toFixed(
          2,
        ),
        currency: item.currency,
        platform: "3d-customizer-v1",
        customization_timestamp: new Date().toISOString(),
        has_decals:
          item.customization.decals && item.customization.decals.length > 0
            ? "true"
            : "false",
        material_type: item.customization.material,
      },
    };

    // Attempt Shopify API integration if credentials are available
    if (
      process.env.SHOPIFY_STORE_DOMAIN &&
      process.env.SHOPIFY_STOREFRONT_TOKEN
    ) {
      return await integrateWithShopify(cartLineData, item);
    } else {
      // Fallback: Return success with cart data for manual integration
      console.log(
        "⚠️ Shopify credentials not configured (packthc.myshopify.com). Cart item prepared but not sent to Shopify:",
      );
      console.log(JSON.stringify(cartLineData, null, 2));

      return {
        success: true,
        message:
          "Item ready to add to cart (Shopify integration pending — set SHOPIFY_STOREFRONT_TOKEN in .env.local)",
        cartData: cartLineData,
        pricing: {
          basePrice: item.basePrice,
          customizationAdjustment: finalPrice - item.basePrice,
          finalPrice: finalPrice,
          currency: item.currency,
        },
        cartItemId: `demo-${Date.now()}`,
        note: "Configure SHOPIFY_STOREFRONT_TOKEN in .env.local to enable live cart integration with packthc.myshopify.com",
      };
    }
  } catch (error) {
    console.error("Error in addToCart:", error);

    const errorMessage =
      error instanceof Error ? error.message : "Unknown error occurred";

    return {
      success: false,
      error: `Failed to add item to cart: ${errorMessage}`,
    };
  }
}

/**
 * Integrate with Shopify Storefront API
 * Sends cart data to Shopify when credentials are configured
 */
async function integrateWithShopify(
  cartLineData: any,
  item: CartItem,
): Promise<CartResult> {
  try {
    const ADD_TO_CART_MUTATION = `
      mutation AddToCart($input: CartLineInput!) {
        cartLinesAdd(cartId: $cartId, lines: [$input]) {
          cart {
            id
            lines(first: 10) {
              edges {
                node {
                  id
                  quantity
                  merchandise {
                    __typename
                    ... on ProductVariant {
                      id
                      title
                      product {
                        title
                      }
                    }
                  }
                  attributes {
                    key
                    value
                  }
                }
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

    const response = await fetch(
      `https://${process.env.SHOPIFY_STORE_DOMAIN}/api/${process.env.SHOPIFY_API_VERSION || "2025-01"}/graphql.json`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Storefront-Access-Token":
            process.env.SHOPIFY_STOREFRONT_TOKEN!,
        },
        body: JSON.stringify({
          query: ADD_TO_CART_MUTATION,
          variables: {
            input: cartLineData,
          },
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`Shopify API error: ${response.statusText}`);
    }

    const result = await response.json();

    if (result.errors) {
      throw new Error(`GraphQL error: ${JSON.stringify(result.errors)}`);
    }

    if (result.data?.cartLinesAdd?.userErrors?.length > 0) {
      const errors = result.data.cartLinesAdd.userErrors
        .map((e: any) => `${e.field}: ${e.message}`)
        .join("; ");
      throw new Error(`Shopify validation error: ${errors}`);
    }

    const cartLine = result.data?.cartLinesAdd?.cart?.lines?.edges?.[0]?.node;

    return {
      success: true,
      message: "Product added to cart successfully",
      cartItemId: cartLine?.id || `item-${Date.now()}`,
      cartData: cartLineData,
      pricing: {
        basePrice: item.basePrice,
        customizationAdjustment:
          calculateCustomizationPrice(item.basePrice, item.customization) -
          item.basePrice,
        finalPrice: calculateCustomizationPrice(
          item.basePrice,
          item.customization,
        ),
        currency: item.currency,
      },
      shopifyResponse: result.data?.cartLinesAdd?.cart,
    };
  } catch (error) {
    console.error("Shopify integration error:", error);
    throw error;
  }
}

/**
 * Get current cart from Shopify
 * Fetches all items in the customer's cart
 */
export async function getCart() {
  try {
    if (
      !process.env.SHOPIFY_STORE_DOMAIN ||
      !process.env.SHOPIFY_STOREFRONT_TOKEN
    ) {
      return {
        success: true,
        message: "Cart feature requires Shopify integration",
        cart: {
          id: "demo-cart",
          lines: [],
          cost: {
            totalAmount: {
              amount: "0.00",
              currencyCode: "USD",
            },
          },
        },
      };
    }

    const GET_CART_QUERY = `
      query GetCart($cartId: ID!) {
        cart(id: $cartId) {
          id
          lines(first: 20) {
            edges {
              node {
                id
                quantity
                cost {
                  totalAmount {
                    amount
                    currencyCode
                  }
                }
                merchandise {
                  ... on ProductVariant {
                    id
                    title
                    product {
                      title
                    }
                  }
                }
                attributes {
                  key
                  value
                }
              }
            }
          }
          cost {
            totalAmount {
              amount
              currencyCode
            }
          }
        }
      }
    `;

    // Get cart ID from cookie or session
    const cartId = "gid://shopify/Cart/demo-cart"; // Replace with actual cart ID from session

    const response = await fetch(
      `https://${process.env.SHOPIFY_STORE_DOMAIN}/api/${process.env.SHOPIFY_API_VERSION || "2025-01"}/graphql.json`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Shopify-Storefront-Access-Token":
            process.env.SHOPIFY_STOREFRONT_TOKEN!,
        },
        body: JSON.stringify({
          query: GET_CART_QUERY,
          variables: { cartId },
        }),
      },
    );

    if (!response.ok) {
      throw new Error(`Shopify API error: ${response.statusText}`);
    }

    const result = await response.json();

    if (result.errors) {
      throw new Error(`GraphQL error: ${JSON.stringify(result.errors)}`);
    }

    return {
      success: true,
      cart: result.data?.cart || {
        id: cartId,
        lines: [],
        cost: {
          totalAmount: {
            amount: "0.00",
            currencyCode: "USD",
          },
        },
      },
    };
  } catch (error) {
    console.error("Error fetching cart:", error);
    return {
      success: false,
      error: "Failed to fetch cart. Shopify integration may not be configured.",
      details: error instanceof Error ? error.message : undefined,
    };
  }
}
