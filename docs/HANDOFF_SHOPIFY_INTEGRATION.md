# Handoff & Shopify Integration Guide

This guide describes how to deploy the application and how to integrate it with Shopify using the Draft Order API. This is intended for the incoming development team taking over the project.

> **Note:** For a visual sequence diagram of this flow, please refer to Section 6 in [SYSTEM_DIAGRAMS.md](./SYSTEM_DIAGRAMS.md#6-shopify-integration-flow).

## 1. Project Handoff Requirements

### Environment Setup

To run this project, the following environment variables are required. Ensure these are set in your deployment platform (Vercel/Netlify) and locally in `.env`.

```bash
# Required for AI Background features
OPENAI_API_KEY=sk-...

# Optional: If you implement server-side Shopify usage
SHOPIFY_ACCESS_TOKEN=shpat_...
SHOPIFY_STORE_DOMAIN=your-store.myshopify.com
```

### Deployment

The project is optimized for **Vercel**.

1.  Connect your GitHub repository to Vercel.
2.  Vercel will automatically detect the Next.js framework.
3.  Add the environment variables in the Vercel Dashboard.
4.  Deploy.

---

## 2. Shopify Integration Strategy

**Goal:** Allow users to customize a product in 3D and "Add to Cart" on Shopify with all their custom choices preserved.

**Recommended Approach:** **Draft Order API**
Instead of using the standard AJAX Cart API (which often strips complex custom data), we recommend creating a **Draft Order** via the Shopify Admin API and redirecting the user to the generated invoice URL (Checkout).

### Why Draft Orders?

1.  **Custom Pricing:** You can dynamically adjust the price based on selected options (e.g., +$5 for Gold Foil) without creating thousands of variants in Shopify.
2.  **Metadata:** You can attach unlimited "Custom Attributes" and "Line Item Properties" (like the link to the generated design image).
3.  **Clean Checkout:** It leads the user directly to a pre-filled checkout page.

### Implementation Logic

#### Step 1: Collect Data

The app already formats data using `lib/shopify-integration.ts`.

```typescript
import { formatCustomizationForShopify } from "@/lib/shopify-integration";

const attributes = formatCustomizationForShopify(customizationState);
// Output: [{ key: "material", value: "matte" }, { key: "color", value: "#FF0000" }]
```

#### Step 2: Create Server-Side Endpoint

Create a new API route (e.g., `/app/api/checkout/route.ts`) that handles the request securely. DO NOT call Shopify directly from the client (browser) to avoid exposing your API keys.

**Example Request Payload from Client:**

```json
{
  "variantId": "123456789",
  "quantity": 100,
  "properties": {
    "Material": "Matte Black",
    "Design URL": "https://packthc.com/share/xyz",
    "_preview_image": "https://url-to-generated-image.jpg"
  }
}
```

#### Step 3: Call Shopify API

Use the `admin/api/2023-10/draft_orders.json` endpoint.

```typescript
// /app/api/checkout/route.ts pseudo-code

export async function POST(req) {
  const { variantId, quantity, properties } = await req.json();

  const response = await fetch(
    `https://${SHOP_DOMAIN}/admin/api/2023-10/draft_orders.json`,
    {
      method: "POST",
      headers: {
        "X-Shopify-Access-Token": ACCESS_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        draft_order: {
          line_items: [
            {
              variant_id: variantId,
              quantity: quantity,
              properties: properties, // This attaches your 3D customization data!
            },
          ],
          use_customer_default_address: true,
        },
      }),
    },
  );

  const data = await response.json();

  // Return the invoices url to the client
  return Response.json({ checkoutUrl: data.draft_order.invoice_url });
}
```

#### Step 4: Redirect User

Receive the `checkoutUrl` in the frontend and redirect the user:

```javascript
window.location.href = checkoutUrl;
```

---

## 3. Handling Custom Files (Images/PDFs)

If the user uploads a custom logo or generates a design:

1.  **Upload:** Use the existing `uploadExportToCloud` function (in `lib/export-system.ts`) to save the image to S3/Cloudinary/Vercel Blob.
2.  **Link:** Pass the resulting URL as a line-item property (e.g., `_DesignFile: https://...`).
3.  **Result:** The fulfillment team will see a clickable link in the Shopify Admin order details.

---

## 4. Summary for the New Team

- **Codebase:** Standard Next.js 14 App Router.
- **3D Logic:** `components/product-customizer.tsx` is the core.
- **Existing Helpers:** `lib/shopify-integration.ts` already contains logic to validate custom data and calculate price surcharges. Use it.
- **Next Steps:** Implement the API Route described in Step 3 to bridge the frontend with your Shopify Store.

Good luck!
