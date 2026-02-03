# PackTHC 3D Product Customizer

## Complete Client Guide

---

## 📋 Table of Contents

1. [What is the 3D Product Customizer?](#what-is-the-3d-product-customizer)
2. [How Does It Work?](#how-does-it-work)
3. [Customer Journey](#customer-journey)
4. [System Architecture (Simplified)](#system-architecture-simplified)
5. [Key Features](#key-features)
6. [Order Flow](#order-flow)
7. [Technical Summary](#technical-summary)
8. [FAQ](#faq)

---

## 🎯 What is the 3D Product Customizer?

The **3D Product Customizer** is an interactive tool that allows your customers to:

- **View products in 3D** - Customers can rotate, zoom, and examine jars from any angle
- **Customize colors** - Change jar colors, lid colors, and material finishes
- **Add designs** - Upload logos, add text, and create custom labels
- **Preview before buying** - See exactly what they'll receive before checkout
- **Save to cart** - Add their customized product directly to your Shopify store

### Why It Matters

| Without Customizer                      | With Customizer                                     |
| --------------------------------------- | --------------------------------------------------- |
| Customers guess what products look like | Customers see exact 3D previews                     |
| High return rates                       | Lower returns - customers know what they're getting |
| Generic product photos                  | Personalized preview images                         |
| Email back-and-forth for custom orders  | Self-service customization                          |
| Limited product options                 | Unlimited color/design combinations                 |

---

## 🔄 How Does It Work?

### The Simple Version

```
┌─────────────────────────────────────────────────────────────────────────┐
│                                                                         │
│  1. CUSTOMER         2. CUSTOMIZE          3. PREVIEW         4. BUY   │
│     clicks              colors,               their             and    │
│    "Configure"          designs              creation          order   │
│                                                                         │
│      🛒 ──────────▶ 🎨 ──────────▶ 👁️ ──────────▶ ✅                   │
│                                                                         │
└─────────────────────────────────────────────────────────────────────────┘
```

### The Detailed Flow

```
┌──────────────────────────────────────────────────────────────────────────────┐
│                           PACKTHC WEBSITE (SHOPIFY)                          │
│                                                                              │
│  ┌────────────────────┐                                                      │
│  │   PRODUCT PAGE     │                                                      │
│  │                    │                                                      │
│  │  60 DRAM Jar       │                                                      │
│  │  $31.95            │                                                      │
│  │                    │                                                      │
│  │  [Configure ▶]     │ ◀── Customer clicks this button                     │
│  │                    │                                                      │
│  └─────────┬──────────┘                                                      │
│            │                                                                 │
│            ▼                                                                 │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                    3D CONFIGURATOR (Embedded)                          │  │
│  │  ┌────────────┐  ┌─────────────────────────────────────────────────┐  │  │
│  │  │            │  │                                                 │  │  │
│  │  │  SIDEBAR   │  │              3D PREVIEW                         │  │  │
│  │  │            │  │                                                 │  │  │
│  │  │ • Color    │  │         ┌─────────────────┐                     │  │  │
│  │  │ • Material │  │         │                 │                     │  │  │
│  │  │ • Finish   │  │         │   🏺 JAR 3D     │ ◀── Rotatable      │  │  │
│  │  │ • Models   │  │         │                 │     Zoomable       │  │  │
│  │  │ • Decor    │  │         │                 │     Real-time      │  │  │
│  │  │ • Export   │  │         └─────────────────┘                     │  │  │
│  │  │            │  │                                                 │  │  │
│  │  └────────────┘  │    [ - ]  [ 🔄 ]  [ + ]  [ Add to Cart 🛒 ]    │  │  │
│  │                  └─────────────────────────────────────────────────┘  │  │
│  └────────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
│            │ Customer clicks "Add to Cart"                                   │
│            ▼                                                                 │
│  ┌────────────────────────────────────────────────────────────────────────┐  │
│  │                         SHOPPING CART                                  │  │
│  │                                                                        │  │
│  │  ┌──────────────┐   60 DRAM POP TOP VIAL                              │  │
│  │  │              │   Jar Color: Stone Gray                             │  │
│  │  │  [3D Preview │   Material: Matte                                   │  │
│  │  │   Image]     │   Model: 60 DRAM CLEAR                              │  │
│  │  │              │   Sticker Type: Clear                               │  │
│  │  │ "Customized" │                                                     │  │
│  │  └──────────────┘   $31.95                        [ Checkout → ]      │  │
│  │                                                                        │  │
│  └────────────────────────────────────────────────────────────────────────┘  │
│                                                                              │
└──────────────────────────────────────────────────────────────────────────────┘
```

---

## 🛍️ Customer Journey

### Step 1: Browse Products

Customer visits PackTHC.com and browses products as usual.

### Step 2: Click "Configure This Product"

On any customizable product page, the customer sees a green **"Configure This Product"** button.

### Step 3: Enter the 3D Configurator

A full-screen 3D customization experience opens, showing:

- **Left Sidebar**: All customization options
- **Center**: Interactive 3D model of the product
- **Bottom**: Quantity controls and Add to Cart button

### Step 4: Customize the Product

Customer can:
| Option | What They Can Do |
|--------|-----------------|
| **Color** | Pick any color for the jar body using a color picker |
| **Material** | Choose Standard, Matte, or Glossy finish |
| **Finish** | Select label finishes (Glossy, Matte, Holographic, etc.) |
| **Models** | Browse 28 different jar/container models |
| **Background** | Change preview background color |
| **Decor** | Add text, upload images, apply designs |
| **Export** | Download preview images |

### Step 5: Add to Cart

When satisfied, customer clicks **"Add to Cart"**:

- A snapshot of their 3D design is captured
- All customization details are saved
- Product is added to Shopify cart with full details

### Step 6: Checkout

Customer proceeds to standard Shopify checkout. Their customization details appear on the order for your team to fulfill.

---

## 🏗️ System Architecture (Simplified)

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                                                                             │
│                              THE BIG PICTURE                                │
│                                                                             │
│  ┌─────────────────┐         ┌─────────────────┐         ┌──────────────┐  │
│  │                 │         │                 │         │              │  │
│  │    SHOPIFY      │◀───────▶│   CONFIGURATOR  │◀───────▶│   CUSTOMER   │  │
│  │    STORE        │         │   (Vercel)      │         │   BROWSER    │  │
│  │                 │         │                 │         │              │  │
│  │  • Products     │         │  • 3D Engine    │         │  • Views 3D  │  │
│  │  • Cart         │         │  • Models       │         │  • Clicks    │  │
│  │  • Checkout     │         │  • Colors       │         │  • Designs   │  │
│  │  • Orders       │         │  • Textures     │         │  • Orders    │  │
│  │                 │         │                 │         │              │  │
│  └─────────────────┘         └─────────────────┘         └──────────────┘  │
│         ▲                            ▲                          ▲          │
│         │                            │                          │          │
│         └────────────────────────────┴──────────────────────────┘          │
│                                                                             │
│                          All work together seamlessly                       │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Where Things Live

| Component           | Location                  | Purpose                       |
| ------------------- | ------------------------- | ----------------------------- |
| **Your Store**      | Shopify (packthc.com)     | Products, orders, payments    |
| **3D Configurator** | Vercel Cloud              | 3D rendering, customization   |
| **3D Models**       | Bundled with configurator | 28 jar/container models       |
| **Customer Data**   | Shopify                   | Order details, customizations |

---

## ✨ Key Features

### 1. Real-Time 3D Preview

- Customers see changes instantly
- Rotate 360° around the product
- Zoom in for detail inspection
- Professional rendering quality

### 2. Color Customization

- Unlimited color options
- Color picker with presets
- Save favorite colors
- Color harmony suggestions

### 3. Material Options

- **Standard**: Default plastic look
- **Matte**: Soft, non-reflective finish
- **Glossy**: Shiny, reflective surface

### 4. Multiple Product Models

- 28 different container types
- Organized by size (6 DRAM to 90 DRAM)
- Pop top vials, child-resistant containers
- Easy model switching

### 5. Label & Decor Options

- Text with custom fonts
- Image upload (logos, artwork)
- Sticker material choices
- Finish options (glossy, matte, holographic)

### 6. Cart Integration

- One-click add to Shopify cart
- All customization details saved
- Preview image in cart
- "Customized" badge displayed

---

## 📦 Order Flow

### What Happens After "Add to Cart"

```
CUSTOMER ACTION                          WHAT HAPPENS BEHIND THE SCENES
──────────────────────────────────────────────────────────────────────────

1. Clicks "Add to Cart"          →       • 3D preview image is captured
                                         • Customization details are compiled
                                         • Data is sent to Shopify cart

2. Views Cart                    →       • Preview image is displayed
                                         • All options shown (color, material, etc.)
                                         • "Customized" badge appears

3. Proceeds to Checkout          →       • Standard Shopify checkout
                                         • Customization in order notes

4. Completes Payment             →       • Order created in Shopify
                                         • You receive order notification
                                         • Customization details in order

5. You Fulfill Order             →       • View customization in order details
                                         • Produce product to spec
                                         • Ship to customer
```

### What You See in Orders

When viewing an order in Shopify Admin, you'll see:

```
Order #1234
──────────────────────────────────
60 DRAM POP TOP VIAL (75 Count)

Line Item Properties:
• Jar Color: Stone Gray
• Material: Matte
• Model Type: 60 DRAM
• Model: 60 DRAM CLEAR
• Sticker Type: Clear
• Custom Parts: 2 parts colored

$31.95
──────────────────────────────────
```

---

## 🔧 Technical Summary

### For Your Reference (Non-Technical)

| Term                | Simple Explanation                                              |
| ------------------- | --------------------------------------------------------------- |
| **Shopify**         | Your online store platform (where products and orders live)     |
| **Vercel**          | Cloud hosting for the 3D configurator (like a web server)       |
| **Iframe**          | A "window" that shows the configurator inside your Shopify page |
| **3D Model**        | Digital file that creates the realistic jar image               |
| **API**             | How different systems talk to each other                        |
| **Cart Properties** | Extra info attached to products in the cart                     |

### Reliability & Performance

- **Uptime**: 99.9% availability (Vercel)
- **Speed**: Loads in under 3 seconds
- **Mobile**: Works on phones and tablets
- **Browsers**: Chrome, Safari, Firefox, Edge

---

## ❓ FAQ

### For Customers

**Q: How do I customize a product?**
A: Click the "Configure This Product" button on any product page, then use the sidebar tools to change colors, materials, and add designs.

**Q: Can I upload my own logo?**
A: Yes! Use the Decor section to upload images in PNG, JPG, or SVG format.

**Q: Will my customization be saved?**
A: Yes, all your choices are saved when you add to cart and appear in your order.

**Q: Can I edit after adding to cart?**
A: Remove the item and reconfigure. Direct editing is not available yet.

### For You (Store Owner)

**Q: Where do I see customer customizations?**
A: In Shopify Admin > Orders. Each line item shows the customization properties.

**Q: Can I add more 3D models?**
A: Yes! New models can be added by your developer to the configurator.

**Q: What if the configurator goes down?**
A: Customers can still buy products normally - the configurator is optional.

**Q: How do I update colors or options?**
A: Contact your developer to modify the configurator settings.

---

## 📞 Support

For technical issues or feature requests, contact your development team.

For Shopify store issues, use Shopify Support.

---

_Document Version: 1.0_
_Last Updated: February 3, 2026_
_Created for: PackTHC_
